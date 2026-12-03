# TLB Runtime: local development

## Run

Use Node.js 24 and Bun 1.4.5, as configured in [package.json](package.json) and [CI](.github/workflows/build.yml)

Run from the repository root:

```bash
bun install --frozen-lockfile
bun run dev
```

Open the address printed next to `Local:`, normally http://127.0.0.1:5173/, and keep the terminal open

Press `Ctrl+C` to stop the server, restart it after upgrading Vite

## Check

Install Playwright browsers once:

```bash
bun run test:e2e:install
```

Run before submitting code changes:

```bash
bun run lint
bun run test --runInBand
bun run test:e2e
```

The [E2E configuration](playwright.config.ts) builds the app and tests it in Chromium, Firefox and WebKit, CI runs Chromium

To test an already running dev server:

```bash
PLAYWRIGHT_BASE_URL=http://127.0.0.1:5173/ bun run test:e2e:chromium
```

Use the actual dev server address if Vite selects another port

## Samples and generated types

Add presets to [data/samples.json](data/samples.json), following [data/schema.json](data/schema.json)

Each preset requires `title`, `schema` and `boc`, the schema accepts a TLB string or a Tolk ABI 1.0 object

After changing the [Share schema](src/share/share.tlb), regenerate its declarations:

```bash
bun run gen:type
```

For another schema, use the [generator](script/type-by-schema.mjs), which writes a sibling `.d.ts` file:

```bash
node script/type-by-schema.mjs path/to/schema.tlb
```

## Build and deploy

```bash
bun run build
```

The build writes the site to `dist`, including its social preview

The [release workflow](.github/workflows/release.yml) deploys GitHub Pages after QA, Chromium tests and the build pass, it also mirrors pushes to `main` and publishes the verified artifact to Codeberg

For Codeberg, set `CODEBERG_AUDIENCE` in the GitHub Actions environment `codeberg` to the audience of a Codeberg JWT integration with write access to `ilyar/tlb`

If the integration checks repository or workflow claims, use `ilyar/tlb` and `ilyar/tlb/.github/workflows/release.yml@refs/heads/main`

Configure the Codeberg `git-pages` webhook with Site URL `https://ilyar.codeberg.page/tlb/`, see [Codeberg Pages setup](https://codeberg.page/)
