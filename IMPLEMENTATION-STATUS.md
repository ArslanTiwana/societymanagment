# Implementation status

**Last verified:** 30 December 2026 (`npm test` — **66 passed**, 0 failed).

**Requirements baseline:** `Housing-Society-Requirements.md` v1.0 — do not treat it as proof of delivery.

**Legend:** **Done** — module workflow implemented with tests. **Partial** — shared or precursor behavior only. **Not started** — catalog/UI flags only.

---

## Summary

| Range | Status |
|-------|--------|
| Modules 01–19 | **Done** (core workflows; see caveats) |
| Modules 20–25 | **Done** with listed gaps |
| Modules 26–31 | **Done** with listed gaps |
| Module 32 | **Done** with listed gaps |
| Modules 33–35 | **Done** with listed gaps |
| Modules 37–40 | **Done** with listed gaps |
| Module 36 | Roadmap |
| **Next module** | **36 — Governance and elections** |

---

## Modules 01–19 (delivered)

Unchanged. See git history through `d2770a1` and tests `platform` through `community`.

\* **Module 04:** financial widgets still mix `financial_activity` with live bills/payments. Module 24 vouchers are not yet the dashboard source.

---

## Modules 20–25 (delivered)

| ID | Name | Status | Code | Tests |
|----|------|--------|------|-------|
| 20 | Billing and charges | **Done** | `lib/billing/*`, `app/billing/`, `db/013-billing.sql` | `billing.test.mjs` |
| 21 | Payments and collections | **Done** | `lib/collections/service.mjs`, `app/collections/` | `billing.test.mjs` |
| 22 | Utilities | **Done** | Utility flag on `billing_rates` + generate `utility: true` | `billing.test.mjs` |
| 23 | Outstanding dues and recovery | **Done** | Late penalties, notices, installments, waivers in billing service | `billing.test.mjs` |
| 24 | Accounting and finance | **Done** | `lib/accounting/*`, `app/accounting/`, `db/014-accounting.sql` | `billing.test.mjs` |
| 25 | Budgeting | **Done** | `budgets` / `budget_revisions`; remaining vs expense debits | `billing.test.mjs` |

Known gaps unchanged from prior checkpoint (D266 automation, D267 closed-year journal, D219 dashboard source, D31 PO approvals on vouchers, utility UI checkbox only).

---

## Modules 26–31 (delivered)

| ID | Name | Status | Code | Tests |
|----|------|--------|------|-------|
| 26 | Complaints and requests | **Done** | `lib/operations/complaints.mjs`, `resident_records.details`, `ticket_attachments`, `#complaints` | `operations.test.mjs` |
| 27 | Work orders and field teams | **Done** | `lib/operations/workorders.mjs`, `work_items.parent_id`, field snapshots | `operations.test.mjs` |
| 28 | Infrastructure and assets | **Done** | `infrastructure_assets`, `asset_repairs`, `lib/operations/assets.mjs` | `operations.test.mjs` |
| 29 | Sanitation and waste | **Done** | `sanitation_routes` / `sanitation_runs`, `lib/operations/sanitation.mjs` | `operations.test.mjs` |
| 30 | Water supply | **Done** | `water_*`, `tanker_requests`, `water_outages`, `lib/operations/water.mjs` | `operations.test.mjs` |
| 31 | Parks and shared spaces | **Done** | `shared_facilities`, `facility_schedules`, `lib/operations/facilities.mjs` | `operations.test.mjs` |

Migration: `db/015-operations.sql`.

## Module 32 (delivered)

| ID | Name | Status | Code | Tests |
|----|------|--------|------|-------|
| 32 | Human resources and payroll | **Done** | `db/016-hr.sql`, `db/017-hr-self.sql`, `lib/hr/service.mjs`, `app/hr/hr.jsx`, `#hr`, staff `#hrprofile` | `hr.test.mjs` |

### Delivered behaviour (decision-aligned)

- **D275:** Recruitment (including hire into `access_people`), profiles, attendance, shifts, leave (request/approve), discipline, salaries/allowances/deductions, overtime, advances, payslips (integer PKR), final settlements.
- Staff **My account** (`#hrprofile`): employees and administrators without `32:View` see their own employee file (attendance, leave, payslip/advance requests). Office sees those requests on `#hr/<id>`. Society office / `32:View` still uses the full HR list.
- **D97–D99:** Module 32 APIs reject when disabled; the employee registry, work accounts and `end_date` deactivation stay in Module 02 (`lib/access/staff.mjs`). Hire does not issue a login. Settlement does not set `end_date`.
- **D169:** Attendance does not call `orgReturn`; acting HOD coverage is unchanged.

### Known gaps

| Item | Decision | Status |
|------|----------|--------|
| SMTP payslip delivery | **D45–D51**, **D281** | Office issue only; no email |
| Statutory payroll (EOBI, tax slabs, bank file) | — | Not specified; not implemented |
| Leave balances / accrual policy | **D275** | Requested days recorded; no annual quota engine |

### Delivered behaviour (decision-aligned)

