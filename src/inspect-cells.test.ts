import { beginCell, Cell, convertToMerkleProof } from '@ton/core';

import { inspectCells, inspectionToFift } from './inspect-cells';

it('preserves root and reference order and constructs shared cells only once', () => {
    const leaf = beginCell().storeBit(true).endCell();
    const parent = beginCell().storeRef(leaf).storeRef(Cell.EMPTY).storeRef(leaf).endCell();
    const inspection = inspectCells([leaf, parent, leaf]);
    expect(inspection.rootIds).toEqual([0, 1, 0]);
    expect(inspection.rows[1].refs).toEqual([0, 2, 0]);
    const code = inspectionToFift(inspection)
        .split('\n')
        .filter((line) => !line.trimStart().startsWith('//'));
    expect(code).toEqual([
        '<b x{C_} s,',
        'b> dup constant cell-0',
        '<b x{} s,',
        '  cell-0 ref,',
        '  <b x{} s,',
        '  b> ref,',
        '  cell-0 ref,',
        'b>',
        'cell-0',
    ]);
});

it('reports every significant hash and depth for a pruned branch inside a proof', () => {
    const leaf = beginCell().storeUint(42, 8).endCell();
    const branch = beginCell()
        .storeUint(1, 8)
        .storeUint(1, 8)
        .storeBuffer(leaf.hash())
        .storeUint(0, 16)
        .endCell({ exotic: true });
    const inspection = inspectCells([convertToMerkleProof(branch)]);
    expect(inspection.rows[1].levels).toEqual([
        { level: 0, depth: 0, hash: leaf.hash().toString('hex') },
        { level: 1, depth: 0, hash: branch.hash().toString('hex') },
    ]);
    const text = inspectionToFift(inspection);
    expect(text).toContain('PrunedBranch');
    expect(text).toContain('mask 001');
    expect(text).toContain('b>spec ref,');
    expect(text.endsWith('b>spec')).toBe(true);
});
