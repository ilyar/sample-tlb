import { decodeShareState, encodeShareState } from './share/tlb/share';

test.each(['Schema_tlb', 'Schema_abi'] as const)(
    'preserves the explicit %s format without inspecting source text',
    async (kind) => {
        const state = {
            kind: 'Share' as const,
            schema: { kind, data: '{ unfinished schema' },
            payload: { kind: 'Payload_none' as const },
        };
        expect(await decodeShareState(await encodeShareState(state))).toEqual(state);
    },
);

test.each(['#schema=x&boc=y', '#tlb=old'])('does not open legacy links: %s', async (hash) => {
    expect(await decodeShareState(hash)).toBeUndefined();
});
