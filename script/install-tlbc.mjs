import { copyFile, mkdir, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const source = dirname(require.resolve('@ilyar/tlbc-wasm/package.json'));
const target = fileURLToPath(new URL('../public/tlbc/', import.meta.url));
await mkdir(target, { recursive: true });
for (const name of ['tlbc.js', 'tlbc.wasm', 'LICENSE.LGPL', 'GPLv2', 'LGPLv2', 'source.json']) {
    await copyFile(join(source, name), join(target, name));
}
await rm(join(target, '.installed.json'), { force: true });
