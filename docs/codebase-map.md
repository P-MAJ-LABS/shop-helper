# Codebase map (generated — do not edit)

Regenerate with the map script; the build fails when this file is stale. Source root: `src/`.
This file owns the facts that drift. ARCHITECTURE.md owns the meaning.

**Definitions** — *Importers*: distinct non-test files outside the module that import it (static or dynamic). *Size*: S <250 · M <1k · L <3k · XL ≥3k non-test code lines (comments and blank lines are free). *Oversized*: non-test files over 400 code lines, and functions (`file#function`) over 100 of their own.

**Totals:** 7 modules · 1 with no importer · 55 non-test source files · 0 loose files at the source root · 0 oversized · 4 nearing the size cap · 0 names exported from more than one file.

## Modules

| Module | Importers | Files | Size | Oversized |
|---|--:|--:|:--:|--:|
| `src/shared/` | 16 | 10 | M |  |
| `src/data/` | 12 | 4 | S |  |
| `src/firebase/` | 6 | 5 | S |  |
| `src/config/` | 4 | 1 | S |  |
| `src/ai/` | 1 | 5 | M |  |
| `src/widget/` | 1 | 6 | M |  |
| `src/dashboard/` | 0 | 24 | L |  |

## Module dependencies

Which modules each module imports from. A new entry here is a new coupling — review it.

| Module | Depends on |
|---|---|
| `src/shared/` | — |
| `src/data/` | `src/shared/` |
| `src/firebase/` | — |
| `src/config/` | `src/firebase/` |
| `src/ai/` | `src/config/`, `src/data/`, `src/firebase/`, `src/shared/` |
| `src/widget/` | `src/ai/`, `src/config/`, `src/data/`, `src/firebase/`, `src/shared/` |
| `src/dashboard/` | `src/config/`, `src/data/`, `src/firebase/`, `src/shared/`, `src/widget/` |

## Module cycles

Modules that reach each other through imports. They can't be changed or tested apart; break a new cycle rather than extend it.

None.

## No live importer

- `src/dashboard/` — dead, or reached at runtime (then pass `--entry src/dashboard`)

## Oversized

Over a size cap: the size check fails unless its ratchet lists them at their recorded size.

None.

## Nearing the size cap

In the warning band (a file over 320 code lines, a function over 60), largest first. Before adding to one, find the job that grew and move it to a module named after that job; comments are free, so never cut them to fit.

- `src/widget/styles.ts#widgetStyles` — 90+ own code lines (cap 100)
- `src/dashboard/pages/BudgetPage.tsx#BudgetPage` — 80+ own code lines (cap 100)
- `src/dashboard/store/StoreEditor.tsx#StoreEditor` — 80+ own code lines (cap 100)
- `src/dashboard/shell/Shell.tsx#Shell` — 60+ own code lines (cap 100)

## Declared in more than one root

The same name declared in two source roots is usually one job implemented twice. A *shadow* re-declares a name the canonical root exports (it should be an import); a *duplicate* is exported from two other roots (one of them should own it). check-canonical fails on a new one.

None.

## Exported from more than one file

The same name exported from two files of one root: one owner and imports, or two jobs that need names saying how they differ. check-canonical fails on a new one and on a new copy of a listed one.

None.

## Comments that say one place copies another

"Mirrors X", "same as", "keep in sync": a coupling written down instead of tested. Each is a candidate for a shared module or a test.

None.
