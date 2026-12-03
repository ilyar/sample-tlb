# TLB Runtime: contributing changes

Report bugs in [Issues](https://github.com/ilyar/tlb/issues), include the schema, BoC, steps to reproduce and expected result, a Share link can carry the example

## Prepare a branch

[Fork the repository](https://github.com/ilyar/tlb/fork), then replace `YOUR_USER` with your GitHub username:

```bash
git clone https://github.com/YOUR_USER/tlb.git
cd tlb
git remote add upstream https://github.com/ilyar/tlb.git
git fetch upstream
git switch -c fix/sample-picker upstream/main
```

Follow [DEVELOP.md](DEVELOP.md) for setup and checks

## Submit a change

Keep the change focused, add a regression test for a bug fix and update affected documentation

Record notable changes under `Unreleased` in [CHANGELOG.md](CHANGELOG.md), use `Added`, `Changed`, `Deprecated`, `Removed`, `Fixed` or `Security` as appropriate

Use a commit message such as `fix: keep the sample picker readable on narrow screens`

```bash
git push -u origin HEAD
```

Open a [pull request](https://github.com/ilyar/tlb/pulls) against `main`, describe the resulting behavior and the checks you ran

## Update a branch

Start with a clean working tree:

```bash
git fetch upstream
git rebase upstream/main
```

After resolving any conflicts, run `git rebase --continue` and repeat the relevant checks

If the branch was already pushed, update your fork with `git push --force-with-lease`
