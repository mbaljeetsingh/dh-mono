import { defineConfig } from "vite-plus";

// Generated or recorded files: kept byte-for-byte as their generator or source wrote them.
const untouched = [
  "packages/core/fixtures/**",
  "packages/tokens/colors.ts",
  "packages/tokens/tokens-native.css",
  // Snapshot of the published blueprint artifact; the live copy is the link in AGENTS.md.
  "docs/blueprint.html",
];

export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  fmt: {
    ignorePatterns: untouched,
  },
  lint: {
    ignorePatterns: untouched,
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    options: { typeAware: true, typeCheck: true },
  },
  run: {
    cache: true,
  },
});
