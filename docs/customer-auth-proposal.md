# Customer authentication and staff-support design

> **Current status:** The existing web phone-and-last-name sign-in and IVR magic-link handoff are preserved. SMS OTP is not active in the current login screen; Twilio has not been configured. OTP code and flags are separate, disabled-by-default work for a later additive login option.

## Current-login guardrail

- Do not replace, reorder, or disable the existing customer sign-in choices as part of the staff-support or self-service changes.
- Keep the current phone-login feature flag and IVR magic-link session behavior as deployed. Do not change production settings without approval.
- The current account session continues to work for existing account access. New request and callback APIs require an OTP-marked session and must remain disabled until OTP is deliberately introduced and staged; do not weaken that check just to make the new APIs work with an unverified session.

## Future SMS OTP addition

When Twilio and private staging are ready, add OTP as a separate option alongside the existing login methods. Do not make it a prerequisite for the existing paths unless that migration is explicitly agreed and tested.

- Normalize U.S. phone numbers and resolve them to exactly one applicant. Ambiguous matches fail closed.
- Issue short-lived, rate-limited codes through a server-side provider only. Use a generic response so account existence is not disclosed.
- Bind challenges to the phone, trusted source IP, and a server-only secret; store only hashes and enforce per-phone, per-IP, and operator-set daily SMS limits.
- Mark a session as phone-verified only after successful code verification. Preserve the current signed-session format and expiry expectations for existing login methods.
- Test code delivery, retries, wrong codes, expiry, shared numbers, provider failures, and all existing login paths before enabling the OTP option.

## Staff support

Staff support is a separate, invite-only system, not customer registration. Each named staff member has an individual Supabase Auth account and a matching active row in the private `staff_members` allowlist. There is no public staff self-sign-up or shared login; deactivating one allowlist row removes that person's access. Staff sessions use their own server-only signing secret and secure cookie, and each API request rechecks that the member is active.

Customers can call the office directly through the `tel:` link or, when the verified-session feature is enabled, create a separate callback-request ticket with a preferred window. The callback number and applicant are derived server-side from the OTP-verified session, not browser fields. Tickets keep the route/reason, relevant policy or selected active loan context, verified contact, customer note, and callback preference. Staff can set status, priority, and assignment and add private notes.

## Secrets and operational readiness

Never expose Supabase service-role keys, OTP secrets, customer/staff session signing secrets, or Twilio credentials through browser variables. Keep integrations disabled until the migrations, role grants, provider behavior, data retention, and incident procedures have been reviewed in private staging. A passing test suite or production bundle is not production readiness.

Current implementation details and the locally drafted migrations are documented in the repository README and `docs/staff-support-workflow.md`. The migrations are not claimed as applied or production-validated.
