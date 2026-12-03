/**
 * A day's share images: align.yml draws them with Chromium each morning and PUTs them here
 * (bearer ALIGNER_TOKEN); the Share menus on the web and in the app fetch them.
 */
import { createFileRoute } from "@tanstack/react-router";
import { storage } from "void/storage";

import env from "../../../env.ts";
import { bearerMatches } from "@/pipeline/timings-upload";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const FORMATS = new Set(["status", "post", "line"]);
const MAX_BODY = 4 * 1024 * 1024;
const PNG = [0x89, 0x50, 0x4e, 0x47];

type Params = { date: string; format: string };
const valid = (p: Params) => DATE.test(p.date) && FORMATS.has(p.format);
const key = (p: Params) => `share/${p.date}/${p.format}.png`;

export const Route = createFileRoute("/api/share/$date/$format")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const object = valid(params) ? await storage.get(key(params)) : null;
        if (!object) return new Response(null, { status: 404 });
        // An hour: a later align run of the same day draws them again.
        return new Response(object.body, {
          headers: { "content-type": "image/png", "cache-control": "public, max-age=3600" },
        });
      },
      PUT: async ({ request, params }) => {
        if (!env.ALIGNER_TOKEN)
          return Response.json({ error: "uploads are not configured" }, { status: 503 });
        if (!(await bearerMatches(request.headers.get("authorization"), env.ALIGNER_TOKEN)))
          return Response.json({ error: "unauthorized" }, { status: 401 });
        if (!valid(params)) return Response.json({ error: "not found" }, { status: 404 });
        const body = await request.arrayBuffer();
        if (body.byteLength > MAX_BODY)
          return Response.json({ error: "body too large" }, { status: 413 });
        if (!PNG.every((b, i) => new Uint8Array(body)[i] === b))
          return Response.json({ error: "body must be a PNG" }, { status: 415 });
        await storage.put(key(params), body, { httpMetadata: { contentType: "image/png" } });
        return Response.json({ stored: key(params) }, { status: 201 });
      },
    },
  },
});
