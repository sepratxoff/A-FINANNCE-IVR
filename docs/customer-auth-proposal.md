# Phone and last-name sign-in — disabled pending approval

The login uses only phone and last name, no SMS or code. The existing GHL IVR and magic-link routes are unchanged. Phone and surname are not proof of phone possession; anyone who knows them may gain access. Review this risk before activation.

## Database
The owner reports the rate-limit tables and RPCs have already been applied. Read-only inspection confirmed RLS on `login_attempts` and `login_phone_locks`, no anonymous or authenticated SELECT grant, and the three named functions restricted to service role. No schema migration is included or applied by this PR. The live `complete_login_attempt` does not take the per-phone advisory lock used by reservation, so concurrent completions may miss a fixed lock; pending attempts block reservations but do not start a fixed lock. Blocked requests also add rows after the IP limit, which can grow the table. These are review findings, not a completed concurrency test. Do not enable the feature until the requested real-database tests and any reviewed remediation are complete. No database changes without prior SQL review and approval.

The server calls `reserve_login_attempt` before matching, then `complete_login_attempt`, with domain-separated HMAC-SHA256 identifiers. It returns the same generic message for a mismatch or blocked request. Vercel's `x-real-ip` is used only on Vercel; a proxy or alternate hosting requires a trusted-IP review. A minimum response duration reduces obvious timing differences but is not a guarantee of indistinguishable timing. No raw identifiers or applicant data are intentionally logged.

## Configuration and rollback
`GREENLITE_ENABLE_PHONE_LOGIN` defaults off and must not be enabled without owner approval. Server-only `LOGIN_ATTEMPT_HASH_SECRET` must be at least 32 bytes; existing `SESSION_COOKIE_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, and `GREENLITE_ENABLE_CUSTOMER_API` are also required. Never expose secrets in `NEXT_PUBLIC_` variables. Roll back by leaving the flag off and reverting the deployment if necessary; retain the existing magic-link system and old, disabled OTP implementation.

Before enabling, complete concurrent reservation/completion and fixed-expiry checks on authorized test data, verify the IP limit and blocked-attempt accounting, raw-phone matching through PostgREST, Vercel IP trust, and all seven portal flows. User-reported Preview testing has not been independently verified against these specific cases.
