import { beginCell, type Cell } from '@ton/core';
import {
    DynamicCtx,
    packToBuilderDynamic,
    unpackFromSliceDynamic,
    type ContractABI,
} from '@ton/tolk-abi-to-typescript';

import abi from './share.abi.json';
import type { Share } from './share.d';

const context = new DynamicCtx(abi as ContractABI);
const rootType = abi.storage.storage_ty_idx;

export function encodeShareCell(value: Share): Cell {
    const builder = beginCell();
    packToBuilderDynamic(context, rootType, value, builder);
    return builder.endCell();
}

export function decodeShareCell(cell: Cell): Share {
    const slice = cell.beginParse();
    const value = unpackFromSliceDynamic(context, rootType, slice) as Share;
    slice.endParse();
    return value;
}
