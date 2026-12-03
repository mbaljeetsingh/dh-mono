import { createReadStream, statSync } from "node:fs";
import { join } from "node:path";

import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { voidPlugin } from "void";
import { defineConfig, type Plugin } from "vite-plus";

/**
 * Dev only: serves local copies of a day's recordings from `.dev-audio/` (gitignored) at
 * `/dev-audio/`, with their file times as Last-Modified and Range support so seeking
 * works. SGPC replaces its files every morning, so read-along can only be tried on the
 * real file for a few hours; with a copy saved (`curl -R` keeps the time), the page's
 * usual check accepts it any time. Never part of a build, and copies are never deployed.
 */
function devAudio(): Plugin {
  const dir = join(import.meta.dirname, ".dev-audio");
  return {
    name: "dh:dev-audio",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/dev-audio", (req, res, next) => {
        const name = (req.url ?? "").split("?")[0]!.replace(/^\//, "");
        if (!/^[a-z]+-\d{4}-\d{2}-\d{2}\.mp3$/.test(name)) return next();
        let size: number;
        let mtime: Date;
        try {
          ({ size, mtime } = statSync(join(dir, name)));
        } catch {
          res.statusCode = 404;
          return res.end();
        }
        res.setHeader("Content-Type", "audio/mpeg");
        res.setHeader("Accept-Ranges", "bytes");
        res.setHeader("Last-Modified", mtime.toUTCString());
        const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? "");
        let start = 0;
        let end = size - 1;
        if (range) {
          start = range[1] ? Number(range[1]) : size - Number(range[2]);
          end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
          res.statusCode = 206;
          res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
        }
        res.setHeader("Content-Length", end - start + 1);
        if (req.method === "HEAD") return res.end();
        createReadStream(join(dir, name), { start, end }).pipe(res);
      });
    },
  };
}

export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [
    devAudio(),
    // Void must come before the framework plugin: it supplies the Cloudflare runtime TanStack Start renders in.
    voidPlugin(),
    tanstackStart(),
    react(),
    tailwindcss(),
  ],
});
