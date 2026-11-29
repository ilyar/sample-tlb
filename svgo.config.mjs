// The playground references sprite symbols from outside the SVG.
export default {
    multipass: true,
    plugins: [
        {
            name: 'preset-default',
            params: {
                overrides: {
                    cleanupIds: { preserve: ['link', 'copy', 'tick'], preservePrefixes: ['ui-'] },
                    removeHiddenElems: false,
                },
            },
        },
    ],
};
