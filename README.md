# Daily Hukamnama (dh-mono)

The daily Hukamnama from Sri Darbar Sahib, Amritsar: the text as it sits on the Ang, its recitation and Katha with every line lit as it is read, an alert the moment it's published, and a WhatsApp Status image worth sharing. iOS, Android and web.

Built with [Vite+](https://viteplus.dev/guide/). Gurbani data from [BaniDB](https://github.com/KhalisFoundation/banidb-api) (Khalis Foundation); audio from [SGPC](https://sgpc.net/).

## Development

```bash
vp install
vp check          # format, lint, type-check
vp run -r test    # tests
vp run ready      # everything, before pushing
```

See [AGENTS.md](AGENTS.md) for the layout, the daily-file contract and conventions.

## Licence

The code is licensed under the [GNU Affero General Public License v3.0 or later](LICENSE) (AGPL-3.0-or-later). If you run a modified version as a service, you must offer its source to the people who use it.

The licence covers the code in this repository, not:

- Gurbani text and translations, which come from BaniDB (Khalis Foundation) under its own terms, including the recorded responses in `packages/core/fixtures/`;
- SGPC's audio, Hukamnama text and Jantri (`packages/core/jantri/`);
- the Hukamnama name and logo (`packages/tokens/brand/`, `apps/web/public/brand/`): a fork must use its own.
