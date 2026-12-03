import { expect } from '@jest/globals';
import { Address, beginCell, Cell, Dictionary } from '@ton/core';
import { runtimeBy, TLBSchemaError } from '@ton-community/tlb-runtime';
import Ajv2020 from 'ajv/dist/2020';

import { readBocRoots } from './boc';
import catalogSchema from '../data/schema.json';
import samples from '../data/samples.json';
import { CellProcessor } from './cell-processor';

describe('documentation samples', () => {
    it('matches the published sample catalog schema', () => {
        const validate = new Ajv2020().compile(catalogSchema);
        expect(validate(samples) ? [] : validate.errors).toEqual([]);
        expect(validate([{ title: 'Incomplete', boc: '00', schema: {} }])).toBe(false);
    });

    // TON cells can be independently allocated while representing the same bits and references.
    expect.addEqualityTesters([
        (left, right) => (left instanceof Cell && right instanceof Cell ? left.equals(right) : undefined),
        function (left, right) {
            if (left instanceof Dictionary && right instanceof Dictionary)
                return this.equals(new Map(left), new Map(right));
            return undefined;
        },
        (left, right) => (left instanceof Address && right instanceof Address ? left.equals(right) : undefined),
    ]);

    const expectedFailure: Record<string, RegExp> = {
        Message: /Message\.text has a variable width of \(len \* 8\)/,
        Simple: /Maybe: multiple specializations/,
        'Contained complex expressions': /TYPE_\d+: anonymous type/,
        Parameterized: /B: expected concrete numeric argument for input/,
        'Implicit fields and the negate operator (~)': /Calculated: implicit or anonymous field/,
        'Negate operator (~) in type definition': /Define: expected concrete numeric argument for n/,
        Unary: /Unary: expected concrete numeric argument/,
        HashmapAugE: /HmLabel: expected concrete numeric argument for n/,
        PfxHashmap: /HmLabel: expected concrete numeric argument for n/,
        VarHashmap: /HmLabel: expected concrete numeric argument for n/,
        VmTuple: /VmTuple: expected concrete numeric argument/,
        'Inline SnakeString': /Comment\.text: inline SnakeString/,
    };
    for (const title of [
        'DNS record set',
        'DNS smart contract address',
        'DNS next resolver',
        'DNS ADNL address',
        'DNS storage address',
    ]) {
        expectedFailure[title] = /DNSRecord_dns_adnl_address\.proto_list: presence depends on \(flags \. 0\)/;
    }

    it('round-trips Grams as an explicit root of Simple', () => {
        const sample = samples.find(({ title }) => title === 'Simple')!;
        const original = runtimeBy(sample.schema);
        const options = { rootType: 'Grams', exact: true };
        const converted = runtimeBy(original.toTolkABI({ rootType: options.rootType }));
        const cell = beginCell().storeCoins(12345n).endCell();
        const data = converted.decodeCell(cell, options);
        expect(data).toEqual(original.decodeCell(cell, options));
        expect(converted.encodeCell(data).equals(cell)).toBe(true);
    });

    it.each(samples)('$title loads its prepared cell', (sample) => {
        const processor = CellProcessor.from(
            typeof sample.schema === 'string' ? sample.schema : JSON.stringify(sample.schema),
        );
        expect(processor.updateBoc(sample.boc).success).toBe(true);
        let choice = processor.choices[processor.defaultChoice];
        if (sample.kind) {
            const index = processor.choices.findIndex((choice) => choice.value?.kind === sample.kind);
            expect(index).toBeGreaterThanOrEqual(0);
            choice = processor.choices[index];
            expect(processor.selectChoice(index).success).toBe(true);
            expect(JSON.parse(processor.state.data).kind).toBe(sample.kind);
        }
        const original = runtimeBy(sample.schema);
        const options = { rootType: choice.root, args: choice.resolvedArgs, exact: true };
        let convertedSchema;
        if (typeof sample.schema === 'string') {
            try {
                convertedSchema = original.toTolkABI({ rootType: choice.root });
            } catch (error) {
                const reason = expectedFailure[sample.title];
                if (!reason || !(error instanceof TLBSchemaError)) throw error;
                expect(error.message).toMatch(reason);
                return;
            }
        } else {
            convertedSchema = original.toTLB();
        }
        const converted = runtimeBy(convertedSchema);
        const [cell] = readBocRoots(sample.boc);
        const data = converted.decodeCell(cell, options);
        const originalData = original.decodeCell(cell, options);
        expect(data).toEqual(originalData);
        // The parsing example uses a longer label for the same dictionary as the Hashmap preset.
        const canonicalCell =
            sample.title === 'Hashmap parsing example'
                ? readBocRoots(samples.find(({ title }) => title === 'Hashmap')!.boc)[0]
                : cell;
        expect(original.encodeCell(originalData).equals(canonicalCell)).toBe(true);
        expect(converted.encodeCell(data).equals(canonicalCell)).toBe(true);
        expect(expectedFailure[sample.title]).toBeUndefined();
    });
});
