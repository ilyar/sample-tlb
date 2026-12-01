import { runtimeBy, Result, type TolkABI, type TLBRuntime, type TypeExportOptions } from '@ton-community/tlb-runtime';

import '@ton-community/tlb-runtime/type-export.js';
import { renderDataForm } from './editor/data-form';
import catalog from './samples.json';
import { CellProcessor, defaultBoc, defaultSchema, Focus, TLBData } from './cell-processor';
import { CodeEditor } from './editor/code-editor';
import { setupColumnDividers } from './column-dividers';
import { CellInspector } from './cell-inspector';
import { bocPayload, decodeShareState, encodeShareState, payloadText } from './share/share';

interface Sample {
    id?: string;
    title: string;
    schema: string | TolkABI;
    boc: string;
    group?: string;
    kind?: string;
    documentation?: string;
    documentationTitle?: string;
}

const samples: Sample[] = catalog;

function sampleId(sample: Sample): string {
    return (
        sample.id ??
        sample.title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/-$/, '')
    );
}

function tabs(id: string, names: string[], selected: string, select: (name: string) => void) {
    const bar = document.getElementById(id)!;

    bar.replaceChildren(
        ...names.map((name, index) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = name;
            if (name === 'Tolk ABI' || name === 'Tolk' || name === 'FunC (Legacy)') {
                const icon = document.createElement('img');
                icon.src = import.meta.env.BASE_URL + 'icon/' + (name === 'FunC (Legacy)' ? 'func' : 'tolk') + '.svg';
                icon.alt = '';
                icon.width = icon.height = 16;
                icon.className = 'format-icon';
                button.prepend(icon);
            } else if (id === 'export-tabs') {
                const symbol =
                    { 'JSON Schema': 'json', TypeScript: 'typescript', Kotlin: 'kotlin', Python: 'python' }[name] ??
                    'code';
                const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                const use = document.createElementNS(icon.namespaceURI!, 'use');
                use.setAttribute('href', import.meta.env.BASE_URL + 'iconly.svg#ui-' + symbol);
                icon.setAttribute('class', 'format-icon');
                icon.setAttribute('width', '16');
                icon.setAttribute('height', '16');
                icon.setAttribute('aria-hidden', 'true');
                icon.append(use);
                button.prepend(icon);
            }
            const panelId = {
                'TL-B': 'schema-editor',
                'Tolk ABI': 'abi-editor',
                Form: 'data-form',
                JSON: 'data-editor',
            }[name];
            const panel = document.getElementById(id === 'export-tabs' ? 'type-output' : panelId!)!;
            button.id = id + '-' + index;
            button.setAttribute('role', 'tab');
            button.setAttribute('aria-controls', panel.id);
            button.setAttribute('aria-selected', String(selected === name));
            button.tabIndex = selected === name ? 0 : -1;
            if (selected === name || id !== 'export-tabs') panel.setAttribute('aria-labelledby', button.id);
            button.onclick = () => {
                for (const tab of bar.querySelectorAll('button')) {
                    tab.setAttribute('aria-selected', String(tab === button));
                    tab.tabIndex = tab === button ? 0 : -1;
                }
                panel.setAttribute('aria-labelledby', button.id);
                select(name);
            };
            button.onkeydown = (event) => {
                const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
                if (!step) return;
                event.preventDefault();
                const next = bar.querySelectorAll('button')[(index + step + names.length) % names.length];
                next.focus();
                next.click();
            };
            return button;
        }),
    );
}

export class App {
    private readonly samplePicker = document.querySelector<HTMLSelectElement>('#docs-sample')!;
    private readonly sampleSource = document.querySelector<HTMLAnchorElement>('#sample-source')!;
    private readonly processor: CellProcessor;
    private readonly schemaField = new CodeEditor('schema', (value) => {
        this.beginEdit();
        this.handleSchemaChange(value);
        this.inspector.update(this.bocField.value);
    });
    private readonly abiField = new CodeEditor('abi', (value) => {
        this.beginEdit();
        this.handleSchemaChange(value);
        this.inspector.update(this.bocField.value);
    });
    private schemaTab = 'TL-B';
    private schemaSource = '';
    private selectSchemaTab(name: string) {
        this.schemaTab = name;
        document.getElementById('schema-editor')!.hidden = name !== 'TL-B';
        document.getElementById('abi-editor')!.hidden = name !== 'Tolk ABI';
        document.getElementById('abi-error')!.hidden = name !== 'Tolk ABI';
    }
    private syncSchema(source: string, abi: boolean) {
        this.schemaSource = source;
        const compiled = this.processor.compiled;
        const error = document.getElementById('abi-error')!;
        error.textContent = '';
        this.schemaField.value = abi ? (compiled.success ? compiled.value.toTLB() : '') : source;
        this.abiSource = abi;
        this.abiPreview = undefined;
        this.abiField.value = abi ? source : '';
    }
    private abiSource = false;
    private abiPreview?: { runtime: TLBRuntime; rootType?: string };

