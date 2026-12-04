export enum DataFormat {
    hex,
    base64,
}

export enum Focus {
    boc,
    data,
}

export interface CellData {
    bocFormat: DataFormat;
    schema: string;
    boc: string;
    data: string;
}

export interface DecodeChoice<T = unknown> {
    label: string;
    root: string;
    args: (number | string)[];
    resolvedArgs?: number[];
    value?: T;
}
