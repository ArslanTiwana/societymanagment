# Development handover

**Checkpoint date:** 30 December 2026  
**Completed modules:** **01–25** (20–25 delivered this checkpoint).  
**Next module:** **26 — Complaints and requests**.

---

## Current position

| Item | Value |
|------|--------|
| Last test run | `npm test` — **35 passed**, 0 failed (~23s) |
| Not verified | Production deploy, `npm run test:build` |
| Migrations | `db/013-billing.sql`, `db/014-accounting.sql` |

---

## Exact next task

**Module 26 — Complaints and requests** (`Housing-Society-Requirements.md` § Module 26, **D173–D184**, **D228**, **D42**, **D121**, **D139**).

Reuse `resident_records` kinds `Complaint` / `Maintenance`, org routing, and dashboard complaint widgets. Do not invent a parallel ticketing store.

---

## Module 20–25 architecture (do not duplicate)

| Concern | Implementation |
|---------|----------------|
| Application fees | `society.rules.charges` — **unchanged** (Module 01) |
| Billing rates | `billing_rates` + `billing_exceptions` + `billing_runs` + `billing_issued` |
| Bills | `resident_records` `kind='Bill'` with `principal`, `penalty`, `waived_penalty`, `charge` |
| Payments | `access_payments` pending → verified (**D222**) |
| Recovery | `recovery_waivers`, `recovery_installments`, `recovery_notices`, `collection_cases` |
| Ledgers | `ledger_accounts`, `fiscal_years`, `vouchers`, `voucher_lines`, `bank_reconciliations` |
| Budgets | `budgets`, `budget_revisions` |
| APIs | `/api/v1/billing|collections|accounting/<slug>/<office\|staff>` |
| UI | `#billing`, `#collections`, `#accounting` |

Permissions: `20:*`–`25:*`. Society super admin uses `actor.super`.

---

## Assumptions used (explicit)

1. Monthly period key is `YYYY-MM`; one-time key is `once:<rateId>:<propertyId>`.
2. Occupancy filter uses `access_properties.facts.occupied` (Module 14 / **D255**).
3. Utility bills are ordinary bills from rates with `utility=true` (**D265**).
4. Late penalty is a **fixed** PKR amount per unpaid bill after grace, applied once by staff action (not a nightly job).
5. Waiver applies to **penalties only**, matching the Module 23 acceptance example.
6. Budget remaining counts posted **Expense** debit lines only.

---

## Known limitations

- Reminder **automation** and in-app push are Module **38**.
- Closed financial year + late verification: keep payment date; no auto reversing journal (**D267** left open).
- Dashboard **D219** still uses `financial_activity`.
- SMTP still deferred (**D45–D51**).

---

## After each completed module

1. Run `npm test`.
2. Update **`IMPLEMENTATION-STATUS.md`** and **this file**.
3. Cite decision IDs in commits.