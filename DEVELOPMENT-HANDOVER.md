# Development handover

**Checkpoint date:** 30 December 2026  
**Completed modules:** **01–35** and **37–40** (36 remains).  
**Next module:** **36 — Governance and elections**.

---

## Current position

| Item | Value |
|------|--------|
| Last test run | `npm test` — **66 passed**, 0 failed |
| Not verified | Production deploy, `npm run test:build` |
| Migrations | through **`db/021-reports.sql`** |

---

## Exact next task

**Module 36 — Governance and elections** (`Housing-Society-Requirements.md` § Module 36, **D279**).

Committees, office bearers, terms, meetings/AGMs, agendas, minutes, resolutions, voter lists, nominations and externally conducted election results. The society votes outside the platform.

---

## Module 40 architecture

| Piece | Implementation |
|------|----------------|
| Schema | `backup_settings`, `data_backups`, `import_batches`, `import_rows` |
| Service | `lib/reports/service.mjs` — `run`, `export` (excel/pdf), `preview`/`commit`, `backup`/`restore`, `settings` |
| API | `/api/v1/reports/<slug>/<office\|staff>` |
| UI | Office/staff `#reports` |
| Tests | `tests/reports.test.mjs` (**D283**, **D235**, **D238**, isolation, 409, no restore notify) |

Do not restore inbox notifications. Do not treat `40:View` as export. Keep D18 and D112–D114 audit tables.

---

## After each completed module

1. Run `npm test`.
2. Update **`IMPLEMENTATION-STATUS.md`** and **this file**.
3. Cite decision IDs in commits.
