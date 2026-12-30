# SocietyManagment

Modules 01 through 11 provide society configuration, household and staff accounts, scoped permissions, departments, work routing, role-based dashboards, interactive land plans, the property registry, membership, booking files, plot allotments, possession, transfers, inheritance and certificates on Next.js, Prisma and PostgreSQL. The platform administrator signs in at `/`. Each office has an independent sign-in at `/<society-path>`. The first office is FOECHS, main scheme.

## Installation

Use Node 22.18 or later and an empty, dedicated PostgreSQL database. Install dependencies with `npm ci`. Copy `.env.example` to `.env.local` and supply the connection and a private initial platform password of at least 12 characters. Keep these out of source control. Run `npm run db:migrate`, then `npm run build && npm start`.

On Vercel, use the Next.js preset and a production-scoped PostgreSQL connection. The build reads `DATABASE_URL` or a supported Postgres integration URL. Use `DATABASE_URL_DIRECT` for migrations if necessary. Set `PLATFORM_INITIAL_PASSWORD` as a sensitive production variable for the first installation only. The production build applies the schema transactionally after compilation. Other targets skip database setup and need their own database to run.

The server uses Prisma Client with the PostgreSQL adapter and one pool per process. The Prisma models live in `prisma/schema.prisma`. New booking workflows use the model API. Existing numbered SQL statements run through Prisma with separate bound values and share the same transaction. Use `npm run db:validate` and `npm run db:generate` to check and regenerate the client. Installation also generates it automatically.

Versioned SQL under `db/` remains authoritative for schema upgrades, including check constraints, partial indexes and existing data. The installer uses a dedicated PostgreSQL connection and a transaction lock. For a schema change, add the SQL to the installer, apply it to a disposable database, refresh the model with `prisma db pull`, then validate and generate. Avoid `db push` and schema resets on existing databases.

First installation creates the platform principal, one FOECHS configuration, and six fictional work items. A later installation cannot reset credentials or recreate cases. Change the initial password from Settings. The FOECHS office has a randomly generated, undisclosed credential. The platform administrator can use **Administrators → Set password** to provide office access.

## Module boundaries

- Module 01 handles paths, central office, branding, administrator succession, module access, selected feature flags, rule publication, the common work register and configuration history.
- The 40-entry inventory controls access for the agreed modules. It does not implement the individual service workflows. Subsequent modules must check the current society and availability on the server, and register pending work while holding the society lock. Keep the basic configuration module available.
- Changes to fees and document requirements are independently versioned in case snapshots. Society operations use revision checks. Replacing an administrator revokes all their sessions and preserves attribution.
- Module 02 manages staff and resident permissions. The land registry and interactive master plan belong to Module 05.

## Versioned API

Use JSON and the same origin for mutations. The browser receives an HTTP-only session cookie.

| Method | Endpoint under `/api/v1` | Purpose |
|---|---|---|
| POST / DELETE | `/session` | Sign in with username, password and optional society path, or sign out with an empty JSON object |
| GET | `/workspace?society=foechs` | Read authorized configuration, case snapshots and history |
| POST | `/password` | Change current credentials and end sessions |
| PATCH | `/platform` | Change the platform display name |
| POST | `/societies` | Create a society and its first administrator in one transaction |
| PATCH | `/societies/<slug>/<section>` | Update profile, administrator, modules, features or rules |
| POST | `/societies/<slug>/work` | Submit or resolve a work item |

Send the current revision for updates. Reload on HTTP 409 and review changes before retrying.

## Verification

`npm test` checks isolation, module guards, replacement, rule snapshots and setup idempotence. `npm run build && npm run test:build` tests a running production build, including sign-in, session revocation and origin checks. Both use temporary local PostgreSQL-compatible databases with randomly generated credentials.

## Accounts and permissions

Open **Accounts & access** from the platform or society office. Each society has three independent sessions with separate cookies. The office dashboard uses `/<slug>`, residents use `/<slug>/resident`, and registered employees and administrators use `/<slug>/staff`. The API checks tenant access and permissions.

