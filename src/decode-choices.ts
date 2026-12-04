import { Cell } from '@ton/core';
import { Result, TLBConstructor, TLBRuntime, TypedCell } from '@ton-community/tlb-runtime';

import type { DecodeChoice as Choice } from './processor-types';

export type DecodeChoice = Choice<TypedCell>;

// Keep expressions such as (n + 2) together. Leading ~ marks an output parameter.
function inputArgs(c: TLBConstructor): (string | number)[] {
    const result = c.declaration
        .slice(c.declaration.lastIndexOf('=') + 1)
        .trim()
        .replace(/;$/, '');
    let depth = 0;
    let token = '';
    const tokens: string[] = [];
    for (const ch of result + ' ') {
        if (ch === '(') depth++;
        if (ch === ')') depth--;
        if (/\s/.test(ch) && !depth && token !== '~') {
            if (token) tokens.push(token);
            token = '';
        } else token += ch;
    }
    const args = tokens.slice(1);
    const firstOutput = args.findIndex((arg) => arg.startsWith('~'));
    return args
        .slice(0, firstOutput < 0 ? args.length : firstOutput)
        .map((arg) => (/^\d+$/.test(arg) ? Number(arg) : arg));
}

export function withArguments(runtime: TLBRuntime, cell: Cell, choice: DecodeChoice, args: number[]) {
    const decoded = runtime.decodeCell(cell, { rootType: choice.root, args, exact: true });
    if (!runtime.encodeCell(decoded).equals(cell)) {
        throw new Error('The arguments do not match this cell');
    }
    return decoded;
}

export function decodeChoices(runtime: TLBRuntime, cell: Cell): DecodeChoice[] {
    const choices: DecodeChoice[] = [];
    const pending: DecodeChoice[] = [];
    const taggedErrors: Error[] = [];
    for (const type of runtime.getTypes().values()) {
        const slice = cell.beginParse();
        const constructors = type.constructors.filter(
            (c) =>
                c.declaration &&
                c.tag.bitLen <= slice.remainingBits &&
                (!c.tag.bitLen || slice.preloadUintBig(c.tag.bitLen) === BigInt(c.tag.binary)),
        );
        if (!constructors.length) continue;
        let plain: Result<TypedCell>;
        try {
            plain = { success: true, value: runtime.decodeCell(cell, { rootType: type.name, exact: true }) };
        } catch (error) {
            plain = { success: false, error: error instanceof Error ? error : new Error('Invalid cell') };
            if (constructors.some((c) => c.tag.bitLen > 0) && !/variable|parameter|argument/i.test(plain.error.message))
                taggedErrors.push(plain.error);
        }
        const complete = plain.success ? plain.value : undefined;
        for (const c of constructors) {
            if (c.parameters.some((p) => p.variable.type === 'Type')) continue;
            const args = inputArgs(c);
            const choice: DecodeChoice = { label: [type.name, ...args].join(' '), root: type.name, args };
            if (args.length && args.every((arg): arg is number => typeof arg === 'number')) {
                try {
                    choice.value = withArguments(runtime, cell, choice, args);
                    choice.resolvedArgs = args;
                } catch {
                    continue;
                }
            } else if (
                complete &&
                args.every(
                    (arg, i) => typeof arg === 'number' || typeof complete[c.parameters[i].variable.name] === 'number',
                )
            ) {
                choice.value = complete;
                choice.resolvedArgs = args.map((arg, i) =>
                    typeof arg === 'number' ? arg : Number(complete[c.parameters[i].variable.name]),
                );
            } else if (args.some((arg) => typeof arg === 'string')) {
                const fields = c.fields.filter((f) => !f.implicit);
                const field = fields.length === 1 ? fields[0].fieldType : undefined;
                if (
                    args.length === 1 &&
                    field?.kind === 'TLBBitsType' &&
                    field.bits.kind === 'TLBVarExpr' &&
                    field.bits.x === args[0]
                ) {
                    try {
                        choice.resolvedArgs = [cell.bits.length - c.tag.bitLen];
                        choice.value = withArguments(runtime, cell, choice, choice.resolvedArgs);
                    } catch {
                        continue;
                    }
                } else if (plain.success ? !complete : !/variable|parameter|argument/i.test(plain.error.message))
                    continue;
            } else continue;
            if (!choice.value && !complete) {
                pending.push(choice);
                continue;
            }
            if (
                choices.some(
                    (existing) => existing.label === choice.label && existing.value?.kind === choice.value?.kind,
                )
            )
                continue;
            choices.push(choice);
        }
    }
    if (!choices.length && !pending.length && taggedErrors.length) throw taggedErrors[0];
    return choices.length ? choices : pending;
}
