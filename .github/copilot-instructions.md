<!-- GENERATED FILE - DO NOT EDIT DIRECTLY -->
<!-- Source: agents.md -->
<!-- Regenerate with: bun run governance:sync -->

<!-- GENERATED FILE - DO NOT EDIT DIRECTLY -->
<!-- Source: agents.md -->
<!-- Regenerate with: bun run governance:sync -->

<!-- GENERATED FILE - DO NOT EDIT DIRECTLY -->
<!-- Source: agents.md -->
<!-- Regenerate with: bun run governance:sync -->

<!-- CANONICAL AI GOVERNANCE FILE: agents.md -->
# Lead Flow — AI Implementation Governance

**Version:** 3.2.0
**Last Updated:** 2026-12-17
**Canonical Source:** `agents.md`
**Adapters:** generated with `bun run governance:sync`

This file contains only rules that must remain active for every task. Detailed instructions are loaded progressively through the routing table below.

## Normative terms

- **MUST / MUST NOT:** mandatory.
- **SHOULD:** default unless a concrete reason is recorded.
- **FOR NEW FEATURES:** applies to net-new work.
- **LEGACY EXCEPTIONS:** temporary deviations listed only in `.governance/ai-governance.config.json`.

## Communication and work style

- Follow the host agent's communication requirements; keep progress updates concise and report completion with changes and errors found.
- Do not ask for confirmation when the requested, safe action is clear. Ask only when authorization or product intent is genuinely missing.
- Read the smallest relevant context first. Do not load every project document for every task.
- Preserve unrelated local changes. Never overwrite or revert work you did not create.
- Use `apply_patch` for source edits. Do not bulk-refactor source with regex, `sed`, `awk`, Python or similar scripts; read-only analysis is allowed.
- Use the `clean-code` skill before technical planning, code writing or refactoring.

## Universal safety

- MUST NOT apply migrations, SQL, seeds, resets, deploys or configuration changes to shared/remote systems without explicit owner authorization.
- MUST NOT commit or push to `main`, `develop` or `release/*`, create pipeline-managed PRs manually, or force-push without explicit authorization.
- Before destructive filesystem or data actions, resolve the exact target and check dependencies/FKs. Never target a broad path, workspace root, home directory or unresolved variable.
- Use Bun as package manager and script runner. Production code in `app/**` and `lib/**` runs on Node and MUST NOT use the `Bun.*` runtime global.
- Whenever running `bun install` (especially with `--ignore-scripts`), MUST also run `bun run hooks:install` so `.githooks/pre-push` is active (and `bunx prisma generate` if `postinstall` was skipped).
- New implementation code is TypeScript. Do not introduce JavaScript or Python product code.

Detailed database and Git procedures are in `.governance/ai/database.md` and `.governance/ai/delivery.md`.

## Universal architecture

- Backend flow: `Route -> UseCase -> [Service] -> Repository/Prisma`.
- Routes handle HTTP only. UseCases orchestrate one business use case and return `Output`. Services hold complex domain logic. Repositories own data access.
- UseCases MUST depend on interfaces and MUST NOT call Prisma or raw SQL directly.
- Frontend flow: `page -> context -> service` and `page -> container -> context`. Browser components do not call product APIs outside the feature service.
- Payments MUST be provider-agnostic: the product may run several providers at once and swap them at any time. Outside the provider adapters (`app/api/infra/providers/**`, `components/payments/providers/**`) and the registries that map a provider key to its implementation (`resolvePaymentProvider`, `lib/payment-provider/card-checkout.ts`, `components/payments/cardProviders.ts`), code MUST NOT name a concrete provider in branches, URLs, copy or stored values. Resolve the provider by the key the router selects from configuration, persist that key, and depend on the neutral contracts in `lib/payment-provider/`. Legacy provider code stays isolated until migrated. Details: `.governance/ai/backend.md`.
- Prefer meaningful names, small single-purpose functions, lean interfaces and composition over growing conditionals.
- Do not abstract a few similar lines; remove duplicated business knowledge, not every repeated token.
- Every operational execution script MUST be testable: keep its business behavior in testable functions or modules, isolate the CLI/entrypoint and external side effects behind explicit dependencies, and add automated coverage for its relevant success and failure paths before considering it complete.
- Before touching a file listed in a Clean Code/SOLID allowlist, include removal of that violation and allowlist entry in the same change. Raise a scope conflict before coding if that is impossible.
- UI design stack is RE UI (`docs/design/shadcn-to-reui-migration.md`). FOR NEW FEATURES, code MUST NOT import legacy shadcn modules from `@/components/ui/*`; use `@/components/reui/*` (Smooth UI and animate-ui stay). A file in `uiShadcnLegacyAllowlist` that a change touches MUST be migrated and removed from the allowlist in the same change; `governance:check-reui-migration` enforces it against the branch diff.

## Context routing

Load only the rows relevant to the task:

