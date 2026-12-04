# Assessment delivery deployment controls

The public school preparation and practice pages do not depend on official assessment activation. The live error originates from the Worker gate, not from a missing HTML page.

- Production repository defaults remain false. The isolated staging Worker configuration declares both flags true for synthetic pilot validation; this is not evidence staging has been deployed.
- Complete the supervised school pilot acceptance in docs/SPEAKOUT-TALENT-DISCOVERY-PILOT.md, including approved schools, roster, age/permission, invigilators, admission, question forms and security tests.
- In GitHub Actions production environment variables, set SPEAKOUT_EXAMS_ENABLED=true and SPEAKOUT_TALENT_ENABLED=true only when authorized to activate verified delivery. Missing variables mean false; Talent cannot be enabled independently of Exams.
- Run the existing Deploy Platform API workflow on main, with the existing authorized Cloudflare secrets. Never paste secrets into a chat. Confirm actual deploy step, not merely a successful skipped job.
- Verify GET /v1/public/assessment-availability against the production Worker; this is a non-sensitive switch check, not proof that any student is eligible. Verify authenticated approved school journeys and denial for unrelated schools with synthetic data.
- If rollback is necessary set both variables false and redeploy. Existing records and authorization rules are not modified by this change. Public practice remains available.
