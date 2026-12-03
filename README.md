# TLB Runtime: encode and decode TON cells

Open the [playground](https://ilyar.github.io/tlb/) and choose a sample schema or paste your own

- Paste a BoC to decode it as JSON, or edit JSON in Data to encode it back into a BoC
- Fift shows bits, references, depth and hashes directly from the BoC. Copy the listing to rebuild the roots in order.
- The runtime tries the last declared type first, and Decode as lets you choose another matching root
- Data opens a form for the selected root. Switch to JSON to edit the text directly, or use Copy to copy it
- Export types shows JSON Schema, TypeScript, Tolk, Python, Go and Kotlin declarations

## Share links

Share copies the schema and the contents of the selected editor, including unfinished input

Inspect a prepared link payload in the [TLB Share example](https://ilyar.github.io/tlb/#tlb-share) or read its [schema and implementation](src/share/)

Example generate type declarations by schema [scripts/type-by-schema.mjs](scripts/type-by-schema.mjs)

## Local development

Use Node.js 24 and Bun 1.4.5, run commands from the repository root

```bash
bun install --frozen-lockfile
bun run dev
```

Open [the local playground](http://127.0.0.1:5173/) in your browser. If port 5173 is busy, use the URL Vite prints next to `Local:`. Keep the terminal open while using the playground. Press `Ctrl+C` to stop the server.

Run `bun run lint`, `bun run test` and `bun run test:e2e` to check changes, then `bun run build` for a production build

After upgrading Vite, restart `bun run dev`. To test the running playground, use `PLAYWRIGHT_BASE_URL=http://127.0.0.1:5173/ bun run test:e2e` with the address printed by Vite.

To add a preset, provide `title`, `schema` and `boc` in the [sample catalog](src/samples.json). Use a TLB string or a Tolk ABI 1.0 JSON object for `schema`. The playground opens each sample in the selected schema tab. [Catalog JSON Schema](src/samples.schema.json)

## Codeberg mirror

GitHub Actions syncs `main` to [Codeberg](https://codeberg.org/ilyar/tlb) and publishes the verified GitHub Pages artifact to the `pages` branch for [Codeberg Pages](https://ilyar.codeberg.page/tlb/)

Set the `CODEBERG_AUDIENCE` variable in the GitHub Actions environment `codeberg` to the audience of the Codeberg JWT integration with repository write access to `ilyar/tlb`
