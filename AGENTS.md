<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# SocietyManagement — agent guide

Permanent context for AI and human developers working on this repository.

## Source-of-truth hierarchy

1. **`Housing-Society-Requirements.md`** — Functional scope for all 40 modules, workflows, acceptance checks, and decision register **D01–D283**. It does **not** prove what is built; use it for *what* to deliver and cite decision IDs in commits and PRs.
2. **This codebase** — Implementation architecture, patterns, and *actual* behavior. Verify in code and tests before claiming a feature exists.
3. **`IMPLEMENTATION-STATUS.md`** — Verified delivery status per module; update after each completed module.
4. **`DEVELOPMENT-HANDOVER.md`** — Current checkpoint and the exact next task.
5. **`README.md`** — Install, run, and operator-facing module summaries (may lag behind code for newer modules).

When requirements and code conflict, **stop and reconcile** with the project owner before changing production behavior.

## Product summary

Multi-tenant housing cooperative platform. Pilot society: **FOECHS** (Islamabad main scheme). One shared domain with per-society paths (`/foechs`, `/foechs/resident`, `/foechs/staff`). Platform super admin at `/`.

Tenancy: every society row is keyed by `societies.slug`. Module availability is per society (platform super admin only, **D06**, **D13**). Society super admin manages permissions and selected feature flags within enabled modules (**D14**, **D16**).

## Technology stack

| Area | Choice |
|------|--------|
| Runtime | Node ≥ 22.18 (`package.json` engines) |
| App | Next.js 16 (App Router), React 19, `next build --webpack` |
| Database | PostgreSQL, `pg` pool, Prisma 7 + `@prisma/adapter-pg` |
| Schema | Versioned SQL in `db/*.sql` (constraints, partial indexes authoritative) + `prisma/schema.prisma` (client model) |
| Tests | Node native `node --test tests/*.test.mjs` with disposable local DB (`scripts/local-db.mjs`) |

Dependencies: see `package.json`. Do not add libraries without strong justification; prefer existing Excel/PDF/email stack.

## Repository layout

| Path | Role |
|------|------|
| `app/` | Next.js UI: `console.jsx` (society office), `access/` (resident & staff portals), feature folders (`dashboard/`, `registry/`, `bookings/`, `land/`, `membership/`, `cases/`, `community/`) |
| `app/api/v1/[...path]/route.js` | Single API router delegating to `lib/*` services |
| `lib/catalog.mjs` | **40-module registry**, feature flags, rule category names, route maps (`casePaths`, `communityPaths`) |
| `lib/societies.mjs` | Platform workspace, society CRUD, module toggles, work register intake |
| `lib/data.mjs` | DB pool, transactions, platform session auth (scrypt) |
| `lib/access/` | Resident/staff accounts, permissions, housing handovers, payments queue |
| `lib/org/` | Departments, routing, approvals, work assignment |
| `lib/<domain>/service.mjs` | Domain APIs: dashboard, registry, bookings, land, membership, cases, community |
| `db/` | Numbered SQL migrations applied by `scripts/migrate.mjs` / install |
| `tests/` | Integration tests per domain |
| `scripts/` | migrate, local-db, production build smoke (`check-build.mjs`) |

## Architecture patterns

### API

- JSON over same origin; **HTTP-only** cookies.
- Platform office session: `society_session` → `administrators` / `sessions`.
- Resident/staff: `access_resident`, `access_staff`; society console uses platform session for `office` surface where applicable.
- Mutations send **revision** (society config) or resource **version**; respond **409** on stale writes — client must reload.
- Endpoints: `/api/v1/workspace`, `/api/v1/societies/<slug>/<section>`, `/api/v1/<domain>/<slug>/<office|staff|resident>`, `/api/v1/access/<slug>/<surface>/...`.

### Authorization