For FOECHS the first upgrade adds three fictional owners, four properties, one family account, two portion tenancies, three employees, roles, activity and example charges. Each login has a random password. Use **Owners → Manage → Reset password** for an owner with credentials, or **Issue owner login** for an unissued primary owner. Confirm identity for resets. The requester sees each generated password once. Existing office passwords, settings and work items are preserved.

- **Property access** records an address, shares and a primary owner. Handover actions apply an already verified sale or inheritance. The full transfer workflow belongs to Module 10.
- **Employees** remains available independently of payroll. Sign-in checks the effective date in Pakistan time. The next account or work register request processes due employment handovers.
- **Roles & permissions** combines role grants, then applies account overrides. Affected users must sign in again. The society account log excludes sign-ins, password resets, reactivations and permission details.
- **Resident requests** supports household requests, external payment references and manual verification. Submissions transfer no money. Operational dispatch, gate admission, reservation fulfillment and financial settlement belong to later modules. The sample hall booking uses an illustrative 80% refund policy.
- Owner email delivery needs a verified sender. Configure `MAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` and the public `APP_ORIGIN` without a trailing slash, or use the Vercel production hostname. Keep the password in sensitive server settings. Use TLS on port 465 or STARTTLS on 587. Recovery links expire after 30 minutes, contain a single-use token and require explicit confirmation. Without a sender, use office-assisted password recovery.

The access API uses `/api/v1/access/<slug>/<surface>` with surface `office`, `resident` or `staff`. GET returns an authorized workspace and version. POST to `/action` with the operation name in `op` and the current version. The resident and staff endpoints provide `/login` and `/logout`. The resident surface also provides `/recovery`. Agreement PDFs are limited to 2 MB and require a scoped authenticated download.

## Departments and organization

Open **Departments** from the main sidebar or use `/<slug>/accounts#departments` after signing in. Staff sign in at `/<slug>/staff`. FOECHS starts with eight sample departments, 16 subdepartments and 11 routing rules. The initial migration runs once per society. It retains the original cases and links existing open complaints, maintenance requests, home visits and facility bookings to the same work register.

- A new society starts with one General department. Use **Choose templates** before customizing the structure. Selecting any of the 14 templates includes General Administration. Choose individual subdepartments, then set heads and assignments under **People**. The department head and supervisor positions require active work logins.
- **Routing** supports selected categories, title or request type matches, and one default rule per module. Unmatched work uses the active default department. Work snapshots the category and required approval levels at intake. Changing a rule only affects future work. Use **Work assignments → New case** for explicit routing or an amount in whole rupees.
- Staff need module permissions for the cases they work on. A department assignment alone gives no access to resident records. Available employees with the right subdepartment, optional specialties and module View and Edit permissions can receive automatic assignments. **Settings** controls workload statuses. A personal financial limit of zero initially allows nonfinancial approvals only.
- **Appoint acting head** grants temporary powers on the start date. Appointments run through the planned last day in Pakistan time and extend until the permanent head uses **Return to duty** on their staff portal. The next portal request processes calendar changes and in-app notices. The first authorized decision for an approval step wins. Suspended or departed officers cannot act. Handover and assignment histories are preserved.
- **Prepare for archive** redirects future work while existing work stays with the original department. Resolve all outstanding cases and complete any cover before assigning replacements and moving or retiring each subdepartment.
- The versioned access API includes an `org` section for office and staff sessions. Use `orgSetup`, `orgDepartment`, `orgUnit`, `orgStaff`, `orgRule`, `orgPolicy`, `orgCover`, `orgCancelCover`, `orgReturn`, `orgAbsence`, `orgSubmit`, `orgClaim`, `orgProgress`, `orgDecide`, `orgRead`, `orgPrepare`, `orgResume` and `orgArchive` on the access action endpoint. Decisions require the current zero-based step index and a note. The server rejects stale versions and already closed work.


