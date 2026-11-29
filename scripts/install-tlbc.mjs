import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const version = process.argv[2]?.replace(/^v?/, 'v');
if (process.argv.length !== 3 || !/^v\d+(?:\.\d+)+$/.test(version ?? '')) {
    throw new Error('Usage: node scripts/install-tlbc.mjs <version> (example: v2026.11)');
}

const target = fileURLToPath(new URL('../public/tlbc/', import.meta.url));
const files = ['tlbc.js', 'tlbc.wasm', 'LICENSE.LGPL'];

async function installed() {
    try {
        const manifest = JSON.parse(await readFile(join(target, '.installed.json'), 'utf8'));
        if (manifest.version !== version) return false;
        for (const file of files) {
            const data = await readFile(join(target, file));
            if (manifest.hashes[file] !== digest(data)) return false;
        }
        return true;
    } catch {
        return false;
    }
}

function digest(bytes) {
    return createHash('sha256').update(bytes).digest('hex');
}

async function download(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Download failed (${response.status}): ${url}`);
    return Buffer.from(await response.arrayBuffer());
}

if (!(await installed())) {
    await mkdir(target, { recursive: true });
    const staging = await mkdtemp(join(target, '.install-'));
    try {
        const archive = await download(
            `https://github.com/ton-blockchain/ton/releases/download/${version}/ton-wasm.zip`,
        );
        const checksums = {
            'v2026.10': '03b9fbceedadd40ad4d4f3a08f769c35ee0023b713c18ba65baaf9742b5cac8d',
            'v2026.11': '6bf88d349a0be5b289f8a459fb38cf445abc060e4de6229771e12d9e2334a198',
        };
        if (checksums[version] && digest(archive) !== checksums[version]) {
            throw new Error('Unexpected checksum for ton-wasm.zip');
        }
        await writeFile(join(staging, 'ton-wasm.zip'), archive);
        execFileSync('unzip', ['-q', 'ton-wasm.zip', 'tlbc.js', 'tlbc.wasm'], { cwd: staging });
        await writeFile(
            join(staging, 'LICENSE.LGPL'),
            await download(`https://raw.githubusercontent.com/ton-blockchain/ton/${version}/LICENSE.LGPL`),
        );
        const hashes = {};
        for (const file of files) hashes[file] = digest(await readFile(join(staging, file)));
        await writeFile(join(staging, '.installed.json'), JSON.stringify({ version, hashes }));
        for (const file of [...files, '.installed.json']) await rename(join(staging, file), join(target, file));
    } finally {
        await rm(staging, { recursive: true, force: true });
    }
}