    private refreshAbi(root?: string) {
        const compiled = this.processor.compiled;
        if (this.abiSource || !compiled.success) return;
        const runtime = compiled.value;
        const rootType = root ?? runtime.lastTypeName;
        if (this.abiPreview?.runtime === runtime && this.abiPreview.rootType === rootType) return;
        this.abiPreview = { runtime, rootType };
        const status = document.getElementById('abi-error')!;
        try {
            const abi = runtime.toTolkABI({ rootType });
            runtimeBy(abi);
            this.abiField.value = JSON.stringify(abi, null, 2);
            status.textContent = '';
        } catch (error) {
            this.abiField.value = '';
            const reason = error instanceof Error ? error.message : 'Unsupported layout.';
            status.textContent =
                reason + ' Automatic conversion to Tolk ABI is unavailable for this schema. Continue in the TL-B tab.';
        }
    }
    private readonly dataField = new CodeEditor('data', (value) => this.editData(value));
    private readonly form = document.getElementById('data-form')!;
    private formState?: { runtime?: TLBRuntime; options: string; text: string };

    private editData(value: string) {
        this.beginEdit();
        this.handleDataChange(value);
        this.inspector.update(this.bocField.value);
    }

    private refreshDataForm() {
        if (this.form.hidden) return;
        const compiled = this.processor.compiled;
        const runtime = compiled.success ? compiled.value : undefined;
        const options = JSON.stringify(this.typeOptions);
        const text = this.dataField.value;
        if (this.formState?.runtime === runtime && this.formState?.options === options && this.formState.text === text)
            return;
        this.formState = { runtime, options, text };
        if (!runtime) {
            this.form.textContent = 'Enter a valid schema to edit the form.';
            return;
        }
        try {
            const schema = runtime.toJSONSchema({ rootType: runtime.lastTypeName, ...this.typeOptions });
            renderDataForm(this.form, schema, text, (value) => {
                this.formState!.text = value;
                this.dataField.value = value;
                this.editData(value);
            });
        } catch {
            this.form.textContent = 'Use the JSON tab to edit this value.';
        }
    }
    private readonly bocField = document.querySelector<HTMLTextAreaElement>('#boc')!;
    private readonly inspector = new CellInspector();
    private focus = Focus.boc;
    private schemaReady = true;
    private fragmentRevision = 0;
    private readonly rootSelect = document.querySelector<HTMLSelectElement>('#root-type')!;
    private readonly argumentsBox = document.querySelector<HTMLElement>('#root-arguments')!;