## Administration dashboard

Sign in at the platform root and open **Administration** or visit `/#dashboard`. The Society Super Admin sees the society dashboard after sign-in. Employees use **Work dashboard** in the staff portal. The existing configuration overview remains accessible. Dashboard access requires an enabled Module 04, an office or employee session, and no explicit denial of dashboard viewing. Every source checks its own module and effective permissions. Preferences are specific to the work identity and society. New widgets append after the saved ones. Critical alerts stay visible independently.

- Financial activity defaults to the current month through today in Pakistan time. The comparison graph uses matching elapsed days in the months ending at the cutoff. Outstanding dues, cash, bank and vendor balances include earlier activity. Amounts paid before dated receipts were introduced reduce balances without creating a new collection. A joint balance is grouped under its primary owner. Account and financial summaries are society-wide. Block filters apply to property, billing, collections and work.
- Click a measure to inspect its source records. **Explore dues** groups unpaid balances ten ways. Entering a payment submits it to the existing office verification queue. The actual payment date determines the period after verification. No money moves in the portal.
- **Property register** opens classification, completion and occupied portion counts for linked properties. The infrastructure form accepts manual percentages or completed and planned units. Only a signed-in Society Super Admin can change the nine weights. Empty readings are excluded with a warning. The financial entry form records dated reporting figures. These inputs will be connected to the full land, building, asset, budget and accounting modules in their respective releases.
- The one-time FOECHS migration adds six fictional owners with no login, twelve properties, six months of sample bills and payments, dated reporting entries, work cases, infrastructure readings and a sample outage linked to a case. The FOECHS figures are examples for testing. Other societies receive no sample data.
- The dashboard API is `/api/v1/dashboard/<slug>/<office|staff>`. GET accepts `from`, `to`, `block` and optionally `metric`, `search`, `page`, `group` and `level` for a filtered list. POST accepts `layout`, `readings`, `property`, `entry`, `receipt`, `recovery`, `alert` and `closeAlert` in the `op` field. Layouts, progress and the workspace each use their own version for conflict detection.


## Land and master plan

Open **Land & master plan** or visit `/#land` after signing in. The FOECHS illustration uses local drawing coordinates. Its fictional shapes and four land records are seeded once. The numbers and status colours come from linked properties. Building symbols indicate completion and do not represent surveyed footprints.

1. Choose **Upload plan** for a PDF, PNG, JPEG or WebP original up to 32 MB. A new upload preserves all previous files. Pick a page, choose **Align on map**, move the plan, adjust scale and rotation, then choose **Use this plan**. **Compare plan** keeps the original in view. Check alignment against known landmarks. No survey coordinates are inferred.
2. **Draw** a plot, road, park, boundary, water feature, facility, zone, label or original parcel. While drawing, use the trace control to see the original clearly. Drag a vertex or drag the entire feature. Use small dots to insert vertices and select a corner to remove it. Finish to save. An unlinked plot can be connected to a registered property later. Archive removes only the outline. Select a linked outline to open permitted records.
3. **Layers** controls appearance, visibility, building symbols and overlay opacity. Save personal settings for this society. Super admins can change the shared status colours. **Locations** supports individual addresses, bulk renaming within a parent and an ordered hierarchy ending in Property. Removing a level retains its values for later restoration. Conflicting addresses cancel the whole change.
4. **Land records** links original Mouza, Khasra, Khewat and Khatooni entries to developed properties in either direction. Acquisition, dated owner shares, disputes and restricted originals stay with the land record.

The API is `/api/v1/land/<slug>/<office|staff>`. GET returns the authorized map. The `file` and zero-based `part` query parameters retrieve a published document in authenticated chunks. POST accepts `feature`, `archive`, `parcel`, `location`, `rename`, `plan`, `palette`, `preferences` and the `begin`, `chunk`, `finish` upload sequence. Shared edits require the current map version. Back up the land tables including file chunks with the society database. There are no public document URLs.

