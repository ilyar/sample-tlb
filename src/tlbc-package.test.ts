import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('versions tlbc from an ancestor release and records its PR provenance', () => {
    const directory = mkdtempSync(join(tmpdir(), 'tlbc-version-'));
    const output = join(directory, 'package');
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
    const git = (...args: string[]) =>
        execFileSync('git', args, { cwd: directory, encoding: 'utf8', stdio: 'pipe', env }).trim();
    const commit = () =>
        git('-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '--allow-empty', '-qm', 'Fixture');
    const pack = (pr = '2593') =>
        execFileSync(process.execPath, [join(__dirname, '../script/package-tlbc-wasm.mjs'), directory, output, pr], {
            encoding: 'utf8',
            env: { ...env, GITHUB_OUTPUT: join(directory, 'outputs') },
            stdio: 'pipe',
        });
    try {
        git('init', '-q');
        commit();
        expect(pack).toThrow(/No TON release tag/);
        git('tag', 'v2026.08');
        commit();
        const revision = git('rev-parse', 'HEAD');
        commit();
        git('tag', 'v2026.11');
        git('checkout', '-q', revision);
        const version = `2026.8.0+pr.2593.${revision.slice(0, 7)}`;
        expect(pack().trim()).toBe(version);
        expect(JSON.parse(readFileSync(join(output, 'package.json'), 'utf8')).version).toBe(version);
        expect(JSON.parse(readFileSync(join(output, 'source.json'), 'utf8'))).toMatchObject({
            revision,
            baseRelease: { tag: 'v2026.08', version: '2026.8.0' },
            pullRequest: { number: 2593, url: 'https://github.com/ton-blockchain/ton/pull/2593' },
        });
        expect(readFileSync(join(directory, 'outputs'), 'utf8')).toContain(`tag=tlbc-${version}\n`);
        expect(() => pack('invalid')).toThrow(/Usage:/);
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
});
