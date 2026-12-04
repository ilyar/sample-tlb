import { bocPayload, decodeShareState } from './share/tlb/share';
import type { Share } from './share/tlb/share.d';

// Compatibility belongs to the application, not the fixed Share schema example.
export async function decodeLinkState(hash: string): Promise<Share | undefined> {
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    if (params.has('share')) return decodeShareState(hash);
    if (params.has('schema') && params.has('boc'))
        return {
            kind: 'Share',
            schema: { kind: 'Schema', data: params.get('schema')! },
            payload: bocPayload(params.get('boc')!),
        };
    if (params.has('tlb')) {
        try {
            return await (await import('./legacy-share')).decodeLegacy(params.get('tlb')!);
        } catch (error) {
            // eslint-disable-next-line no-console -- Keep invalid external links visible in the browser console.
            console.warn('Unable to load legacy TLB link:', error);
        }
    }
    return undefined;
}