    private readonly typePanel = document.querySelector<HTMLDetailsElement>('#type-panel')!;
    private readonly typeFormat = document.querySelector<HTMLSelectElement>('#type-format')!;
    private readonly typeOutput = document.querySelector<HTMLElement>('#type-output code')!;
    private readonly typeError = document.querySelector<HTMLElement>('#type-error')!;
    private readonly copyTypes = document.querySelector<HTMLButtonElement>('#copy-types')!;
    private typeOptions: TypeExportOptions = {};
    private typeRevision = 0;
    private cppWorker?: Worker;
    private async refreshTypes() {
        queueMicrotask(() => this.refreshDataForm());
        const revision = ++this.typeRevision;
        this.typeOutput.textContent = '';
        this.typeError.textContent = '';
        this.copyTypes.disabled = true;
        this.resetCopied(this.copyTypes);
        this.cppWorker?.terminate();
        const label = this.typeFormat.selectedOptions[0].text;
        tabs('export-tabs', this.typeFormat.value === 'cpp' ? [] : [label], label, () => {});
        if (!this.typePanel.open) return;
        try {
            if (this.typeFormat.value === 'cpp') {
                const { highlightExport } = await import('./editor/export-highlight');
                if (revision !== this.typeRevision) return;
                const worker = new Worker(import.meta.env.BASE_URL + 'tlbc-worker.js');
                this.cppWorker = worker;
                worker.onmessage = ({ data }) => {
                    worker.terminate();
                    if (revision !== this.typeRevision) return;
                    if (data.error) {
                        this.typeError.textContent = data.error;
                        return;
                    }
                    const files = Object.keys(data.files);
                    const show = (name: string) => {
                        this.typeOutput.innerHTML = highlightExport(data.files[name], 'cpp');
                        this.copyTypes.disabled = false;
                        this.resetCopied(this.copyTypes);
                    };
                    tabs('export-tabs', files, files[0], show);
                    show(files[0]);
                };
                worker.onerror = (event) => {
                    worker.terminate();
                    if (revision === this.typeRevision)
                        this.typeError.textContent = event.message || 'Unable to run tlbc';
                };
                worker.postMessage(this.schemaField.value);
                return;
            }
            const compiled = this.processor.compiled;
            if (!compiled.success) throw compiled.error;
            const [{ exportTypes }, { highlightExport }] = await Promise.all([
                import('./type-export'),
                import('./editor/export-highlight'),
            ]);
            if (revision !== this.typeRevision) return;
            const options = { rootType: compiled.value.lastTypeName, ...this.typeOptions };
            const format = this.typeFormat.value;
            const source = exportTypes(compiled.value, format, options);
            this.typeOutput.innerHTML = highlightExport(source, format);
            this.copyTypes.disabled = false;
        } catch (error) {
            if (revision === this.typeRevision)
                this.typeError.textContent = error instanceof Error ? error.message : String(error);
        }
    }

    constructor() {
        this.processor = new CellProcessor('');
        setupColumnDividers();
        this.setupSamplePicker();
        this.setupEventListeners();
        void this.openFragment();
        window.addEventListener('hashchange', () => void this.openFragment());
    }

    private setupSamplePicker() {
        const groups = new Map<string, HTMLOptGroupElement>();
        for (const [i, sample] of samples.entries()) {
            const option = new Option(sample.title, String(i));
            if (!sample.group) {
                this.samplePicker.add(option);
                continue;
            }
            let group = groups.get(sample.group);
            if (!group) {
                group = document.createElement('optgroup');
                group.label = sample.group;
                groups.set(sample.group, group);
                this.samplePicker.append(group);
            }
            group.append(option);
        }
        this.samplePicker.addEventListener('change', () => {
            const sample = samples[Number(this.samplePicker.value)];
            window.history.pushState(null, '', '#' + sampleId(sample));
            this.openFragment();
        });
    }

    private clearShareFeedback() {
        document.querySelector<HTMLElement>('#share-status')!.textContent = '';
        document.querySelector<HTMLInputElement>('#share-link')!.hidden = true;
    }

    private async openFragment() {
        const revision = ++this.fragmentRevision;
        this.clearShareFeedback();
        const fragment = window.location.hash.slice(1);
        const shared = await decodeShareState(fragment);
        if (revision !== this.fragmentRevision || window.location.hash.slice(1) !== fragment) return;
        const index = samples.findIndex((entry) => sampleId(entry) === (fragment || 'tolk-abi-counter'));
        const sample = samples[index];
        const source = shared?.schema.data ?? sample?.schema ?? defaultSchema;
        const schema = typeof source === 'string' ? source : JSON.stringify(source, null, 2);
        const content = shared ? payloadText(shared.payload) : '';
        const isData = shared?.payload.kind === 'Payload_data';
        const boc = shared ? (isData ? '' : content) : (sample?.boc ?? defaultBoc);
        this.samplePicker.value = sample ? String(index) : '';
        this.sampleSource.hidden = !sample?.documentation;
        if (sample?.documentation) {
            this.sampleSource.href = sample.documentation;
            this.sampleSource.textContent = sample.documentationTitle?.trim() || `Open ${sample.title} in TON Docs`;
        } else {
            this.sampleSource.removeAttribute('href');
            this.sampleSource.textContent = '';
        }

        this.typeOptions = {};
        this.focus = Focus.boc;
        this.processor.updateBoc('');
        for (const field of ['schema', 'boc', 'data']) this.hideFieldError(field);
        const result = this.processor.updateSchema(schema);
        this.schemaReady = result.success;
        this.handleResult(result, 'schema');
        if (result.success) {
            const decoded = this.processor.updateBoc(boc);
            this.handleResult(decoded, 'boc');
            if (!decoded.success) this.dataField.value = '';
        } else {
            this.dataField.value = '';
        }
        const abi = schema.trimStart().startsWith('{');
        this.syncSchema(schema, abi);
        if (shared && abi) {
            document.querySelector<HTMLButtonElement>('#schema-tabs button')!.click();
        }
        this.bocField.value = boc;
        this.inspector.update(boc);
        this.refreshRootInput();
        if (isData) {
            this.handleDataChange(content);
            this.inspector.update(this.bocField.value);
        }
        const choice = this.processor.choices.findIndex((entry) => entry.value && entry.value.kind === sample?.kind);
        if (choice >= 0) {
            this.rootSelect.value = String(choice);
            this.showChoice();
        }
        if (isData) {
            this.dataField.value = content;
            if (
                !this.processor.compiled.success ||
                document.getElementById('data-error')!.textContent ||
                !content.trim()
            )
                document.getElementById('data-tabs-1')!.click();
        }
    }