Staff require Module 05 View plus the applicable action permissions. **View land records** unlocks parcels and survey documents. **View land ownership** and **View land disputes** independently unlock sensitive data and associated files in addition to land record access. Registry links require separate property and account access.

## Property registry

The **Property registry** at `/#registry` lists current holdings and their status. Select a count, search by address, reference or owner, or filter by class, category, status and society levels. View a property to update its address, size, classification and occupancy. **Locate on map** and **Open property** connect both views. The map opens the drawing tool for an unmapped holding. Historical records retain prior addresses and land references.

- **New building** creates a parent address. It adds no extra property to the dashboard. **Buildings → View units → Add unit** registers a separately owned flat, shop, office or portion. The property register and account switcher use the same holding ID. Update the building to move its current units together.
- Register a rented portion of an existing house through the owner’s rental screen. The household still has a single property. **Charge** creates an individual society bill assigned to that property's primary owner or a linked renter. Existing payment and verification rules apply.
- **Subdivide** and **Merge** require registry create, edit and approval access and an approval reference. Resolve inheritance, household access, active tenancies, unpaid charges, pending payments and open requests first. Matching ownership shares carry over. For different owners, enter the approved allocation among the existing owners. A merger of units must stay within the same building. Original boundaries are archived, and successors inherit links to the source land. Draw and verify the new outlines separately.
- **History** and **Retired** retain previous holdings. Current counts exclude them, while earlier payments stay in the financial history. FOECHS samples include Olive Court, independently billed units and a subdivision of Plot 14 followed by an amalgamation of Plot 14B and Plot 15 into Plot 16.
- **Import Excel** provides a society-specific template. Use the first sheet, one holding per row, up to 3,000 rows and 6 MB per workbook. Use existing memberships and building references. Enter unit labels under Address / Property. For a unit, leave other address levels blank to inherit the building address. For joint ownership use manual entry. The browser reads the workbook and sends rows for server validation. Only rows marked ready are confirmed and validated again in one transaction. Duplicate or invalid rows do not overwrite data. Export downloads the currently filtered records.
- The API is `/api/v1/registry/<slug>/<office|staff>`. GET returns the scoped register or linked details with `?item=<id>`. POST accepts the current version and `property`, `building`, `occupancy`, `charge`, `split`, `merge`, `preview` or `import` as the operation. The server checks society and permissions for registry, owners, leases, land, account access and billing independently.

## Membership and ownership

Open **Membership** at `/#membership`. Staff use `/<slug>/staff#membership`. The office, property registry, resident portal and membership register share a single owner ID per society.

1. **Check identity** or select **New application**. Supply a CNIC, NICOP or passport for a person. Supply a registration number and at least one representative for a company or organization. The directory and its Excel export show masked identifiers. The identity check validates formats and searches this society only. The office is responsible for verifying the submitted identity and authority against original documents.
2. A pending application appears once in the work register and approval queue. Open it from there or in **Applications**. Approve, reject or revise and resubmit. Configured department approval steps run in order. After an intermediate approval, reject and resubmit if the details need correction. Generic work actions cannot close the case. Open applications block module deactivation.
3. Final approval assigns the next available number from **Numbering rules** or a unique manual number. There is no password or property access until a primary holding is linked and the office issues credentials. The office can register multiple holdings against the same membership. The registry Excel import accepts the earlier template and an extended template with optional owner document type and number. If provided, both must match the membership.
4. **Ownership** shows shares and the primary owner. A change of primary owner uses the existing household and rental handover process. Co-ownership alone confers no portal access. Nominees are recorded separately for each member and holding. They confer no login, title or inheritance rights in the system. Replaced nominations and nominations on a former holding stay in the database as history.
5. An entity retains its holdings when its representatives change. A matching individual membership is linked for reference. Changing the set of representatives ends the organization's active sessions and clears the prior organization login password and recovery email. The office can issue new credentials. Personal accounts stay independent.

