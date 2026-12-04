/**
 * Posts a Day's images to Instagram and Facebook through Buffer: the shabad, then what it means
 * in Punjabi, Hindi and English (render.ts draws them into DIR).
 *
 *   BUFFER_API_KEY=... vpx post-social.ts --day day.json --images DIR [--draft]
 *   vpx post-social.ts --day day.json --dry-run
 *
 * --draft leaves the posts in Buffer as drafts; --dry-run only prints the captions.
 * align.yml runs it once the day's images are drawn. The key needs Buffer's assets:write scope:
 * the images are uploaded, since Buffer can't tell the format of /api/share's URL (no extension).
 * A channel that already has the day's post is skipped, so running it again is safe.
 */
import { readdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { parseDay } from "@dh/core";
import { caption, captionTitle, type Service } from "./caption.ts";

const { values } = parseArgs({
  options: {
    day: { type: "string" },
    images: { type: "string" },
    draft: { type: "boolean", default: false },
    "dry-run": { type: "boolean", default: false },
  },
});
if (!values.day || !(values.images || values["dry-run"])) {
  console.error("usage: vpx post-social.ts --day day.json --images DIR [--draft | --dry-run]");
  process.exit(2);
}
const day = parseDay(JSON.parse(await readFile(values.day, "utf8")));

const METADATA = {
  instagram: { instagram: { type: "post", shouldShareToFeed: true } },
  facebook: { facebook: { type: "post" } },
} satisfies Record<Service, unknown>;
const isService = (s: string): s is Service => s in METADATA;

if (values["dry-run"]) {
  for (const service of Object.keys(METADATA).filter(isService))
    console.log(`--- ${service}\n${caption(day, service)}\n`);
  process.exit(0);
}

const key = process.env.BUFFER_API_KEY;
if (!key) {
  console.log("::notice::BUFFER_API_KEY not set; nothing posted");
  process.exit(0);
}

async function buffer<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch("https://api.buffer.com", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  // Buffer answers 200 even when the query failed: the errors are in the body.
  const json = (await res.json()) as { data?: T; errors?: { message: string }[] };
  if (!json.data || json.errors?.length)
    throw new Error(`Buffer ${res.status}: ${json.errors?.map((e) => e.message).join("; ")}`);
  return json.data;
}

const { account } = await buffer<{ account: { organizations: { id: string }[] } }>(
  "query { account { organizations { id } } }",
);
const organizationId = account.organizations[0]?.id;
if (!organizationId) throw new Error("this Buffer key has no organization");

const { channels } = await buffer<{ channels: { id: string; service: string }[] }>(
  `query ($organizationId: OrganizationId!) {
    channels(input: { organizationId: $organizationId }) { id service }
  }`,
  { organizationId },
);

/** Puts the image on Buffer's servers and gives its asset ID. */
async function upload(path: string): Promise<string> {
  const body = await readFile(path);
  const base64 = (s: string) => Buffer.from(s).toString("base64");
  const res = await fetch("https://uploads.buffer.com/uploads", {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "tus-resumable": "1.0.0",
      "content-type": "application/offset+octet-stream",
      "upload-length": String(body.byteLength),
      "upload-metadata": `filename ${base64(`hukamnama-${day.date}-${basename(path)}`)},organizationId ${base64(organizationId!)}`,
    },
    body,
  });
  if (!res.ok) throw new Error(`image upload: ${res.status} ${await res.text()}`);
  return ((await res.json()) as { id: string }).id;
}

/** The shabad first, then each language in turn. */
async function uploadAll(dir: string): Promise<string[]> {
  const files = await readdir(dir);
  const explanations = ["pa", "hi", "en"].flatMap((lang) =>
    files.filter((f) => f.startsWith(`${lang}-`)).sort(),
  );
  const ids: string[] = [];
  for (const f of ["post.png", ...explanations]) ids.push(await upload(join(dir, f)));
  return ids;
}

let images: string[] | undefined;
let failed = channels.every((c) => !isService(c.service));
if (failed) console.log("::warning::Buffer has no Instagram or Facebook channel");

for (const { id, service } of channels) {
  if (!isService(service)) continue;
  try {
    const { posts } = await buffer<{ posts: { edges: { node: { text: string } }[] } }>(
      `query ($input: PostsInput!) { posts(first: 20, input: $input) { edges { node { text } } } }`,
      {
        input: {
          organizationId,
          sort: [{ field: "createdAt", direction: "desc" }],
          filter: { channelIds: [id], status: ["scheduled", "sending", "sent"] },
        },
      },
    );
    if (posts.edges.some((e) => e.node.text.startsWith(captionTitle(day)))) {
      console.log(`${service}: ${day.date} is already posted`);
      continue;
    }
    images ??= await uploadAll(values.images!);
    const { createPost } = await buffer<{
      createPost: { post?: { id: string; status: string }; message?: string };
    }>(
      `mutation ($input: CreatePostInput!) {
        createPost(input: $input) {
          ... on PostActionSuccess { post { id status } }
          ... on MutationError { message }
        }
      }`,
      {
        input: {
          channelId: id,
          text: caption(day, service),
          schedulingType: "automatic",
          ...(values.draft ? { mode: "addToQueue", saveToDraft: true } : { mode: "shareNow" }),
          assets: images.map((asset) => ({ image: { id: asset } })),
          metadata: METADATA[service],
        },
      },
    );
    if (!createPost.post) throw new Error(createPost.message);
    const { id: postId, status } = createPost.post;
    if (values.draft && status !== "draft")
      throw new Error(`asked for a draft, but post ${postId} is ${status}: delete it in Buffer`);
    console.log(`${service}: ${status} (${postId})`);
  } catch (error) {
    // One channel failing must not keep the other from its post.
    failed = true;
    console.log(`::warning::${service}: ${error instanceof Error ? error.message : String(error)}`);
  }
}
if (failed) process.exitCode = 1;
