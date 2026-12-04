import { Cell } from '@ton/core';

import { decodeContainer } from './share/tlb/transport';
import type { Share } from './share/tlb/share.d';
import { bocPayload } from './share/tlb/share';

// The original #tlb envelope stored length-prefixed byte snakes.
function bytes(cell: Cell): Buffer {
    const chunks: Buffer[] = [];
    let next: Cell | undefined = cell;
    while (next) {
        if (chunks.length >= 2048) throw new Error('Share field exceeds 2048 chunks');
        const slice = next.beginParse();
        const length = slice.loadUint(10);
        if (length > 1008 || length % 8) throw new Error('Invalid SnakeBytes length');
        chunks.push(slice.loadBuffer(length / 8));
        next = slice.loadBit() ? slice.loadRef() : undefined;
        slice.endParse();
    }
    return Buffer.concat(chunks);
}

export async function decodeLegacy(value: string): Promise<Share> {
    const roots = Cell.fromBoc(await decodeContainer(value));
    if (roots.length !== 1) throw new Error('Share must have one root');
    const slice = roots[0].beginParse();
    if (slice.loadUint(8) !== 1) throw new Error('Unknown share version');
    const compressed = slice.loadBit();
    let schema = bytes(slice.loadRef());
    if (compressed) schema = await decodeContainer('deflate.' + schema.toString('base64url'));
    const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
    const tag = slice.loadUint(2);
    let boc = '';
    if (tag === 1) boc = slice.loadRef().toBoc().toString('base64');
    else if (tag === 2) boc = decoder.decode(bytes(slice.loadRef()));
    else if (tag !== 0) throw new Error('Unknown BoC input');
    if (slice.loadBit()) bytes(slice.loadRef()); // Historic root hint; infer from the cell today.
    slice.endParse();
    return { kind: 'Share', schema: { kind: 'Schema', data: decoder.decode(schema) }, payload: bocPayload(boc) };
}
