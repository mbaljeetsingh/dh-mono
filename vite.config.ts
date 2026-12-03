import { defineConfig } from "vite-plus";

// Generated or recorded files: kept byte-for-byte as their generator or source wrote them.
const untouched = [
  "packages/core/fixtures/**",
  "packages/tokens/colors.ts",
  "packages/tokens/tokens-native.css",
  // Snapshot of the published blueprint artifact; the live copy is the link in AGENTS.md.
  "docs/*.html",
  // Rewritten by TanStack Router's generator on every dev and build run.
  "apps/web/src/routeTree.gen.ts",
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
    // Oxlint's defaults plus react, for the hooks rules: hooks mistakes were a common source
    // of bugs in kp-mono (#16).
    plugins: ["typescript", "unicorn", "oxc", "react"],
    rules: {
      "vite-plus/prefer-vite-plus-imports": "error",
      "react/rules-of-hooks": "error",
      "react/exhaustive-deps": "error",
    },
    options: { typeAware: true, typeCheck: true },
  },
  run: {
    cache: true,
  },
});
