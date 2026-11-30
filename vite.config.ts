import { lezer } from '@lezer/generator/rollup';
import { nodePolyfills } from 'vite-plugin-node-polyfills';
import { visualizer } from 'rollup-plugin-visualizer';

const isDevelop = !process.argv.includes('production');

export default {
    base: isDevelop ? '/' : '/sample-tlb/',
    plugins: [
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
                // The TL-B parser selects visit methods by AST constructor name.
                keepNames: true,
                codeSplitting: {
                    groups: [{ name: 'editor', test: /node_modules\/(?:@codemirror|@lezer)\// }],
                },
            },
        },
        chunkSizeWarningLimit: 1000,
    },
};