- **D269:** Ticket reference, priority, location, attachments, status updates, escalation, close/reopen; resident `record` op extended; office `#complaints` and API `/api/v1/complaints/...`.
- **D42:** Primary owner handover reassigns open `Complaint` / `Maintenance` `person` to incoming holder (`lib/access/housing.mjs`).
- **D121 / D139:** Existing departure / access-removal paths unchanged (close on move-out).
- **D270:** Module **27** work orders linked via `parent_id` + routing (one `work_items` row per ticket on module **26**); materials, cost, verify workflow.
- **D271:** Asset register with QR scan; repair cost once per work order via `asset_repairs`.
- **D272–D274:** Routes/runs/missed pickups → optional complaint; water areas/schedules/tanker/outage (+ notice when module **38** enabled); facilities with inspection-linked tickets.

### Known gaps

| Item | Decision | Status |
|------|----------|--------|
| Automated reminder / push on ticket updates | **D266**, **D281** | Staff actions only; no SMTP/push |
| Rich resident ticket UI (photos, rating) | **D269** | Portal still uses `record`; ratings via API when feature on |
| Fleet (module **35**) on sanitation routes | **D272** | `vehicle` text field only |
| Map/QR generation UX | **D271** | Register + scan; no map picker |
| Cross-society isolation tests for 28–31 | **D10** | Module **26** guard tested; extend per module if needed |

---

## Modules 33–35 (delivered)

| ID | Name | Status | Code | Tests |
|----|------|--------|------|-------|
| 33 | Procurement, vendors and inventory | **Done** | `db/019-ops-33-35.sql`, `lib/procurement/`, `#procurement` | `development.test.mjs` |
| 34 | Projects and development | **Done** | `lib/projects/service.mjs`, `#projects` | `development.test.mjs` |
| 35 | Fleet and transport | **Done** | `lib/fleet/service.mjs`, `#fleet` | `development.test.mjs` |

### Delivered behaviour (decision-aligned)

- **D276:** Vendors, purchase orders and inventory movements. No requisition, tender, quotation or vendor-payment workflow. Submitted POs enter `work_items` module 33 (dashboard **Purchases** queue, **D227**). Accounting stays in Module 24.
- **D277:** Project setup (contractors, BOQ, budget, milestones), execution (photo captions, inspections, measurement book), contractor bills with retention and payable, completion certificates. A project certificate does not update the property registry (**D214**).
- **D278:** Society vehicles/machinery, assignments (including sanitation routes), fuel and maintenance. History remains on the unit after reassignment. Distinct from Module 15 resident plates.

### Known gaps

| Item | Decision | Status |
|------|----------|--------|
| Vendor payments / accounting post from PO | **D276**, **D267** | Not in 33; post in Module 24 |
| Project budget vs Module 25 remaining | **D268** | Project stores `budget_pkr`; no voucher link |
| Binary progress photo files | **D277** | Caption/note records only |
| Fleet map / GPS | **D278** | Out of scope |

---

## Modules 37–39 (delivered)

| ID | Name | Status | Code | Tests |
|----|------|--------|------|-------|
| 37 | Legal cases and document archive | **Done** | `db/020-legal-notify-community.sql`, `lib/legal/`, `#legal` | `community-legal.test.mjs` |
| 38 | Communication and notifications | **Done** | `inbox_notifications`, `lib/notify/`, bell in office/staff/resident shells | `community-legal.test.mjs` |
| 39 | Community and resident services | **Done** | `lib/community/hub.mjs`, `#community` | `community-legal.test.mjs` |

### Delivered behaviour (decision-aligned)

- **D280:** Legal case reference, subject, status, dated updates, documents linked to a case. No compliance calendar or expiry engine.
- **D281:** In-app notification centre plus browser `Notification` (title only on lock-style alerts). Acting-head and unassigned-queue notices (D171/D181), dues notices (D266) and water outages (D273) are stored in the inbox when 38 is enabled. No email/SMS/WhatsApp, no campaign scheduler.
- **D282:** All eight selected services: sale/rent listings (no ownership change), suggestions, lost and found, polls (not elections), home visits, facility reservations (feature-flagged), events/invites (not gate passes), announcements (notified via 38).

### Known gaps

| Item | Decision | Status |
|------|----------|--------|
| Native mobile push | **D281** | Deferred with the native app |
| VAPID web-push when the tab is closed | **D281** | In-tab Notification API + persisted inbox |
| Local business directory / classifieds | **D282** | Explicitly omitted |

## Module 40 (delivered)

| ID | Name | Status | Code | Tests |
|----|------|--------|------|-------|
| 40 | Reports, audit and data management | **Done** | `db/021-reports.sql`, `lib/reports/`, `#reports` | `reports.test.mjs` |

### Delivered behaviour (decision-aligned)

- **D283:** Filtered reports for enabled modules the actor can view; Excel and PDF export require **40:Export** (View alone is insufficient). Property/identity imports preview then commit with **D235**/**D238** duplicate checks in the current society. Identity import does not create memberships. Backups snapshot legal files and announcements; restore copies into the same society with `-R` / `(restored)` suffixes and does not write inbox rows. Platform audit stays **D18** `config_history`; work-account audit stays **D112–D114**.

## Module 36 (roadmap)

| ID | Status | Notes |
|----|--------|--------|
| 36 | Not started | Governance and elections (**D279**) |

---

## Test coverage map

All prior files plus **`tests/community-legal.test.mjs`** and **`tests/reports.test.mjs`**.

**Not run this verification:** `npm run test:build`.

---

## Outstanding work (ordered)

1. **Module 36** — Governance and elections (**D279**).