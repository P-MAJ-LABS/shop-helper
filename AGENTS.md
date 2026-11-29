# AGENTS.md — rules for anyone changing this project

Read first: [ARCHITECTURE.md](ARCHITECTURE.md) (what owns what) and
[docs/codebase-map.md](docs/codebase-map.md) (generated: modules, importers,
dependencies, oversized files; written by the structure check). When a number
in prose disagrees with the map, the map wins.

## Commands

| Task | Command |
|---|---|
| Run everything locally (emulators, seed, dev server) | `npm run dev:all` |
| Types, lint and the structure check | `npm run check` |
| Tests (starts the emulators itself) | `npm test` |
| Build the dashboard, the demo page and the widget | `npm run build` |
| Structure check (runs before "done" is accepted) | `node scripts/check-structure.mjs` |
| Regenerate the codebase map alone | `node scripts/codebase-map.mjs` |
| Who depends on a module, hop by hop, and the tests to run | `node scripts/codebase-map.mjs --deps src/<module> --depth 2` |

## Layout

| Path | Holds | Rules |
|---|---|---|
| `src/` | the code, one capability per folder | a new folder is a module: give it a row in ARCHITECTURE.md before the check runs |
| `scripts/` | the structure checks | copied in when the project was created; change the project, not the checks |
| `docs/codebase-map.md` | generated facts | never hand-edit; the structure check regenerates it |
| `docs/adr/` | decisions and why | add one when you pick between real alternatives |
| `docs/history/` | finished plans and logs | read-only record; never cite as current |

## Code rules (the structure check enforces them)

- **Size caps, in code lines: 400 per file, 100 per function.** A line counts when it holds code; comment and blank lines are free. A function's count is its own: a function nested in it counts for itself. The check warns from 320 (file) and 60 (function) and lists those in `docs/codebase-map.md` under "Nearing the size cap".
  - Why: you and the next agent find your way by reading a whole file or function. Past the cap it is almost always doing a second job.
  - Near or over the cap: find the job that grew and move it into a module (or function) named after that job. Never delete comments to fit (they don't count), and never name the split, the file or the commit after the limit ("part 2", "under the 400-line cap").
  - `.code-size-ratchet` (absent in a new project) lists anything that was over a cap, at its recorded size; it may only shrink.
- **Every module has an owner on record.** A folder under the source root needs a row in ARCHITECTURE.md naming it as `src/<module>/` and saying what it owns and what it does not, or its own AGENTS.md.
- **Every path a doc names exists.** Move a file, fix the docs that name it.
- **One responsibility per file and per module.** A new capability gets its own module, not a corner of an existing one.
- **Extend the existing owner.** Before writing a new module, find the one that owns the concern in ARCHITECTURE.md.
- **Read before you edit.**

## When in doubt

Ask. Don't guess at product, money, security, or taste calls.
