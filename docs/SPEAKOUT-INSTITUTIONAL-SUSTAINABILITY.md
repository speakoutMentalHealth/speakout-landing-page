# SpeakOut Institutional Sustainability — operating and financial model
**Planning framework — 22 December 2026.** This is a budgeting method, not a vendor quotation, funding commitment, legal or tax conclusion. Obtain local estimates, current platform fees and board approval before spending. Use NGN as operating-budget currency, record any USD obligations separately, with exchange rate and date at approval.

## Accountability and governance
The institution should own its domain, official contact/recovery email, GitHub organization/repositories, Firebase/Cloudflare accounts and signing assets. Allocate named owners for product/engineering, programme/education, safeguarding and clinical referrals, data protection, finance/fundraising, media/editorial and operations. Establish change approval, organization-controlled access, separation of duties, vendor agreements, financial reconciliation, audit logs and staff/volunteer onboarding. No personal accounts should be the sole recovery or signing authority. Confirm organization's current legal status and platform enrollment eligibility; verify D-U-N-S and fee-waiver eligibility directly before registration.

## Budget ledger — keep the streams separate
| Stream | One-time/build | Recurring/operations | Cost driver |
|---|---|---|---|
| Shared backend & data | API/rule testing, staging, identity integrations, migrations only if needed | hosting, database, monitoring, storage/egress, backups | usage and security requirements |
| Android product | native UI/integration, device QA, release signing and readiness | Android OS/SDK updates, QA, support, security patches | Android person-days and device testing |
| iOS product | native UI/integration, Xcode builds, iPhone/iPad QA, release readiness | Apple OS/SDK updates, Mac build capacity, support and security patches | iOS person-days and build environment |
| Web product | maintain responsive browser/institutional access, shared contracts and regression QA | browser support, domain, hosting and maintenance | web person-days and hosting |
| Immersive/3D | conceptual scene design, asset review, native 3D prototype | asset maintenance, performance/compatibility upgrades, optional streaming | scene and device complexity |
| Institutional operations | governance/policies, partner onboarding, training setup | staff, programmes, editorial, safeguarding, participant support, auditing | FTE, programme reach and service capacity |
| Physical project | survey, professional design, land (separately authorized), construction and commissioning | facilities staffing, utilities, repairs, insurance, security | verified professional site and cost plans |
| Publishing only | Google Play registration, Apple membership sign-up if applicable | Apple membership renewal where applicable | current official platform fees, local charges and waiver review |

Treat the publisher fee figures in the project brief ($25 Google Play registration and $99/year Apple membership) as planning inputs only, not verified December 2026 quotes or app development cost. Verify current country/account-specific terms and nonprofit fee waiver eligibility before any payment. No fee was incurred as part of this implementation.

## Model formulas
- Platform development cost = sum of shared-backend + Android + iOS + web + 3D work package costs. Work-package labor = approved person-days × fully loaded day rate by role; include tools, QA devices, Mac build environment, security/accessibility reviews and contingency separately.
- Monthly digital run rate = allocated shared infrastructure + each client maintenance/support + content operations + safeguarding + monitoring + tool costs.
- Annual digital budget = approved development one-time work + (monthly run rate × 12) + annual publisher obligations + approved contingency.
- Physical CAPEX is separate (survey/design, land, infrastructure, construction, fit-out and commissioning); obtain a site-specific cost plan from qualified professionals. Physical OPEX includes utilities, equipment lifecycle, staffing, safety and maintenance.
- Programme delivery budget = personnel + travel + approved content/resources + venues + safeguarding + evaluation. Funds restricted by donor intent are tracked and reconciled separately.
- Cash-flow forecast records opening cash, pledged versus received funds, restricted/unrestricted funds, vetted expenses and outstanding commitments. No claim of donations, sponsorship or cash is made without verified records.

Start with a bottom-up stage-0/1 estimate: device test time, test accounts, shared API engineering, two native QA tracks, web regression and security review. Collect cost owner, quantity, unit rate, currency, one-time/recurring, month, source/date, approval status and variance for every line. Re-estimate at each delivery gate; do not treat a framework's shared code as zero platform-specific cost.

## Fundraising and impact
Potential streams include organizational grants, institutional partnerships, ethical sponsorships, approved donations and permitted paid learning; evaluate eligibility, restrictions, conflicts, affordability and platform policies with accountable owners. Never claim fundraising or payment functionality before reconciliation and approval are tested.

The personal SpeakOut Passport shows approved course/certificate/volunteering records and future opt-in sharing. A separate organizational Impact Passport should use consent-governed aggregated outputs and outcomes across prevention, intervention and recovery (e.g. reach, completed programme participation, aggregated follow-up outcomes where lawful and appropriate). Define baseline and denominator; report missing data and avoid false causality. Limit collection, segregate confidential wellbeing, welfare and child records, suppress small groups when re-identification is possible, and never rank people by mental health. Release only reviewed aggregate reports.

## Approval gates
Board/product owner approves the architecture and cost plan; privacy/safeguarding owners approve handling and retention; finance approves spend and payment flows; technical owner records testing and release evidence; physical project uses external licensed professionals and its own procurement approvals. No app store release, subscription purchase or physical expenditure is included in this development PR.