| Task | Required context |
|---|---|
| Broad onboarding or product discovery | `.github/instructions/project-context.instructions.md` |
| API, UseCase, Service, Repository, webhook, backoffice | `.governance/ai/backend.md` |
| Prisma, SQL, Supabase, migration, RLS, seed | `.governance/ai/database.md` |
| Page, component, form, style, browser interaction | `.governance/ai/frontend.md`, `DESIGN.md`, `PRODUCT.md` |
| Migrating a screen or component from shadcn to RE UI | `docs/design/shadcn-to-reui-migration.md` |
| Tests, E2E or visual verification | `.governance/ai/testing.md`, `.governance/ai/local-stack.md` |
| Local environment, compose, running or validating a feature end to end | `.governance/ai/local-stack.md` |
| Local Playwright setup failure | `.governance/ai/playwright-runbook.md` |
| Branch, commit, push, PR or conflict | `.governance/ai/delivery.md` |
| What automation guarantees | `.governance/ai/automated-enforcement.md` |
| Landing page | `docs/design/METODO-LANDING-PAGE.md` and `docs/design/ROTEAMENTO-SKILLS-DESIGN.md` |
| New or changed screen or visual component | `.claude/skills/screen-design-gate/SKILL.md`, `DESIGN.md`, `PRODUCT.md` |
| Feature documentation, SPECs or progress note | `.claude/skills/feature-implementation-docs/SKILL.md` |
| Radar | `RADAR_SPEC.md` plus the files touched by the task |

Landing work MUST complete the method's briefing gate and copy approval before JSX. Visual work MUST use the design routing document rather than selecting a design skill by description alone.

Every new or changed screen MUST follow `screen-design-gate`: an approved `impeccable shape` brief before JSX, then the sequential `impeccable` validation, `design:check` and rendered verification before delivery. Feature documentation under `DOC/Implementation/<feature>/` MUST follow `feature-implementation-docs` when it is requested.

## Validation cadence

After a coherent set of edits, run the narrowest typecheck/lint/tests that exercise the changed behavior. Before delivery, run the full sequence and read every exit code:

```bash
bun run typecheck > /tmp/lf-typecheck.log 2>&1; echo "typecheck EXIT=$?"; head -20 /tmp/lf-typecheck.log
bun run lint
bun run governance:check
bun run governance:check-e2e-pages
bun run governance:check-responsive
bun run governance:check-ui
bun run governance:check-reui-migration
bun run governance:check-api-masking
bun run lint:pt-br:strict
```

- Do not report completion while a required command fails.
- Fix violations; do not grow an allowlist without explicit owner instruction.
- UI changes also require `design:check`, relevant E2E/build coverage and measured visual verification. For every visual implementation or visual change, agents MUST run an `impeccable` design audit and verify the rendered result with `browser-harness` before delivery; apply relevant improvements while preserving `DESIGN.md`, product intent, accessibility and responsive behavior. `impeccable` is an audit/improvement tool, not authority to override project design tokens or visual governance. If either validation cannot run, report the limitation and do not claim full visual verification.
- Database changes require the local checks in `.governance/ai/database.md`; remote application still requires authorization.
- AI-governance changes require `governance:sync`; shared skill changes require `skills:sync`. Run each sync twice and ensure the second run is idempotent.
- Critical tests require a temporary negative control that is restored exactly before completion.
- Bug fixes (debug workflow) MUST, before delivery: (1) write the regression test first (E2E in `e2e/specs/**` for UI/flow bugs, `bun test` for logic) and prove it fails on the unfixed code; (2) reproduce the bug in the rendered app with `browser-harness` and record the failing signal; (3) apply the fix and show the same test and the same `browser-harness` scenario green; (4) for UI bugs, run an `impeccable` audit. Run Playwright with `node` against a dev server built from the current tree (not a stale `next start`); a spec that was never seen failing is not a regression test. Report each step, or state which could not run.
- Local validation MUST run in the container stack (`podman compose`, `bun run test:compose[:unit|:integration|:e2e]`), not against ad hoc host servers or databases. If a change needs a service, variable, volume or seed to be testable, add it to `docker-compose.test.yml` (and `docker-compose.local.yml` when `bun run dev` needs it) in the same change. Report what the stack could not verify (real Supabase Auth/Storage, external providers). Details: `.governance/ai/local-stack.md`.
- Never hide a command's exit code behind a pipe.

## Automated coverage

Automation replaces repeated prose only where enforcement exists. In summary:

- Typecheck validates static types, not behavior.
- ESLint validates configured TypeScript/Next/hooks rules; `any` is not blocked and complexity rules are warnings.
- Governance checks validate configured boundaries, adapters, allowlists, API masking, E2E mapping and structural responsive coverage; they do not execute behavior or inspect visual quality.
- `design:check` compares token sources only. `lint:pt-br` is a spelling heuristic.
- Tests guarantee only their executed assertions. Visual UI changes still require measured render inspection.

The complete coverage and limitations table is `.governance/ai/automated-enforcement.md`.

## Source of truth and distribution

- Edit `agents.md`, never generated adapters: `AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md`, `.cursor/rules/lead-flow-agents.mdc`.
- Run `bun run governance:sync` after changing governance and `bun run governance:check` before completion.
- Shared skills use `.claude/skills` as source and declare adapter targets in frontmatter. Run `bun run skills:sync`; do not edit generated skill adapters.
- `.governance/ai-governance.config.json` is the source for budgets, adapters and LEGACY EXCEPTIONS.
- `prisma/schema.prisma`, `DESIGN.md`, `PRODUCT.md` and domain specs are authoritative for their domains. Do not duplicate volatile facts into always-on instructions.

## Final reporting

- Do not create implementation-summary Markdown files.
- Report only the meaningful changes, validation status and any remaining errors or unverified visual state.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
