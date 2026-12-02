# Phone and last-name sign-in — production configuration

The owner approved and enabled phone-and-last-name login for Production. It matches the configured Supabase project's `applicant_phones` and `applicants` tables, not a test-only table or ID. Exactly one applicant must match. No SMS or code is used. The existing GHL IVR and magic-link routes are unchanged. Phone and surname are not proof of phone possession; anyone who knows them may gain access.

## Rate-limit status
- [x] Owner reports concurrent behavior tested. No independent test results or detailed cases were provided to the agent.
- Owner-approved `complete_login_attempt` SQL was applied to the live database; a read-only check confirmed the per-phone advisory lock and service-role-only execute permission.
- Remaining validation: fixed-expiry and IP-limit behavior, actual PostgREST raw-phone matching, and all seven feature journeys have not been independently verified by the agent. Blocked requests also add rows after the IP limit, which can grow the table. No further database changes without prior SQL review and approval.

The server calls `reserve_login_attempt` before matching, then `complete_login_attempt`, with domain-separated HMAC-SHA256 identifiers. It returns the same generic message for a mismatch or blocked request. Vercel's `x-real-ip` is used only on Vercel; a proxy or alternate hosting requires a trusted-IP review. A minimum response duration reduces obvious timing differences but is not a guarantee of indistinguishable timing. No raw identifiers or applicant data are intentionally logged.

## Configuration and rollback
The code defaults `GREENLITE_ENABLE_PHONE_LOGIN` to off; the owner authorized enabling it in Production. Server-only `LOGIN_ATTEMPT_HASH_SECRET` must be at least 32 bytes; existing `SESSION_COOKIE_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, and `GREENLITE_ENABLE_CUSTOMER_API` are also required. Never expose secrets in `NEXT_PUBLIC_` variables. Roll back by turning the flag off and redeploying; retain the existing magic-link system and old, disabled OTP implementation.
