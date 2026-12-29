# SocietyManagment

Modules 01 and 02 provide society configuration, household and staff accounts, and scoped permissions on Next.js and PostgreSQL. The platform administrator signs in at `/`. Each office has an independent sign-in at `/<society-path>`. The first office is FOECHS, main scheme.

## Installation

Use Node 22.18 or later and an empty, dedicated PostgreSQL database. Install dependencies with `npm ci`. Copy `.env.example` to `.env.local` and supply the connection and a private initial platform password of at least 12 characters. Keep these out of source control. Run `npm run db:migrate`, then `npm run build && npm start`.

On Vercel, use the Next.js preset and a production-scoped PostgreSQL connection. The build reads `DATABASE_URL` or a supported Postgres integration URL. Use `DATABASE_URL_DIRECT` for migrations if necessary. Set `PLATFORM_INITIAL_PASSWORD` as a sensitive production variable for the first installation only. The production build applies the schema transactionally after compilation. Other targets skip database setup and need their own database to run.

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

- **Property access** records an address, shares and a primary owner. Handover actions apply an already verified sale or inheritance. The full transfer workflow and land register belong to later modules.
- **Employees** remains available independently of payroll. Sign-in checks the effective date in Pakistan time. The next account or work register request processes due employment handovers.
- **Roles & permissions** combines role grants, then applies account overrides. Affected users must sign in again. The society account log excludes sign-ins, password resets, reactivations and permission details.
- **Resident requests** supports household requests, external payment references and manual verification. Submissions transfer no money. Operational dispatch, gate admission, reservation fulfillment and financial settlement belong to later modules. The sample hall booking uses an illustrative 80% refund policy.
- Owner email delivery needs a verified sender. Configure `MAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` and the public `APP_ORIGIN` without a trailing slash, or use the Vercel production hostname. Keep the password in sensitive server settings. Use TLS on port 465 or STARTTLS on 587. Recovery links expire after 30 minutes, contain a single-use token and require explicit confirmation. Without a sender, use office-assisted password recovery.

The access API uses `/api/v1/access/<slug>/<surface>` with surface `office`, `resident` or `staff`. GET returns an authorized workspace and version. POST to `/action` with the operation name in `op` and the current version. The resident and staff endpoints provide `/login` and `/logout`. The resident surface also provides `/recovery`. Agreement PDFs are limited to 2 MB and require a scoped authenticated download.