    private async share(mode: 'boc' | 'data') {
        this.clearShareFeedback();
        const revision = ++this.fragmentRevision;
        const status = document.querySelector<HTMLElement>('#share-status')!;
        const section = document.querySelector(mode === 'boc' ? '.boc-field' : '.data-field')!;
        const url = new URL(window.location.href);
        url.search = '';
        const link = encodeShareState({
            kind: 'Share',
            schema: { kind: 'Schema', data: this.schemaSource },
            payload:
                mode === 'boc'
                    ? bocPayload(this.bocField.value)
                    : { kind: 'Payload_data', value: { kind: 'Data', data: this.dataField.value } },
        }).then((encoded) => {
            url.hash = encoded;
            if (revision === this.fragmentRevision) window.history.replaceState(null, '', url);
            return url.href;
        });

        // Start clipboard.write during the click. Safari checks activation before compression finishes.
        const clipboard = navigator.clipboard;
        const copy = async () => {
            if (clipboard?.write && typeof window.ClipboardItem !== 'undefined') {
                const text = link.then((href) => new Blob([href], { type: 'text/plain' }));
                // The browser can reject the write before consuming the item's promise.
                void text.catch(() => {});
                await clipboard.write([new window.ClipboardItem({ 'text/plain': text })]);
            } else if (clipboard?.writeText) {
                await clipboard.writeText(await link);
            } else {
                return false;
            }
            return true;
        };

        try {
            const [href, copied] = await Promise.all([link, copy().catch(() => false)]);
            if (revision !== this.fragmentRevision) return;
            if (!copied) {
                const field = document.querySelector<HTMLInputElement>('#share-link')!;
                field.value = href;
                field.hidden = false;
                field.select();
            }
            if (copied)
                this.showCopied(
                    section.querySelector(mode === 'boc' ? '#share' : '#share-data')!,
                    'Link copied to clipboard',
                );
            status.classList.remove('field-error');
            status.textContent = copied ? '' : 'Copy this link';
            if (href.length > 4000) status.textContent += ' · This link exceeds 4,000 characters.';
        } catch (error) {
            if (revision === this.fragmentRevision) {
                status.classList.add('field-error');
                status.textContent = error instanceof Error ? error.message : 'Unable to create share link';
            }
        }
    }

    private readonly copyTimers = new Map<HTMLButtonElement, number>();
    private resetCopied(button: HTMLButtonElement) {
        window.clearTimeout(this.copyTimers.get(button));
        this.copyTimers.delete(button);
        button.classList.remove('copied');
        document.getElementById(button.id + '-announcement')!.textContent = '';
    }
    private showCopied(button: HTMLButtonElement, message: string) {
        this.resetCopied(button);
        button.classList.add('copied');
        document.getElementById(button.id + '-announcement')!.textContent = message;
        this.copyTimers.set(
            button,
            window.setTimeout(() => this.resetCopied(button), 2000),
        );
    }
    private bindCopy(id: string, text: () => string, select: () => void) {
        const button = document.querySelector<HTMLButtonElement>('#copy-' + id)!;
        button.onclick = async () => {
            try {
                await navigator.clipboard.writeText(text());
                this.showCopied(button, 'Copied to clipboard');
            } catch {
                select();
                document.getElementById(button.id + '-announcement')!.textContent = 'Copy the selected text.';
            }
        };
    }

