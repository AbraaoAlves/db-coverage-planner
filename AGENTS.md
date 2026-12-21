<!-- fallow:agent-install v1 authored sha256=17523e1e24060d70241f5122a58f3aadd2dec2144312efac3c7b34639afa34e4 -->
# AGENTS.md

This file gives coding agents project-specific context. Keep it short and update it when workflows change.

## Project Overview

- Primary app or package: `db-coverage-planner`, a React and deck.gl single-page app deployed to GitHub Pages.
- Main entry points: `src/web/main.tsx` (the app), `src/web/coverage.worker.ts` (the coverage worker), `server/coverage-api.ts` (the PostGIS parity API).
- Important directories: `src/geo/` (pure coverage and placement logic), `src/web/` (React UI), `features/` (Gherkin scenarios and steps), `scripts/` (data build), `server/` (parity spike).

## Architecture Notes

- Module boundaries: `src/geo/` and `features/` import nothing from the other zones; `.fallowrc.json` enforces this.
- Generated or vendored code: `public/data/` (built by `bun run data`), `.features-gen/` (built by `bddgen`), `dist/`.
- Sensitive areas: the `tracts.bin` format (see the README); the CI job names `check`, `bdd` and `parity`, which branch protection requires.

## Commands

- Install: bun install
- Build: bun run build
- Test: bun run test (Vitest), bun run bdd (scenarios), bun run test:parity (needs Docker)
- Typecheck or lint: bun run check (lint, typecheck, tests and the fallow gate)

## Fallow

- Before you edit a shared module, check architecture rules with `fallow guard <files>`. Trace callers with `fallow trace <file>:<symbol>` or import paths with `fallow trace --path <from> <to>`. Check exact TypeScript consumers with `fallow dead-code --type-aware --symbol-impact <file>:<export>`.
- Use `fallow audit --format json --quiet` as the end-of-change check before each commit, not mid-task to polish functions.
- When `fallow audit` or `fallow health` flags a function above the complexity threshold, simplify its control flow. Do not extract single-use helpers only to clear the threshold. When a change clears a finding against a base, `fallow audit` reports `cleared_complexity.functions[].expanded_cognitive` with single-use helpers inlined.
- Use `fallow dead-code --format json --quiet`, `fallow dupes --format json --quiet`, and `fallow health --format json --quiet` for targeted checks.
- Use `fallow list --entry-points --format json --quiet` and `fallow list --boundaries --format json --quiet` to inspect project shape.

<!-- generated:task-matrix:start -->
| When the agent is about to... | Run |
|---|---|
| delete an "unused" export or file | `fallow dead-code --trace <file>:<export>` |
| prove a TypeScript symbol's exact consumers before refactoring | `fallow dead-code --type-aware --symbol-impact <file>:<export-or-class.method>` |
| find how one module reaches another | `fallow trace --path <from> <to>` (Reports `reachable: false` instead of failing when no import path exists; type-only hops are reported, not skipped.) |
| delete an "unused" dependency | `fallow dead-code --trace-dependency <name>` |
| migrate a dependency | `fallow trace --dependency <name> --sites` (Counts each imported name, follows one hop through project wrappers, and counts each use that it cannot resolve.) |
| commit or open a PR | `fallow audit --base <ref>` |
| read a diff before approving it | `fallow review --base <ref> --brief` (orientation, never gates: deterministic and always exit 0, unlike the audit row) |
| prioritize refactoring | `fallow health --hotspots --targets` |
| ask who owns code | `fallow health --ownership` |
| check untested-but-reachable code | `fallow health --coverage-gaps` |
| improve or check the tests of a change | `fallow mutation --plan --base <ref>` (The plan runs no code. Without `--plan`, the command runs the project tests against each mutant, so ask the user first.) |
| consolidate duplication | `fallow dupes --trace dup:<fingerprint>` |
| find feature flags | `fallow flags` |
| check which architecture rules apply to a file before changing it | `fallow guard <files>` |
| check import cycles, boundaries and policy rules after changing code | `fallow architecture` |
| surface security candidates | `fallow security` |
| understand a finding | `fallow explain <issue-type>` |
| scope a monorepo | `--workspace <glob> / --changed-workspaces <ref>` (global flags, prefix any command) |
<!-- generated:task-matrix:end -->