The API is `/api/v1/membership/<slug>/<office|staff>`. GET returns the register or details for `?item=<id>`. POST requires the register version and one of `check`, `apply`, `edit`, `approve`, `reject`, `nominees` or `primary`. Module 07 controls review and editing. Property information also requires registry access. The primary owner action requires both membership and account editing permissions. Register changes and decisions run in database transactions.

Existing owners retain their numbers and UUIDs. Earlier owners without a recorded document can be completed via **Edit member**. Duplicate detection cannot match a missing identity. Fictional FOECHS records include the Olive Square Trading membership, a pending application, a nominee on Olive Court Flat 101 and the existing joint ownership of House 86.

## Final project handover

- Remind the project owner to configure the verified SMTP sender and test owner email recovery before handover. Use office-assisted recovery until then.

## Booking, files and allotment

Open **Booking & allotment** or visit `/#bookings` after signing in. FOECHS includes three sample templates and five sample files where the original fictional members are intact. Try **FO08-001** to follow a transfer and external ballot through to the allotment letter. **FO08-003** has a partial payment and an overdue installment.

1. Choose **New plan**. Set the price and down payment in whole rupees, number of installments, interval in months, grace days and flat late charge. Uneven rupees go into the earliest installments. A late charge applies once per installment still unpaid after the last grace day, including the down payment.
2. Choose **New booking**, select an approved member, enter a file reference and customize the terms or individual dates and amounts. The original agreement is retained independently of its template. Resubmit rejected applications with the same reference. Open a pending case from the work register or the dashboard to review it. Departmental approval steps apply when configured.
3. Use **Record payment** after verifying receipt externally. Split payments are supported. The actual payment date determines the payer and any late charge. Receipt references are unique within each society. Only unpaid future installments can be rescheduled. A file transfer preserves all earlier holders and receipts. On a transfer date, newly entered payments use the most recent holder effective that day.
4. **Allot plot** assigns a new plot or a matching registered vacant plot for that holder. Only manual decisions and results of external ballots are supported. For Excel import use the current template, preview up to 500 rows and check all ready rows before confirming. Leave address cells blank for existing plots. The server rechecks the selected rows in one transaction. The letter preserves the name, membership number and plot details at issuance. Use the browser print dialog to save a PDF. The plot awaits possession after allotment.
5. Viewing requires Module 08. Booking and transfers also require membership access. Recording a payment requires booking edit and collections view and create permissions. Allotments require booking approval and property view and create permissions. Authorized dashboard viewers can open receipts from verified collections. File payments remain separate from property bill recovery and earned income. The portal records external payments and does not move money.

The API is `/api/v1/bookings/<slug>/<office|staff>`. GET retrieves the register or one ledger with `?item=<id>`. POST requires the current version and one of `plan`, `archive`, `book`, `approve`, `reject`, `schedule`, `transfer`, `pay`, `allot`, `preview` or `import`.

## Possession, transfers and certificates (09–11)

Use `#possession`, `#transfers` and `#certificates` in the signed-in society console. The property register links to existing applications and actions. An unallotted file can start a transfer from Bookings. Case decisions are made in the relevant module, including when opened from a departmental queue. A settings update can apply to future applications only or to eligible open cases when explicitly selected.

- Possession checks the configured balances, supporting documents and fees. Record a demarcation appointment, enter the measured area and approve any adjustment before final handover. A handover generates a printable letter.
- Transfers cover sales, gifts, partial shares, inheritance and unallotted files. Check documents, obtain the linked NDC when required, record fees and complete the appointment and approvals. Registration updates the title and preserves the ownership history. For inheritance, record the death first and use the shares from the verified succession documents.
- Certificates include NDC, NOC, residence, ownership, possession and configurable types. The PDF links to `/<society>/certificates/<token>` to check the live status without revealing the applicant or property details. Use the canonical HTTPS origin for APP_ORIGIN. A QR code checks the reference and its status. It is not a digital signature on the PDF.

