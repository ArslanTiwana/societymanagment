# Implementation status

**Last verified:** 30 December 2026 (`npm test` — **35 passed**, 0 failed).

**Requirements baseline:** `Housing-Society-Requirements.md` v1.0 — do not treat it as proof of delivery.

**Legend:** **Done** — module workflow implemented with tests. **Partial** — shared or precursor behavior only. **Not started** — catalog/UI flags only.

---

## Summary

| Range | Status |
|-------|--------|
| Modules 01–19 | **Done** (core workflows; see caveats) |
| Modules 20–25 | **Done** with listed gaps |
| Modules 26–40 | Roadmap (several **Partial** pieces) |
| **Next module** | **26 — Complaints and requests** |

---

## Modules 01–19 (delivered)

Unchanged. See git history through `d2770a1` and tests `platform` through `community`.

\* **Module 04:** financial widgets still mix `financial_activity` with live bills/payments. Module 24 vouchers are not yet the dashboard source.

---

## Modules 20–25 (this delivery)

| ID | Name | Status | Code | Tests |
|----|------|--------|------|-------|
| 20 | Billing and charges | **Done** | `lib/billing/*`, `app/billing/`, `db/013-billing.sql` | `billing.test.mjs` |
| 21 | Payments and collections | **Done** | `lib/collections/service.mjs`, `app/collections/` | `billing.test.mjs` (+ existing access/dashboard) |
| 22 | Utilities | **Done** | Utility flag on `billing_rates` + generate `utility: true` | `billing.test.mjs` (rate + generate path) |
| 23 | Outstanding dues and recovery | **Done** | Late penalties, notices, installments, waivers in billing service | `billing.test.mjs` |
| 24 | Accounting and finance | **Done** | `lib/accounting/*`, `app/accounting/`, `db/014-accounting.sql` | `billing.test.mjs` |
| 25 | Budgeting | **Done** | `budgets` / `budget_revisions`; remaining vs expense debits | `billing.test.mjs` |

### Delivered behaviour

- **D263:** Recurring (monthly) and one-time rates; match on occupancy (**D255**), class, size, location levels (**D232**); property exceptions; idempotent `billing_issued` keys; snapshot JSON on each issued bill.
- **D264 / D222 / D224:** Channels Cash, Cheque, Bank, Wallet; pending until staff verify; verified amount attributed to `paid_on`.
- **D265:** Utility rates generate without meter data.
- **D83–D84 / D90:** Unchanged renter visibility and payer rules on `resident_records`.
- **D266:** Configurable late amount; pending waiver does not change dues; approved waiver reduces `charge` via `waived_penalty` (not a payment).
- **D267:** Default chart, fiscal years, balanced vouchers (409 if unbalanced), year close, unique match of a verified payment on `bank_reconciliations`.
- **D268:** Budget with dated revisions; remaining = latest revision − posted **Expense** debit lines for that year/department/project.

### Known gaps (not invented; not blocking 20–25 acceptance tables)

| Item | Decision | Status |
|------|----------|--------|
| Scheduled reminder emails/push | **D266** reminders | Staff-triggered notices only; **D281** still later |
| Closed-year late verification journal | **D267** proposed handling | Original payment date kept; automatic FY adjustment **left open** in requirements |
| Dashboard widgets from vouchers | **D219** | Still `financial_activity` + bills |
| Module 03 spend approval on every voucher | **D31** / **D268** | Limits exist in org; vouchers do not auto-route PO-style approvals |
| Utility-only dedicated UI | **D265** | Same billing screen; checkbox on rate |

Migrations: `db/013-billing.sql`, `db/014-accounting.sql`.

---

## Modules 26–40 (roadmap)

| ID | Status | Notes |
|----|--------|--------|
| 26 | Partial | `Complaint` / `Maintenance` records + org routing |
| 27 | Partial | Sample `work_items` module 27 |
| 28–31 | Not started | |
| 32 | Partial | Employee registry only |
| 33–37 | Not started | |
| 38 | Partial | Dashboard notices |
| 39 | Partial | Booking / home visit only |
| 40 | Not started | |

---

## Test coverage map

Previous files plus **`tests/billing.test.mjs`** (generation idempotency, late penalty + waiver, wallet pending then November payment date, unbalanced voucher 409, budget remaining, cross-society 403).

**Not run this verification:** `npm run test:build`.

---

## Outstanding work (ordered)

1. **Module 26** — Complaints and requests (full ticket lifecycle).
2. Modules **27–28** — Field work and assets (streetlight demo).
3. Modules **29–40** per requirements Section 5.