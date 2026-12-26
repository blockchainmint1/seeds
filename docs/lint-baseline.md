# Lint baseline

Audit SEEDS-013 asks for the lint baseline to be written down, with formatting tracked apart from
everything else. This is that record. `scripts/lint-baseline.sh` reproduces every number here.

## The two kinds of diagnostic

| Kind | Rule | Treated as |
|---|---|---|
| Formatting | `prettier/prettier` | A baseline that is recorded, not enforced per change. See below. |
| Everything else | all other rules | Enforced per change: a change may not add one. |

## Where it stands

Measured with `scripts/lint-baseline.sh` (ESLint over the whole repository).

| | `main` at `9a4078b` | `claude/launch-dec25`, eighth audit round |
|---|---:|---:|
| Files linted | 1,280 | 1,320 |
| Formatting diagnostics | 39,323 in 1,120 files | 40,933 in 1,160 files |
| Other errors | 169 | 169 |
| Other warnings | 52 | 52 |

The other diagnostics, by rule, are the same on both sides:

| Count | Rule |
|---:|---|
| 118 | `no-var` |
| 48 | `react-refresh/only-export-components` |
| 30 | `@typescript-eslint/no-explicit-any` |
| 6 | `no-control-regex` |
| 6 | `prefer-const` |
| 4 | `@typescript-eslint/no-require-imports` |
| 4 | `react-hooks/exhaustive-deps` |
| 2 | `no-empty` |
| 1 | `@typescript-eslint/ban-ts-comment` |
| 1 | `no-loss-of-precision` |
| 1 | `no-useless-escape` |

## Formatting

The codebase was never formatted with Prettier: 88% of files have formatting diagnostics, mostly
line length. New files follow the style of the files around them, so the formatting count grows
with the code. It is not a signal about any one change.

Closing it means one of two repository-wide decisions, neither taken on a launch branch:

1. Run Prettier over everything in one commit that changes nothing else, then enforce it.
2. Turn the `prettier/prettier` rule off and stop counting it.

Until then the formatting count is recorded here per release and is not a merge condition.

## The check for every change

```bash
scripts/lint-baseline.sh compare origin/main
```

It lints the TypeScript files the change touches, on the base and on the change, with formatting
off, and compares them by file, rule and message. It exits 1 if the change adds a diagnostic.
Run it after the last edit. An earlier round missed one new `no-useless-escape` because the
comparison ran before a final edit.

Result for the eighth audit round: 185 of the changed files exist on `main` and 225 here; 16 errors
and 20 warnings on both sides; no new file, rule and message combination.

## The existing 221 diagnostics

They predate the launch branch and are tracked here, not fixed on it. `no-var` (118) is the
`declare global { var … }` pattern used for per-process caches. The rest are small and spread
out. They can be cleared rule by rule in separate changes, each checked with the comparison above.
