# Architecture — shop-helper-claude

What owns what. Structural facts (importer counts, dependencies, oversized
files) are generated in [docs/codebase-map.md](docs/codebase-map.md); this doc
owns the meaning. Rules live in [AGENTS.md](AGENTS.md).

## Subsystem map

Every module under the source root (src/ (the first code creates it)) has a row here, naming it as
`src/<module>/`; the structure check fails until it does. Say what a
module does NOT own when a neighbour is easy to confuse with it.

| Capability | Owner (canonical code) | Notes |
|---|---|---|