    private setupEventListeners() {
        const template = document.querySelector<HTMLTemplateElement>('#copied-label')!;
        for (const button of document.querySelectorAll<HTMLButtonElement>('#share, #share-data, .icon-copy')) {
            button.classList.add('copy-action');
            if (button.classList.contains('icon-copy')) {
                const icon = document.querySelector<HTMLTemplateElement>('#copy-icon')!;
                button.append(icon.content.cloneNode(true));
            }
            button.append(template.content.cloneNode(true));
            const announcement = document.createElement('span');
            announcement.id = button.id + '-announcement';
            announcement.className = 'sr-only';
            announcement.setAttribute('aria-live', 'polite');
            button.after(announcement);
        }
        tabs('data-tabs', ['Form', 'JSON'], 'Form', (name) => {
            this.form.hidden = name !== 'Form';
            document.getElementById('data-editor')!.hidden = name !== 'JSON';
            this.refreshDataForm();
        });
        const schemaEditor = () => (this.schemaTab === 'Tolk ABI' ? this.abiField : this.schemaField);
        this.bindCopy(
            'schema',
            () => schemaEditor().value,
            () => schemaEditor().selectAll(),
        );
        this.bindCopy(
            'boc',
            () => this.bocField.value,
            () => this.bocField.select(),
        );
        this.bindCopy(
            'data',
            () => this.dataField.value,
            () => {
                document.getElementById('data-tabs-1')!.click();
                this.dataField.selectAll();
            },
        );
        this.bindCopy(
            'cells',
            () => this.inspector.text,
            () => this.inspector.selectText(),
        );
        tabs('schema-tabs', ['Tolk ABI', 'TL-B'], this.schemaTab, (name) => this.selectSchemaTab(name));
        this.typePanel.addEventListener('toggle', () => void this.refreshTypes());
        this.typeFormat.addEventListener('change', () => void this.refreshTypes());
        this.copyTypes.addEventListener('click', async () => {
            const revision = this.typeRevision;
            try {
                await navigator.clipboard.writeText(this.typeOutput.textContent ?? '');
                if (revision === this.typeRevision) this.showCopied(this.copyTypes, 'Code copied to clipboard');
            } catch {
                if (revision !== this.typeRevision) return;
                window.getSelection()?.selectAllChildren(this.typeOutput);
                this.typeError.textContent = 'Copy the selected text.';
            }
        });
        document.querySelector('#share')!.addEventListener('click', () => this.share('boc'));
        document.querySelector('#share-data')!.addEventListener('click', () => this.share('data'));
        this.rootSelect.addEventListener('change', () => {
            this.beginEdit();
            this.showChoice();
        });
        this.bocField.addEventListener('input', () => {
            this.beginEdit();
            this.handleBocChange(this.bocField.value);
            this.inspector.update(this.bocField.value);
        });
    }

    private beginEdit() {
        this.fragmentRevision++;
        this.clearShareFeedback();
        if (!window.location.hash) return;
        window.history.pushState(null, '', window.location.pathname + window.location.search);
        this.samplePicker.value = '';
        this.sampleSource.hidden = true;
        this.sampleSource.removeAttribute('href');
    }

    private refreshRootInput() {
        const choices = this.processor.choices;
        const current = choices[this.processor.defaultChoice];
        if (choices.length) this.typeOptions = current ? { rootType: current.root, args: current.resolvedArgs } : {};
        void this.refreshTypes();
        this.refreshAbi(current?.root);
        const group = this.rootSelect.parentElement!;
        group.hidden = choices.length < 2;
        this.argumentsBox.hidden = true;
        this.argumentsBox.replaceChildren();
        this.rootSelect.replaceChildren();
        if (!current) this.rootSelect.add(new Option('Automatic', ''));
        for (const [i, choice] of choices.entries()) this.rootSelect.add(new Option(choice.label, String(i)));
        if (current) {
            this.rootSelect.value = String(this.processor.defaultChoice);
            if (!current.value) this.showChoice();
        }
    }

