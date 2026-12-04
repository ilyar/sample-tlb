import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { lezer } from '@lezer/generator/rollup';
import { nodePolyfills } from 'vite-plugin-node-polyfills';
import { visualizer } from 'rollup-plugin-visualizer';

const require = createRequire(import.meta.url);
const runtimeVersion: string = JSON.parse(
    readFileSync(require.resolve('@ton-community/tlb-runtime/package.json'), 'utf8'),
).version;

const abiCodecVersion: string = JSON.parse(
    readFileSync(require.resolve('@ton/tolk-abi-to-typescript/package.json'), 'utf8'),
).version;

const tlbcVersion: string = JSON.parse(readFileSync(require.resolve('@ilyar/tlbc-wasm/package.json'), 'utf8')).version;
const tlbcPrUrl: string = JSON.parse(readFileSync(require.resolve('@ilyar/tlbc-wasm/source.json'), 'utf8')).pullRequest
    .url;

const projectPackage = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const demoVersion: string = projectPackage.version;
const runtimeSource: string = projectPackage.devDependencies['@ton-community/tlb-runtime'];
const runtimeCommit = runtimeSource.match(/\/releases\/download\/[^/]*-([0-9a-f]{7,40})\//i)?.[1].slice(0, 7);
const runtimeBuildVersion = runtimeCommit ? `${runtimeVersion}+${runtimeCommit}` : runtimeVersion;
const commitHash = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim().slice(0, 7);
const playgroundVersion = `${demoVersion}+${commitHash}`;

const isDevelop = !process.argv.includes('production');

export default {
    base: isDevelop ? '/' : '/tlb/',
    plugins: [
        {
            name: 'application-versions',
            transformIndexHtml(html: string) {
                return html
                    .replaceAll('%PLAYGROUND_VERSION%', playgroundVersion)
                    .replaceAll('%RUNTIME_VERSION%', runtimeBuildVersion)
                    .replaceAll('%ABI_CODEC_VERSION%', abiCodecVersion)
                    .replaceAll('%TLBC_VERSION%', tlbcVersion)
                    .replaceAll('%TLBC_PR_URL%', tlbcPrUrl);
            },
        },
        lezer(),
        nodePolyfills({
            include: ['buffer'],
        }),
        visualizer({
            filename: 'stats.html',
            gzipSize: true,
            brotliSize: true,
        }),
    ],
    define: {
        global: 'globalThis',
        'import.meta.env.GENERATOR_RUNTIME': JSON.stringify(`@ton-community/tlb-runtime ${runtimeBuildVersion}`),
        'import.meta.env.GENERATOR_ABI': JSON.stringify(`@ton/tolk-abi-to-typescript ${abiCodecVersion}`),
        'import.meta.env.GENERATOR_TLBC': JSON.stringify(`tlbc ${tlbcVersion}`),
        'import.meta.env.GENERATOR_PLAYGROUND': JSON.stringify(`playground ${playgroundVersion}`),
    },
    resolve: {
        dedupe: ['@codemirror/view', '@codemirror/state', '@codemirror/language'],
        alias: {
            buffer: 'buffer',
        },
    },
    optimizeDeps: {
        include: [
            'buffer',
            '@ton-community/tlb-runtime/type-export.js',
            '@ton-community/tlb-runtime/dist/type-graph',
            'highlight.js/lib/core',
            ...['go', 'json', 'kotlin', 'python', 'swift', 'typescript'].map(
                (lang) => 'highlight.js/lib/languages/' + lang,
            ),
        ],
    },
    build: {
        target: 'esnext',
        minify: 'oxc',
        rolldownOptions: {
            output: {
                // The TLB parser selects visit methods by AST constructor name.
                keepNames: true,
                codeSplitting: {
                    groups: [{ name: 'editor', test: /node_modules\/(?:@codemirror|@lezer)\// }],
                },
            },
        },
        chunkSizeWarningLimit: 1000,
    },
};