- Permissions: `<moduleId>:<Action>` — `View`, `Create`, `Edit`, `Delete`, `Approve`, `Reject`, `Export` (`lib/access/policy.mjs`).
- Land extras: `View land records`, `View land ownership`, `View land disputes`.
- **Enforce on the server** in every service entrypoint; UI hiding is not sufficient.
- Society super admin bypass where implemented via `actor.super`.

### Multi-tenancy

- Every query must scope by `society` slug.
- Cross-society access is denied except platform super admin operations defined in requirements (**D15** for read access to private records).

### Work register

- `work_items` + org routing (**D173–D184**). Application modules snapshot `rules.charges` / `rules.applications` at intake (`lib/societies.mjs`, `isApplication` in `catalog.mjs`).
- Block module deactivation while open work exists (**D17**).

### Time and money

- **Asia/Karachi** for business dates (billing periods, employment effective dates, dashboard defaults per **D220**).
- Amounts in **whole PKR** (integers) unless an existing module defines otherwise.

### Database changes

1. Add numbered SQL under `db/` (never `db push` / destructive reset on real data).
2. Apply on disposable DB, `prisma db pull`, `npm run db:validate`, `npm run db:generate`.
3. Mirror critical models in `prisma/schema.prisma` for client use where needed.

### UI conventions

- Hash-based routing in office console (`#dashboard`, `#registry`, `#construction`, …).
- Shared primitives: `app/kit.jsx`, society theme via CSS variables (`--accent`, `--ink`).
- Module nav gated by `society.modules[code]` and `available()` in `app/cases/register.jsx`.
- English-only UI (**D25–D27**).

## Module inventory

Full list: **Section 3** of `Housing-Society-Requirements.md` and `lib/catalog.mjs` (`modules`, `codes`).

**Delivered in codebase (01–35, 37–40):** see `IMPLEMENTATION-STATUS.md`.

**Next planned:** **Module 36 — Governance and elections**.

## Mandatory engineering rules

1. **Never invent requirements** or claim unverified behavior. Run tests before stating they pass.
2. **Cite decision IDs** (e.g. D263, D83) when implementing or changing rules tied to the register.
3. **Reuse** existing services, `resident_records`, work register, permissions, and UI kit — no parallel architectures.
4. **Preserve** historical records and attribution; tenant isolation is non-negotiable.
5. **Fictional sample data** for seeds/tests only (FOECHS installer pattern in `lib/install.mjs`).
6. **Do not commit** `.env`, credentials, or secrets; use `.env.example` / `.env.local`.
7. **SMTP / owner email** remains deferred until late stage; office-assisted recovery per README (**D45–D51**).
8. **Minimal diff** — match surrounding style; no drive-by refactors.
9. After each **completed module**, update `IMPLEMENTATION-STATUS.md` and `DEVELOPMENT-HANDOVER.md`.
10. Read `node_modules/next/dist/docs/` before Next.js API changes (see block at top of this file).

## Key overlapping concepts (avoid confusion)

| Concept | Today in code | Module / decision |
|---------|----------------|-------------------|
| `society.rules.charges` | Fee/charge/**fine** templates for **applications** (Module 01 / **D31**) | Not the Module 20 rate engine |
| `resident_records` `kind='Bill'` | Property bills, payer, portion | Used by registry manual charge, dashboard, access payments; Module 20 extends |
| `access_payments` | Pending → Verified staff review | Module **21** partial (**D222**, **D264**) |
| `financial_activity` | Manual dashboard journal lines | Module **24/25** partial — not double-entry |
| `collection_cases` | Recovery stage history on a bill | Module **23** partial |

## Verification commands

```bash
npm ci
npm run db:migrate    # with .env.local
npm test
npm run build && npm run test:build
```

## Related files

- `.cursor/rules/project.mdc` — always-on project instructions
- `.cursor/rules/testing.mdc` — test, security, regression, deployment
- `DEVELOPMENT-HANDOVER.md` — checkpoint and next task