    private showChoice() {
        const index = this.rootSelect.value === '' ? -1 : Number(this.rootSelect.value);
        const choice = this.processor.choices[index];
        this.argumentsBox.replaceChildren();
        this.argumentsBox.hidden = true;
        this.dataField.value = '';
        this.hideFieldError('boc');
        this.typeOptions = choice ? { rootType: choice.root, args: choice.resolvedArgs } : {};
        void this.refreshTypes();
        this.refreshAbi(choice?.root);
        if (!choice) return;
        if (choice.value) {
            this.handleResult(this.processor.selectChoice(index), 'boc');
            return;
        }
        const inputs = new Map<number, HTMLInputElement>();
        for (const [position, arg] of choice.args.entries()) {
            if (typeof arg === 'number') continue;
            const label = document.createElement('label');
            label.textContent = choice.root + ' argument ' + arg + ' ';
            const input = document.createElement('input');
            input.type = 'number';
            input.min = '0';
            input.step = '1';
            inputs.set(position, input);
            label.append(input);
            this.argumentsBox.append(label);
            input.addEventListener('input', () => {
                this.dataField.value = '';
                this.hideFieldError('boc');
                this.typeOptions = { rootType: choice.root };
                void this.refreshTypes();
                if ([...inputs.values()].some((field) => !field.value || !field.validity.valid)) return;
                const args = choice.args.map((item, i) =>
                    typeof item === 'number' ? item : inputs.get(i)!.valueAsNumber,
                );
                this.typeOptions = { rootType: choice.root, args };
                void this.refreshTypes();
                this.handleResult(this.processor.selectChoice(index, args), 'boc');
            });
        }
        this.argumentsBox.hidden = false;
    }

    private handleSchemaChange(newSchema: string) {
        this.samplePicker.value = '';
        this.sampleSource.hidden = true;
        this.sampleSource.removeAttribute('href');
        this.typeOptions = {};
        const result = this.processor.updateSchema(newSchema, this.focus);
        const abi = this.processor.compiled.success
            ? newSchema.trimStart().startsWith('{')
            : this.schemaTab === 'Tolk ABI';
        this.syncSchema(newSchema, abi);
        this.schemaReady = this.processor.compiled.success;
        this.refreshRootInput();
        for (const field of ['schema', 'boc', 'data']) this.hideFieldError(field);
        if (!result.success) {
            if (this.focus === Focus.boc) this.dataField.value = '';
            if (this.focus === Focus.data) this.bocField.value = '';
        }
        const input = this.focus === Focus.data ? 'data' : 'boc';
        this.handleResult(result, this.schemaReady ? input : 'schema');
    }

    private handleBocChange(newBoc: string) {
        this.focus = Focus.boc;
        const result = this.processor.updateBoc(newBoc);
        if (!this.schemaReady) {
            this.dataField.value = '';
            return;
        }
        if (!result.success) this.dataField.value = '';
        this.hideFieldError('data');
        this.handleResult(result, 'boc');
        this.refreshRootInput();
    }

    private handleDataChange(newData: string) {
        this.focus = Focus.data;
        const result = this.processor.updateData(newData);
        if (!this.schemaReady) {
            this.bocField.value = '';
            return;
        }
        this.refreshRootInput();
        this.hideFieldError('boc');
        if (!result.success) this.bocField.value = '';
        // Keep the edited JSON verbatim, including trailing whitespace and the current selection.
        if (result.success) {
            this.hideFieldError('data');
            this.bocField.value = result.value.boc;
        } else {
            this.showFieldError(result.error.message, 'data');
        }
    }

    private handleResult(result: Result<TLBData>, field: string) {
        if (result.success) {
            this.hideFieldError(field);
            this.bocField.value = result.value.boc;
            this.dataField.value = result.value.data;
        } else {
            this.showFieldError(result.error.message, field);
        }
    }

    private showFieldError(message: string, field: string) {
        const errorSpan = document.getElementById(field + '-error')!;
        const editor = document.getElementById(field)!;
        const overflow = /^Encode bitLength is too small for a value (-?\d+)\. Got (\d+)$/.exec(message);
        if (overflow && Number(overflow[2]) <= 1023) {
            const [, value, bits] = overflow;
            const max = (1n << BigInt(bits)) - 1n;
            errorSpan.textContent = `Value ${value} is outside the range for uint${bits}. Use 0 to ${max}.`;
        } else {
            errorSpan.textContent = message;
        }
        editor.setAttribute('aria-invalid', 'true');
    }

    private hideFieldError(field: string) {
        document.getElementById(field + '-error')!.textContent = '';
        document.getElementById(field)!.removeAttribute('aria-invalid');
    }
}

new App();
