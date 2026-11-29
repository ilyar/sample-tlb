import type { JSONSchemaObject as Schema } from '@ton-community/tlb-runtime';

// Preserve unfinished JSON inside a structured field when switching tabs or copying Data.
class JsonDraft {
    readonly text: string;
    constructor(text: string) {
        this.text = text;
    }
}

type Value = JsonDraft | null | boolean | number | string | Value[] | { [key: string]: Value };
type Edit = (value: Value | undefined, rebuild?: boolean) => void;

function record(value: Value | undefined) {
    return value && typeof value === 'object' && !Array.isArray(value) && !(value instanceof JsonDraft)
        ? value
        : undefined;
}

function serialize(value: Value): string {
    if (value instanceof JsonDraft) return value.text;
    if (Array.isArray(value)) return '[' + value.map(serialize).join(', ') + ']';
    if (value && typeof value === 'object') {
        return (
            '{' +
            Object.entries(value)
                .map(([key, item]) => JSON.stringify(key) + ': ' + serialize(item))
                .join(', ') +
            '}'
        );
    }
    return JSON.stringify(value);
}

export function renderDataForm(host: HTMLElement, schema: Schema, text: string, update: (text: string) => void) {
    let data: Value | undefined = text.trim() ? JSON.parse(text) : undefined;
    const resolve = (node: Schema): Schema => {
        const ref = node.$ref ?? node.allOf?.[0]?.$ref;
        return ref ? (schema.definitions?.[ref.slice('#/definitions/'.length)] ?? {}) : node;
    };

    function field(source: Schema, value: Value | undefined, name: string, edit: Edit, depth: number): HTMLElement {
        const node = resolve(source);
        const group = document.createElement('fieldset');
        const legend = document.createElement('legend');
        legend.textContent = name;
        group.append(legend);
        const row = document.createElement('label');
        row.textContent = name;
        const obj = record(value);
        if (node.oneOf && depth < 24 && !obj?.$external) {
            const variants = node.oneOf.map(resolve);
            const select = document.createElement('select');
            select.setAttribute('aria-label', name + ' type');
            for (const [index, variant] of variants.entries()) {
                select.add(new Option(String(variant.properties?.kind?.const ?? variant.type ?? index), String(index)));
            }
            const selected = variants.findIndex((v) =>
                v.properties?.kind
                    ? v.properties.kind.const === obj?.kind
                    : v.type === 'null'
                      ? value === null
                      : v.type === 'integer'
                        ? typeof value === 'number'
                        : value !== null && v.type === typeof value,
            );
            select.value = String(Math.max(0, selected));
            const variant = variants[Number(select.value)];
            select.onchange = () => edit(initial(variants[Number(select.value)]), true);
            group.append(select);
            if (variant.type !== 'null') group.append(field(variant, value, name, edit, depth + 1));
            return group;
        }
        if (node.properties && depth < 24 && value === undefined && depth > 0) {
            const add = document.createElement('button');
            add.type = 'button';
            add.textContent = 'Add ' + name;
            add.onclick = () => edit(initial(node), true);
            return add;
        }
        if (node.properties && depth < 24) {
            let current = { ...obj };
            const kind = node.properties.kind?.const;
            if (kind !== undefined) current.kind = kind;
            legend.textContent = depth === 0 && typeof kind === 'string' ? kind : name;
            for (const [key, child] of Object.entries(node.properties)) {
                if (child.const !== undefined) {
                    current[key] = child.const;
                    continue;
                }
                const set: Edit = (next, rebuild) => {
                    if (next === undefined) delete current[key];
                    else current = { ...current, [key]: next };
                    edit(current, rebuild);
                };
                if (!node.required?.includes(key)) {
                    const label = document.createElement('label');
                    const toggle = document.createElement('input');
                    toggle.type = 'checkbox';
                    toggle.checked = Object.hasOwn(current, key);
                    toggle.onchange = () => set(toggle.checked ? initial(resolve(child)) : undefined, true);
                    label.append(toggle, key);
                    group.append(label);
                    if (!toggle.checked) continue;
                }
                group.append(field(child, current[key], key, set, depth + 1));
            }
            if (Object.keys(current).some((key) => !obj || !Object.hasOwn(obj, key)) && group.children.length === 1) {
                const apply = document.createElement('button');
                apply.type = 'button';
                apply.textContent = 'Use ' + (kind ?? name);
                apply.onclick = () => edit(current, true);
                group.append(apply);
            }
            return group;
        }

        const wrapper = obj && ['$bits', '$cell'].find((key) => typeof obj[key] === 'string');
        const scalar = wrapper ? obj![wrapper] : value;
        if (node.type === 'boolean' && !wrapper) {
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.checked = value === true;
            input.onchange = () => edit(input.checked);
            row.prepend(input);
        } else if (node.type === 'integer' || node.type === 'string' || wrapper) {
            const input =
                node.type === 'string' && source.description?.includes('SnakeString')
                    ? document.createElement('textarea')
                    : document.createElement('input');
            if (input instanceof HTMLInputElement && node.type === 'integer') {
                input.type = 'number';
                if (node.minimum !== undefined) input.min = String(node.minimum);
                if (node.maximum !== undefined) input.max = String(node.maximum);
            }
            if (input instanceof HTMLInputElement && node.pattern) input.pattern = node.pattern;
            input.value = scalar == null ? '' : String(scalar);
            input.oninput = () => {
                if (wrapper) edit({ [wrapper]: input.value });
                else if (node['x-tlb-type'] === 'Cell') edit({ $cell: input.value });
                else if (node.type === 'string' && node['x-tlb-type']?.startsWith('bits')) edit({ $bits: input.value });
                else if (node.type === 'integer') edit(input.value === '' ? undefined : Number(input.value));
                else edit(input.value);
            };
            row.append(input);
        } else {
            const input = document.createElement('textarea');
            input.value =
                value instanceof JsonDraft ? value.text : value === undefined ? '' : JSON.stringify(value, null, 2);
            input.placeholder = 'JSON';
            input.oninput = () => {
                try {
                    const next = JSON.parse(input.value);
                    input.setCustomValidity('');
                    edit(next);
                } catch {
                    input.setCustomValidity('Enter valid JSON');
                    edit(new JsonDraft(input.value));
                }
            };
            row.append(input);
        }
        return row;
    }

    function initial(node: Schema): Value {
        if (node.properties?.kind?.const !== undefined) return { kind: node.properties.kind.const };
        if (node.type === 'object') return {};
        if (node.type === 'array') return [];
        if (node.type === 'boolean') return false;
        if (node.type === 'integer') return 0;
        return node.type === 'null' ? null : '';
    }

    function draw() {
        host.replaceChildren(
            field(
                schema,
                data,
                'Data',
                (next, rebuild) => {
                    data = next;
                    const raw = next === undefined ? '' : serialize(next);
                    let text = raw;
                    try {
                        text = JSON.stringify(JSON.parse(raw), null, 2);
                    } catch {
                        // A JSON field may still contain an unfinished value.
                    }
                    update(text);
                    if (rebuild) draw();
                },
                0,
            ),
        );
    }
    draw();
}
