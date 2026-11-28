import { runtimeBy } from '@ton-community/tlb-runtime';
import Ajv2020 from 'ajv/dist/2020';

import { readBocRoots } from './boc';
import catalogSchema from './samples.schema.json';
import samples from './samples.json';
import { CellProcessor } from './cell-processor';

describe('documentation samples', () => {
    it('matches the published sample catalog schema', () => {
        const validate = new Ajv2020().compile(catalogSchema);
        expect(validate(samples) ? [] : validate.errors).toEqual([]);
        expect(validate([{ title: 'Incomplete', boc: '00', schema: {} }])).toBe(false);
    });

    it.each([
        'Comments',
        'Field definitions',
        'Constructors',
        'TL-B Share',
        'Referenced SnakeString',
        'Either',
        'Both',
        'BinTree',
        'VarUInteger n',
        'Tolk ABI counter',
    ])('%s preserves its complete cell through schema conversion', (title) => {
        const sample = samples.find((entry) => entry.title === title)!;
        const original = runtimeBy(sample.schema);
        const converted = runtimeBy(
            typeof sample.schema === 'string'
                ? original.toTolkABI({ rootType: original.lastTypeName })
                : original.toTLB(),
        );
        const [cell] = readBocRoots(sample.boc);
        const data = converted.decodeCell(cell, { rootType: converted.lastTypeName, exact: true });
        expect(data).toEqual(original.decodeCell(cell, { rootType: original.lastTypeName, exact: true }));
        expect(converted.encodeCell(data).equals(cell)).toBe(true);
    });

    it.each(samples)('$title loads its prepared cell', (sample) => {
        const processor = CellProcessor.from(
            typeof sample.schema === 'string' ? sample.schema : JSON.stringify(sample.schema),
        );
        expect(processor.updateBoc(sample.boc).success).toBe(true);
        if (sample.kind) {
            const index = processor.choices.findIndex((choice) => choice.value?.kind === sample.kind);
            expect(index).toBeGreaterThanOrEqual(0);
            expect(processor.selectChoice(index).success).toBe(true);
            expect(JSON.parse(processor.state.data).kind).toBe(sample.kind);
        }
    });
});