## Agent Rules

- Do not edit: generated files in `public/data/` and `.features-gen/` by hand.
- Always ask before: running `fallow mutation` without `--plan`, or renaming a CI job.
- Preferred style: Bun, never npm. A failing scenario first, then red-green-refactor. No mocks of internal modules. Commits of at most three files.

---

<!-- fallow:setup-hooks:start -->
## Fallow checks

Use fallow for code-quality, cleanup, and setup tasks in this repository. Fallow checks the changed code before each `git commit` and `git push`. In Claude Code and Codex, a PreToolUse hook from `fallow agent install` runs this check and blocks the command when the verdict is `fail`. Other agents run the check themselves: `fallow audit --format json --quiet --explain --gate-marker agent`. If the verdict is `fail`, fix the reported findings before you try again. A JSON runtime error such as `{ "error": true, ... }` does not block.

Audit defaults to `gate=new-only`: only findings introduced by the current changeset affect the verdict. Inherited findings on touched files are reported under `attribution` and annotated with `introduced: false`, but do not block the commit. Set `[audit] gate = "all"` in `fallow.toml` to gate every finding in changed files.

Before you edit a shared module, check architecture rules with `fallow guard <files>`. Trace callers with `fallow trace <file>:<symbol>` or import paths with `fallow trace --path <from> <to>`. Check exact TypeScript consumers with `fallow dead-code --type-aware --symbol-impact <file>:<export>`. Keep `fallow audit` as the end-of-change check, not mid-task.

When `fallow audit` or `fallow health` flags a function above the complexity threshold, simplify its control flow. Do not extract single-use helpers only to clear the threshold. When a change clears a finding against a base, `fallow audit` reports `cleared_complexity.functions[].expanded_cognitive` with single-use helpers inlined. For non-skill agents, use the task map below before destructive edits, before commits, and before pull request handoff.

## Fallow task map

| When the agent is about to... | Run |
|---|---|
| delete an "unused" export or file | `fallow dead-code --trace <file>:<export>` |
| prove a TypeScript symbol's exact consumers before refactoring | `fallow dead-code --type-aware --symbol-impact <file>:<export-or-class.method>` |
| find how one module reaches another | `fallow trace --path <from> <to>` (Reports `reachable: false` instead of failing when no import path exists; type-only hops are reported, not skipped.) |
| delete an "unused" dependency | `fallow dead-code --trace-dependency <name>` |
| migrate a dependency | `fallow trace --dependency <name> --sites` (Counts each imported name, follows one hop through project wrappers, and counts each use that it cannot resolve.) |
| commit or open a PR | `fallow audit --base <ref>` |
| read a diff before approving it | `fallow review --base <ref> --brief` (orientation, never gates: deterministic and always exit 0, unlike the audit row) |
| prioritize refactoring | `fallow health --hotspots --targets` |
| ask who owns code | `fallow health --ownership` |
| check untested-but-reachable code | `fallow health --coverage-gaps` |
| improve or check the tests of a change | `fallow mutation --plan --base <ref>` (The plan runs no code. Without `--plan`, the command runs the project tests against each mutant, so ask the user first.) |
| consolidate duplication | `fallow dupes --trace dup:<fingerprint>` |
| find feature flags | `fallow flags` |
| check which architecture rules apply to a file before changing it | `fallow guard <files>` |
| check import cycles, boundaries and policy rules after changing code | `fallow architecture` |
| surface security candidates | `fallow security` |
| understand a finding | `fallow explain <issue-type>` |
| scope a monorepo | `--workspace <glob> / --changed-workspaces <ref>` (global flags, prefix any command) |
<!-- fallow:setup-hooks:end -->
