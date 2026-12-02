/// <reference types="node" />
/**
 * Serves local copies of a day's audio to the dev build, for testing
 * read-along after SGPC has overwritten the file the timings were made from.
 *
 *   vpx scripts/serve-audio.ts ~/audio 8790
 *
 * then in the app's Settings → Developer, set the audio server to
 * http://localhost:8790 (the simulator reaches this Mac at localhost).
 * Files are named `hukamnama-YYYY-MM-DD.mp3` and `katha-YYYY-MM-DD.mp3`.
 *
 * Two things a plain static server gets wrong for this:
 * - Last-Modified comes from each file's mtime, and the app trusts timings
 *   only when it equals the fixture's `lastModified`. Set it when you save a
 *   copy: `TZ=UTC touch -t 202612020023.48 hukamnama-2026-12-02.mp3`.
 * - Range requests: AVPlayer won't play or seek an MP3 over HTTP without them.
 */
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { basename, join, resolve } from "node:path";

const dir = resolve(process.argv[2] ?? ".");
const port = Number(process.argv[3] ?? 8790);

createServer((req, res) => {
  const name = basename(decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname));
  console.log(req.method, req.url, req.headers.range ?? "");
  let size: number;
  let mtime: Date;
  try {
    ({ size, mtime } = statSync(join(dir, name)));
  } catch {
    res.writeHead(404).end();
    return;
  }
  const headers = {
    "content-type": "audio/mpeg",
    "accept-ranges": "bytes",
    "last-modified": mtime.toUTCString(),
  };
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? "");
  if (range) {
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    res.writeHead(206, {
      ...headers,
      "content-range": `bytes ${start}-${end}/${size}`,
      "content-length": end - start + 1,
    });
    if (req.method === "HEAD") res.end();
    else createReadStream(join(dir, name), { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, { ...headers, "content-length": size });
  if (req.method === "HEAD") res.end();
  else createReadStream(join(dir, name)).pipe(res);
}).listen(port, () => console.log(`Serving ${dir} at http://localhost:${port}`));
