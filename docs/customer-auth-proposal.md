# Phone and last-name sign-in — draft, NOT ENABLED

## Live database status (read-only inspection)

The owner-supplied update reports that a revised rate-limit design was applied separately. Read-only inspection confirms `login_attempts` and `login_phone_locks` exist with RLS enabled and no anon/authenticated SELECT grant, and the three named rate-limit functions are executable by service_role but not anon or authenticated. This is not a complete security or concurrency audit. The SQL below is an older proposal, not the live definition; do not apply it. We did not apply a migration.

Review required: live completion counts failures without taking the per-phone advisory lock used by reservation. Concurrent completions can each observe fewer than five committed failures and fail to create the fixed lock. Pending attempts trigger reservation blocking but do not themselves start a fixed 15-minute lock. Blocked requests insert a row even after the IP limit is exceeded, so unbounded blocked traffic can grow the table. Validate and correct these issues through a separately reviewed migration before enabling login; also verify retention scheduling and trusted client IP.

**Do not merge or enable:** phone and last name are widely obtainable personal information, not proof of phone possession. This login would expose customer account details to someone who knows those details. Owner and security review are required before enabling even with rate limits. Magic-link wording is provisional and requires owner approval.

Read-only aggregate inspection of `applicant_phones` found 5,987 rows: 5,985 non-null E.164 values, all in +1 plus ten digits format; all 5,987 raw values contain only phone punctuation/digits. No customer values were retrieved. Existing `normalizePhone` accepts ten-digit US numbers and eleven-digit US numbers beginning with 1. A complete matcher must consider normalized raw values even when another row has an E.164 match, deduplicate applicants, compare accent-insensitive trimmed names and reject zero or multiple matching applicants. The helper implements these comparisons but remains unwired and has only been tested with mock data; its raw-format query still needs Preview verification against PostgREST.

## Proposed migration SQL — NOT APPLIED

This is an initial table proposal, **not a complete migration**: transaction-safe reservation/completion RPCs, retention, indexes under production load, and deployment tests must be designed and reviewed before it can enforce the requested limits. Do not apply this alone and do not turn on the login without those controls.

```sql
create table public.login_attempts (
  id bigint generated always as identity primary key,
  phone_hash text not null check (phone_hash ~ '^[0-9a-f]{64}$'),
  ip_hash text not null check (ip_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  outcome text not null check (outcome in ('pending', 'failure', 'success', 'locked'))
);
alter table public.login_attempts enable row level security;
revoke all on public.login_attempts from public, anon, authenticated;
revoke all on sequence public.login_attempts_id_seq from public, anon, authenticated;
create index login_attempts_phone_time on public.login_attempts (phone_hash, created_at desc);
create index login_attempts_ip_time on public.login_attempts (ip_hash, created_at desc);
```

Use domain-separated HMAC-SHA256 with a dedicated server-only secret. Do not log or store raw identifiers, inputs, applicant IDs, or session tokens. The IP must come from a verified trusted platform source; fail closed if unavailable. Reserve attempts atomically across instances (including concurrent requests) before matching; enforce 20 IP attempts/hour and a 15-minute lock starting on the fifth phone failure in 15 minutes. Locked attempts must not extend the phone lock unintentionally. Pending attempts must prevent concurrency bypass and recover safely from failures. Generic responses and similar timing must be verified; infrastructure errors must fail closed. RPCs must be service-role-only and RLS stay enabled. Choose and test a retention policy before rollout.

A future second-factor extension point belongs after the unique match and before session issuance; no provider implementation is part of this task. The existing signed session is HTTP-only, secure, SameSite=Lax and fixed at 30 minutes; existing logout clears it. The branch now contains the phone-and-last-name form and a server-side session-issuing route, but the route is disabled by default and must remain disabled until the rate-limit fixes and Preview tests are complete.

## Required configuration (names only)
Existing server: `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_COOKIE_SECRET`, `GREENLITE_ENABLE_CUSTOMER_API`. Proposed server-only: `LOGIN_ATTEMPT_HASH_SECRET` and `GREENLITE_ENABLE_PHONE_LOGIN` (default off). Do not change Production variables. Never expose secrets via `NEXT_PUBLIC_`.

## Rollback and validation
Before launch, test on an isolated Preview database only, with fake fixtures and a reliable trusted IP. Test limits, concurrency, lock expiry, raw-format and accented matching, timing, IVR regression, and seven signed-in features. Confirm proposed copy with the owner. Roll back by disabling the future phone-login flag, restoring the prior deployment, and separately reviewing removal or retention of the table and metadata; do not disrupt magic links. No migration was applied by this work; a revised rate-limit schema was applied separately as noted above.
