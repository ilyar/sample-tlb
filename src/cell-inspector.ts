import { readBocRoots } from './boc';
import { inspectCells, inspectionToFift } from './inspect-cells';

export class CellInspector {
    private readonly panel = document.getElementById('cell-inspector')!;
    private readonly output = document.getElementById('cell-fift')!;
    private raw?: string;

    update(raw: string) {
        if (this.raw === raw) return;
        this.raw = raw;
        try {
            const roots = readBocRoots(raw);
            const listing = roots.length ? inspectionToFift(inspectCells(roots)) : '';
            const content = document.createDocumentFragment();
            let start = 0;
            for (const match of listing.matchAll(/(?<=hash )[a-f0-9]{64}$/gm)) {
                content.append(listing.slice(start, match.index));
                const hash = document.createElement('button');
                hash.type = 'button';
                hash.textContent = match[0];
                hash.title = 'Copy cell hash';
                hash.onclick = async () => {
                    const status = document.getElementById('copy-cells-announcement')!;
                    try {
                        await navigator.clipboard.writeText(match[0]);
                        status.textContent = 'Hash copied to clipboard';
                    } catch {
                        window.getSelection()?.selectAllChildren(hash);
                        status.textContent = 'Copy the selected hash.';
                    }
                };
                content.append(hash);
                start = match.index + match[0].length;
            }
            content.append(listing.slice(start));
            this.output.replaceChildren(content);
        } catch {
            this.output.textContent = '';
        }
        this.panel.hidden = !this.text;
    }

    get text() {
        return this.output.textContent ?? '';
    }

    selectText() {
        this.output.focus();
        window.getSelection()?.selectAllChildren(this.output);
    }
}
