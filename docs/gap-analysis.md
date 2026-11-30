# Gap analysis: Admissions House CRM -> Snapingo (travel) CRM

Scope: only features that make sense for a **travel company CRM**. Education-only
parts (colleges, courses, streams, study mode, student profile/education/exams/
guardians, partners, admissions) are out. AH code is read as *reference*; nothing
is copied. Everything new is an **add-on** (new tables/routes/components); the
existing Snapingo CRM behaviour is not changed.

Basis: read from AH `apps/api` (controllers, services, migrations 003/004/007/017)
and from the Snapingo CRM copy. Modules I have **not** read in depth yet are
marked "not read".

## 1. What Snapingo already has (no work needed)

| Area | In Snapingo today |
| --- | --- |
| Leads inbox | list, filters, detail, edit, favourite pin, converted / cancelled views |
| Statuses | NEW, ASSIGNED, CONTACTED, QUOTED, CONVERTED, CANCELLED, CLOSED (fixed enum) |
| Notes | notes with a note-status (not reachable, won't book, talking, will finalise, hot) |
| Timeline | LeadActivity feed: created / status / assigned / note |
| Assignment | to a person or to a job role; **auto-assign least-loaded**; admin reassign |
| Duplicates | same visitor re-enquiring is folded into the existing lead + notifies assignee |
| Notifications | bell: new lead, assigned, repeat enquiry |
| Visibility | staff see only their assigned leads (`leadScope`) |
| Export | leads CSV export, Call Export page |
| Reports | Lead Report, Performance |
| Money | bookings, invoices (GST), installments, payments, vouchers |
| Trips | upcoming / ongoing / complete |
| Quotations | custom packages + PDF, offers, price lines |
| Access | per-job-role permission matrix, editable at runtime |
| Ops | staff accounts, lockout, login rate-limit |

## 2. Gaps: AH has it, Snapingo does not

Tag: **A** = adds real value for a travel team, recommend. **B** = useful, bigger,
decide later. **C** = not for travel / skip.

| # | AH feature (what it does) | Travel version | Tag | DB change (additive) |
| --- | --- | --- | --- | --- |
| 1 | **Follow-ups**: scheduled follow-up per lead (due time, done, move), "my follow-ups" list + summary, `next_followup_at` on lead | "Call the customer on Friday about the Bali quote". Today/overdue/upcoming lists, per-lead follow-up panel | **A** | new table `LeadFollowUp` |
| 2 | **Follow-up reminders**: job reminds once N min before due; re-arms when moved | in-app bell notification before due (uses existing Notification) | **A** | `NotificationType` + value, `reminderSentAt` on follow-up. Needs a scheduler (Vercel Cron) |
| 3 | **Status rules**: status can require a follow-up, a sub-status/reason, a comment; "won" status celebrates; open/closed flags | Require a follow-up date when moving to QUOTED/CONTACTED; require a reason when CANCELLED (price, dates, competitor...) | **A** | `cancelReason` on lead (or sub-status table). Rules live in code |
| 4 | **Bulk actions**: bulk assign, bulk status, transfer all of one person's leads to another | essential when a staff member leaves / is on leave | **A** | none |
| 5 | **Lead import** (CSV/Excel): column auto-mapping with synonyms, preview, per-row problems file, cancel | import leads from agents / old sheets / Facebook exports | **A** | new `LeadImport` table |
| 6 | **Lead-ID + smart search**: LEAD-1042, partial phone, name/email | short human lead number + search by it / last digits of phone | **A** | `leadNo` serial on Lead |
| 7 | **Multiple phones per lead** (alternate, whatsapp...) | alternate / WhatsApp number of a traveller | **B** | new `LeadPhone` |
| 8 | **Field history diff** on edits (old -> new) | "who changed travel date / budget, from what" in the timeline | **A** | uses `LeadActivity` (new type `FIELD_CHANGED`) |
| 9 | **Audit log**: who did what to what, with before/after, IP | Super Admin portal -> Audit log (logins, role changes, deletes, exports, price edits) | **A** | new `AuditLog` table |
| 10 | **Custom fields** (text/number/date/select) on leads, admin-defined | admin adds fields (passport status, visa needed, preferred airline) without a developer | **B** | `CustomFieldDef`, `CustomFieldValue` |
| 11 | **Lead sources master** + **assignment rules** (priority, by source/place, round-robin / least-busy / fixed) + lead policy | rules like "Bali enquiries -> Priya", "Meta ads -> round-robin". Today: only least-loaded | **B** | `LeadSourceMaster`, `AssignmentRule` (source enum stays as is) |
| 12 | **Configurable statuses** (admin edits statuses, queue, sort) | statuses are an enum today; moving to a table touches many pages | **C for now** (risky vs "existing behaviour stays"). Revisit later |
| 13 | **Queues** (fresh / missed / follow-up / counselled / fee paid / closed) | "Fresh, Follow-ups due, Quoted, Hot" saved views on the leads inbox | **A** | none (computed) |
| 14 | **Lead intent / temperature** hot-warm-cold + expected closure date | hot/warm/cold + expected booking date; sort by it | **A** | `intent`, `expectedClosureOn` on Lead |
| 15 | **Dashboard** (counts, team status) | richer dashboards per portal: today's follow-ups, new leads, conversion, revenue this month | **A** | none |
| 16 | **TAT report** (lead arrival -> first call) | time-to-first-contact by staff / source | **A** | `firstContactedAt` on Lead |
| 17 | **Productivity / activity reports** per person per day | notes, status changes, follow-ups done per staff per day | **A** | derived from activities (+ follow-up done) |
| 18 | **Soft delete + erase** of a lead | soft delete exists for bookings/quotes; leads are not deletable today | **B** | `deletedAt` on Lead |
| 19 | **Roles & permissions UI** (granular) | Snapingo matrix exists; extend with new features (follow-ups, import, audit...) | **A** | none (code + RolePermission rows) |
| 20 | **Notifications**: centre, unread count, mark read | exists as a bell; add a full page + "mark all read" | **B** | none |
| 21 | **Realtime / push** (websocket, mobile push) | not on Vercel serverless; use polling (AutoRefresh already exists) | **C** | - |
| 22 | **Telephony**: Exotel click-to-call, call logs, recordings, dialer | needs a provider account + paid plan; separate phase if wanted | **B** | `CallLog` |
| 23 | **Attendance, leave, payroll, salary** (HR) | only if you want HR inside the CRM | **B** | several tables |
| 24 | **Video meeting** (Agora) | not for travel | **C** | - |
| 25 | **Mobile app (Expo)** | separate project; the bus/train/bike APIs are for your *customer* app, different thing | **B** | - |
| 26 | **MFA / password policy / session list / forgot-password** | forgot-password + 2-step for admins are good security add-ons | **B** | `PasswordReset`, MFA columns |
| 27 | **Multi-tenant / branches / RLS / ops (Docker, Caddy)** | Snapingo is one company on Vercel | **C** | - |
| 28 | Partners, colleges, courses, streams, study mode, student profile | education only | **C** | - |

Not read in depth yet: `documents`, `communication/mail`, `integrations`,
`recording`, `retention`, `preferences`, `devices`, `intake` (partly). They map
to items 22-26 above; I will read them before building any of those.

## 3. Travel-specific additions (not in AH, you asked for these)

| Item | Notes |
| --- | --- |
| Query-form APIs for **Bus, Train, Bike/Scooty rental** | same pattern as FLIGHT / HOTEL / CAB booking leads, for the mobile app. Needs the LeadSource enum change (see risk) and the field list from you |
| Super Admin portal | built (registry + `/super-admin`) |

## 4. Recommended order

1. **Follow-ups + reminders + queues** (items 1, 2, 13, 15) - biggest daily value.
2. **Status rules + intent + closure date + lead no + search** (3, 14, 6, 16).
3. **Bulk assign / transfer** (4) and **field history + audit log** (8, 9).
4. **Lead import** (5).
5. **Roles/permissions for the new features** (19) - done alongside each step above.
6. **Reports** (16, 17) and richer dashboards.
7. Later / decide: custom fields (10), assignment rules (11), multi phones (7), telephony (22), HR (23), forgot-password/MFA (26).

## 5. Rules for building any of it

- Additive only: new tables/columns with defaults. No rename/drop. Old website client keeps working.
- Each step ships with tests (the existing 292 stay green), then a Vercel preview on a **test DB**, then your OK for prod.
- New permission features are added to `StaffFeature` so Sales roles can be switched on/off from Staff Access.
- Every new sidebar entry goes in `src/lib/portals/registry.ts`.

## 6. Decisions I need from you

1. Approve the **A** items as the scope (or strike some).
2. Follow-up reminders need a scheduler: OK to use **Vercel Cron** (runs every minute on Pro; you are on Pro)?
3. Which **B** items do you want at all: custom fields, assignment rules, telephony, HR, forgot-password/MFA?
4. Test database for previews (a copy/branch of the Render DB).
