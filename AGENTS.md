# AGENTS.md

**Hukam**: the daily Hukamnama from Sri Darbar Sahib, read the way it sits on the Ang and heard with its own recitation and Katha, every line lit as it is read. iOS, Android and web. The blueprint (research, screens, decisions) is https://claude.ai/artifact/DdhghX8vtDNYzfqLPHZvgD.

## Principles

- **Don't rebuild what already works.** Gurdwara screens use SikhiToTheMax; live Kirtan and Darbar Sahib recordings are Kirtan Player (kp-mono); Gurbani search is SikhiToTheMax and iGurbani. Hukam is for what nobody does yet: read-along with the Hukamnama's own audio, Katha you can follow line by line, an alert the moment it's published, and a WhatsApp Status image worth sharing.
- **Keep it simple.** Four tabs (Today, Calendar, Vaak, Saved), one player above them. No sign-in in v1: everything a person saves stays on the phone.
- **Light by default**, dark as one switch. Share images are always light. Now Playing always uses the dark palette.
- **One file per day is the contract.** Every surface reads `Day` (`packages/core/src/day.ts`) and nothing else. Only the poll cron (`apps/web/crons/`) talks to BaniDB.

## Layout

The structure follows each tool's own standard rather than inventing one: Vite+'s monorepo template (`apps/`, `packages/`, `tools/`), Void's app conventions inside the web app, Expo's recommended app layout inside the mobile app, and internal packages that export TypeScript source, as create-t3-turbo does.

```
apps/
  web/              TanStack Start + Void. One Cloudflare deployment holds everything server-side:
    src/routes/       pages and API routes (TanStack Start); routeTree.gen.ts is generated
    src/components/   page parts; ui/ is shadcn on Base UI (components.json)
    src/days.ts       the only way pages get a Day (server functions; the fixture now, R2 later)
    src/poll-hukamnama.ts  the poll's logic and its tests, kept out of crons/ (every file there is a job)
    crons/            scheduled jobs: the morning poll of BaniDB and SGPC, a thin wrapper over src/
    queues/           (coming) queue consumers: sending pushes
    db/               (coming) schema.ts + migrations/ (D1: devices, alert times, calendar days)
    env.ts            (when the first variable is needed) validated environment variables (`void/env`)
    void.config.ts    Void overrides only (caching, prerender); resources are inferred from code
    void.lock.json    written by Void, committed; .void/ and .cloudflare/ are generated and ignored
  mobile/           Expo (coming), per Expo's structure guide:
    src/app/          routes only: every file is a route
    src/screens/      screen bodies the routes render; private parts colocated
    src/components/   reusable UI; src/hooks/, src/utils/ alongside
    assets/, app.json, eas.json
packages/
  core/             @dh/core: the Day contract (Zod), BaniDB → Day mapping, read-along, Gurmukhi helpers. No framework
  tokens/           @dh/tokens: kp-mono's palette, copied so Hukam and Kirtan Player look like one family
tools/
  aligner/          (coming) Python read-along job, run by GitHub Actions
```

Rules that come with it:

- **No separate Worker apps.** In Void, crons and queues live in the app that deploys them, so the poll job and push sender are folders in `apps/web`, not apps of their own.
- **A new package only when a second app needs the code.** Until then it stays in the app.
- **Packages export their TypeScript source** (`"exports": { ".": "./src/index.ts" }`); Vite and Metro both read it, so there is no build step.
- **Files are kebab-case; tests sit next to the file they test** (`read-along.ts`, `read-along.test.ts`).
- **One lint and format config, at the root** (`vite.config.ts`). Package-specific rules go in its `overrides`, never in package configs (Vite+'s rule).
- **Shared versions go in the pnpm catalog** (`pnpm-workspace.yaml`), referenced as `catalog:`.

`packages/core/fixtures/day-2026-12-01.json` is a real day: BaniDB's response for 1 Dec 2026 plus line timings from the first aligner probe on that day's SGPC audio. Every app starts from it until the poll cron writes real days. Rebuild it with `vp run @dh/core#fixture`.

## Commands

```bash
vp install                 # after pulling
vp check                   # format + lint + type-check, whole repo
vp run -r test             # tests in every package
vp run ready               # check and test (build joins once apps exist): run before every push
```

In `apps/web`, `vp dev` serves the site (`/` is the newest day, `/YYYY-MM-DD` any day held). Crons don't fire in dev: the dev server prints a `curl` with a trigger token for `/__void/scheduled`, and the poll then writes to local R2 under `.void/`.

## Deploying

Everything except the phone apps runs on Cloudflare, deployed with [Void](https://void.cloud/guide/deployment) to our own Cloudflare account. Follow Void's conventions as they are (`crons/`, `queues/`, `void.config.ts`, `void deploy`) and let it create D1, R2, KV and Queues from the code. Don't add other deploy tooling or config; if something doesn't work, solve that one problem when it comes up. The phone apps ship through Expo EAS; the read-along aligner (Python) runs in GitHub Actions, as in kp-mono.

Void needs Node `^24.22.0 || >=26.12.0`; `.nvmrc` pins 24.22.3 (`nvm install`).

## Conventions

- **Comments explain why**, often the incident or fact that forced the code (SGPC overwriting the same MP3 URL daily, for example). Keep them accurate when the code under them changes.
- **Rules live in `@dh/core`**, data access will live in `@dh/api`. Apps don't re-derive either.
- **Sources are always named.** Every translation carries its BaniDB source key; the UI shows it.
- **Audio timings are only trusted when `timingsMatch()`** says they belong to the file at the URL right now.
- Imports inside packages use explicit `.ts` extensions; packages export their TypeScript source directly (no build step).

## Generated or recorded files — never edit by hand

- `packages/tokens/colors.ts`, `tokens-native.css`: `vp run @dh/tokens#generate` after editing `tokens.css`. When kp-mono's palette changes, copy its `tokens.css` and regenerate.
- `packages/core/fixtures/*`: recorded API responses and probe output. `day-*.json` comes from `scripts/make-fixture.ts`.

<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Built-in Commands vs Scripts

`vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts cannot overwrite built-ins, so `vp dev` and `vp run dev` may do different things. Check `package.json` and `vite.config.ts` first, and run `vp run <name>` when the project defines a script or task with that name.

## Running Scripts

Run TypeScript and JavaScript files with `vpx <file>`, for example `vpx ./scripts/seed.ts --dry-run`. It handles enums, decorators, JSX, and tsconfig `paths`, so do not add `tsx` or `ts-node` to run scripts. `vpx --watch <file>` reruns the file when a file it uses changes, in place of `tsx watch`. `vp node <file>` runs plain Node.js.

## Tool Versions

Run `vp toolchain` to show versions and relationships in the active Vite+
release. Add a tool name to select part of the graph. For example, run
`vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use
`vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->
