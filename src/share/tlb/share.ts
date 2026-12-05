import type { Cell } from '@ton/core';
import { runtimeBy } from '@ton-community/tlb-runtime';

import shareSchema from './share.tlb?raw';
import type { Share } from './share.d';

const runtime = runtimeBy<Share>(shareSchema, { autoText: false });

export function encodeShareCell(value: Share): Cell {
    return runtime.encodeCell(value);
}

export function decodeShareCell(cell: Cell): Share {
    return runtime.decodeCell(cell, { rootType: 'Share', exact: true });
}
