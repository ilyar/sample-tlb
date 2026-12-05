import { mkdir, writeFile } from 'node:fs/promises';

const source = 'https://raw.githubusercontent.com/ilyar/ilyar/main/ilyar.svg';
const response = await fetch(source, { signal: AbortSignal.timeout(30000) });
if (!response.ok) throw new Error(`Unable to download ilyar.svg: HTTP ${response.status}`);
const svg = await response.text();
if (!svg.trimStart().startsWith('<svg')) throw new Error('Expected an SVG from ' + source);
await mkdir(new URL('../public/', import.meta.url), { recursive: true });
await writeFile(new URL('../public/ilyar.svg', import.meta.url), svg);