The authenticated API uses GET and POST at `/api/v1/{possession|transfers|certificates}/<society>/<office|staff|resident>`. Include the current version in each write. Use `?pdf=<case-id>` for issued documents or `?item=<case-id>&document=<document-id>` for supporting evidence. Scope and permission checks apply to downloads.

FOECHS sample fees, measurement rates and validity periods are illustrative. Check each module’s settings before actual use. Staff record payments and refunds settled outside the system. The dashboard includes those transactions in collections.

## FOECHS community services (12–19)

Sign in at the platform, office, staff or resident portal. Each page checks the society's module switch. Staff need View and the corresponding action permission. Applications use the existing work register, approval routing, document storage and version checks.

| Module | Route | Workflow |
|---|---|---|
| 12 | #construction | Owners or the office submit plans. Approve a permit, inspect, stop work, reinspect and record completion. |
| 13 | #residents | Check owner and family links. Verify current residency. Owners manage accounts under Family. |
| 14 | #occupancy | Review portions, lease dates and expired terms. Renew active leases. Owners add or end tenancies under Renters. |
| 15 | #vehicles | Register a plate and optional unique parking bay. Approve, reject or revoke access. |
| 16 | #workers | Record a worker ID, shift and expiry. When police verification is enabled, approval requires evidence and reviewer confirmation. |
| 17 | #visitors | Approve dated invitations and record entry and exit by gate. The optional QR opens an authenticated staff record. It does not admit visitors automatically. |
| 18 | #incidents | Report, prioritize, assign a response team, log progress and resolve. Office reports stay internal. This queue does not dispatch emergency services. |
| 19 | #emergency | Create a draft, verify the number with the provider and publish. Residents see only published contacts. Editing returns an entry to draft. |

The FOECHS installer adds closed training examples only on an existing fictional property. Existing household and rental fixtures supply 13 and 14. No live pass or emergency contact is seeded. Before use, publish locally verified contacts and assign staff permissions. Run node --test tests/community.test.mjs against the disposable test database.

## Billing, collections, recovery and accounting (20–25)

Office routes: `#billing`, `#collections`, `#accounting`. Staff with the matching `20`–`25` View grants see the same screens in the staff portal. `society.rules.charges` remains application fee templates (Module 01). Billing rates live in `billing_rates` (**D263**).

- **Billing (20)** — Configure monthly and one-time rates by occupancy, class, size, location and exceptions. **Run billing** issues `resident_records` bills without duplicating the same property, rate and period. Occupancy uses recorded physical occupancy (**D255**), not a login. Rate snapshots are stored on `billing_issued`.
- **Payments (21)** — Record cash, cheque, bank or wallet receipts as pending. Staff verify or reject. Verified amounts use the actual payment date (**D222**, **D224**, **D264**). No payment gateway.
- **Utilities (22)** — Mark a rate as a society utility. Generation needs no meter reading (**D265**). Private rent stays out of the system (**D256**).
- **Recovery (23)** — Apply configured late penalties, issue notices, record installment plans and request penalty waivers. An approved waiver reduces the amount due and is not a payment (**D266**).
- **Accounting (24)** — Chart of accounts, financial years, balanced posted vouchers, year close and matching a verified payment to a bank statement line (**D267**). Closed-year late verification is flagged for review; the exact adjustment journal is not automated.
- **Budgets (25)** — Annual budgets with dated revisions and remaining vs posted expense lines (**D268**). Expenditure approval still uses existing Module 03 limits.

APIs: `GET`/`POST` `/api/v1/{billing|collections|accounting}/<slug>/<office|staff>`. Writes send the current access `version`.

## Operations (26–31)

Office hashes: `#complaints`, `#workorders`, `#assets`, `#sanitation`, `#water`, `#facilities`. Each module must be **Enabled** for the society (platform super admin). Office users need the matching `NN:View` grant; create actions need `NN:Create`.

