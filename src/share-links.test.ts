import { beginCell } from '@ton/core';

import { decodeLinkState } from './share-links';
import { payloadText } from './share/tlb/share';

test('opens legacy query links and the original #tlb byte-snake envelope', async () => {
    const schema = '_ value:uint64 = Example;';
    const cell = beginCell().storeUint(9007199254740993n, 64).endCell();
    const boc = cell.toBoc().toString('base64');
    const snake = beginCell()
        .storeUint(Buffer.byteLength(schema) * 8, 10)
        .storeBuffer(Buffer.from(schema))
        .storeBit(0)
        .endCell();
    const envelope = beginCell()
        .storeUint(1, 8)
        .storeBit(0)
        .storeRef(snake)
        .storeUint(1, 2)
        .storeRef(cell)
        .storeBit(0)
        .endCell();
    for (const hash of [
        '#schema=' + encodeURIComponent(schema) + '&boc=' + encodeURIComponent(boc),
        '#tlb=' + envelope.toBoc().toString('base64url'),
    ]) {
        const shared = await decodeLinkState(hash);
        expect(shared?.schema.data).toBe(schema);
        expect(payloadText(shared!.payload)).toBe(boc);
    }
});