1. **Apply schema** — On your local or hosted database run `npm run db:migrate`. Migration `db/015-operations.sql` adds ticket `details` / `reference`, asset and municipal tables. If tabs show a database error mentioning a missing column, migrate first.
2. **Sample rows** — FOECHS loads demo complaints, a field work order, sanitation route and run, water area/well/tanker request, and a playground task. **Assets are not seeded** — office staff register them with **Register asset** (unique QR).
3. **Automated checks** — `npm test` includes `tests/operations.test.mjs` (permissions, isolation, module disabled).
4. **Manual office check** — Sign in at `/foechs`, open each hash above, confirm tables load (not only “Loading…” or a red error). Use **Register asset** / **Add route** / **New ticket** when you have create permission.
5. **API** — `GET`/`POST` `/api/v1/{complaints|workorders|assets|sanitation|water|facilities}/<slug>/<office|staff|resident>` with `version` on writes.

## Human resources and payroll (32)

Office hash: `#hr` (requires `32:View`). Staff without HR View open **My account** (`#hrprofile`) for their own employee file: mark attendance and request leave, a payslip or an advance. Office reviews those requests on the employee detail page. The permanent employee list in **Accounts & access** stays available when this module is disabled (**D97**). Hire from recruitment creates an employee row without issuing a login. Employment end dates remain on the employee registry (**D99**). Attendance does not return an acting head of department (**D169**). Amounts are whole PKR.

Apply `db/016-hr.sql` with `npm run db:migrate`. API: `GET`/`POST` `/api/v1/hr/<slug>/<office|staff>`.

## Procurement, projects and fleet (33–35)

Office hashes: `#procurement`, `#projects`, `#fleet`. Staff need the matching `33:View` / `34:View` / `35:View`. Purchase orders do not require tenders (**D276**). Submitted orders appear in the dashboard Purchases queue. Project contractor bills store billed, retained and payable amounts (**D277**). Fleet units are society vehicles and machinery, not resident plates (**D278**). Apply `db/019-ops-33-35.sql` with `npm run db:migrate`. APIs: `/api/v1/{procurement|projects|fleet}/<slug>/<office|staff>`.

| Module | Tab | What you should see |
|---|---|---|
| 26 | Complaints | Property tickets + work register routing |
| 27 | Work orders | Field jobs linked to complaints |
| 28 | Assets | Infrastructure register with QR codes |
| 29 | Sanitation | Routes and run log |
| 30 | Water | Areas, schedules, outages |
| 31 | Facilities | Shared spaces and maintenance tasks |
| 33 | Procurement | Vendors, POs, inventory |
| 34 | Projects | BOQ, bills, certificates |
| 35 | Fleet | Units, assignments, fuel |
| 37 | Legal | Cases, dated updates, linked documents |
| 38 | Inbox | Bell · in-app notices and optional browser alerts |
| 39 | Community | Listings, feedback, lost & found, polls, visits, bookings, events, news |

## Legal, notifications and community (37–39)

Office hashes: `#legal`, `#community`. Staff need `37:View` / `39:View`. Residents open **Community** when module 39 is enabled. The notification bell appears on office, staff and resident shells when module 38 is enabled (**D281**). Apply `db/020-legal-notify-community.sql` with `npm run db:migrate`. APIs: `/api/v1/{legal|inbox|community}/<slug>/<office|staff|resident>`.

A property listing does not change ownership. An event invitation is not a gate pass. Home visits and facility bookings keep the existing cancellation rules on departure. Announcements notify residents through the inbox. Email, SMS and WhatsApp are not used.

## Reports, audit and data (40)

Office and staff hash: `#reports`. Staff need `40:View`. Excel/PDF export needs `40:Export`. Apply `db/021-reports.sql` with `npm run db:migrate`. API: `/api/v1/reports/<slug>/<office|staff>`. Property and identity imports validate duplicates in the current society (**D235**, **D238**). Restore keeps records on the same society and does not send inbox notices (**D283**). Platform change history remains D18; work-account logs remain D112–D114.
