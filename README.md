# Greenlite customer self-service

Spanish-first, bilingual, mobile web experience for Greenlite customers in Marshall, Texas. The app is built with Vite/React and Vercel Functions. Run locally with `npm install` and `npm run dev`; verify with `npm test` and `npm run build`.

## Customer experience

- Spanish is the default, with English available at any time. Forms use short, plain-language steps and phone-friendly controls.
- Existing customer sign-in behavior is preserved: the current web phone-and-last-name flow and IVR magic-link handoff are not replaced or reorganized here. SMS OTP has separate, disabled-by-default code and flags; it is not inserted into the current login screen, and Twilio is not configured.
- Payment pages show copyable policy details and safe, HTTPS-only insurer or loan payment links, with a call/help fallback. Greenlite does not collect payment credentials. Renewal requests are requests for agent review, not approvals or policy changes.
- The branch adds policy-change, loan-renewal, insurance-card request tracking, and a separate callback-ticket flow with a preferred time window; “Call now” remains a direct phone link. Those customer actions require the OTP-verified session and stay disabled until OTP/Twilio and staging are ready. They do not change the existing login choices, and a callback request is not a confirmed appointment.
- If later enabled, request text updates are opt-in per request, limited to reference/status messages, and support `STOP`. The in-app status view is separate from SMS delivery.
- There is no insurer-site preflight/checklist. The payment action remains on the payment page; it opens the carrier's verified HTTPS destination directly.

## Low-bandwidth and offline behavior

A locally bundled variable font, compact application bundle, installable web manifest, and service worker cache the public app shell and static assets (up to 80). The service worker never caches `/api`, sessions, customer account responses, queue data, or request submissions. The cached app keeps navigation, public help, and contact options visible when reception drops; a clear banner explains the connection state. Account data and transactions are not available offline, and forms are not queued locally or reported as sent. Retry after reconnecting. The English and Spanish offline fallback pages provide call/WhatsApp links.

## Feature flags and security

All customer and staff integrations default to **off**. A `NEXT_PUBLIC_*` flag only changes what the browser displays; it is not authorization. Keep the matching server flags off until the full flow has passed private-staging review. Never expose server secrets as `NEXT_PUBLIC_*` or commit them.

| Purpose | Server flag | Browser display flag |
| --- | --- | --- |
| Customer API/session | `GREENLITE_ENABLE_CUSTOMER_API` | — |
| Phone OTP | `GREENLITE_ENABLE_PHONE_OTP` | `NEXT_PUBLIC_PHONE_OTP_ENABLED` |
| Customer requests | `GREENLITE_ENABLE_SERVICE_REQUESTS` | `NEXT_PUBLIC_SERVICE_REQUESTS_ENABLED` |
| Staff queue | `GREENLITE_ENABLE_STAFF_QUEUE` | — |
| Transactional request texts | `GREENLITE_ENABLE_NOTIFICATIONS` | `NEXT_PUBLIC_NOTIFICATIONS_ENABLED` |
| Fictional demo accounts | — | `NEXT_PUBLIC_DEMO_MODE` |

`GREENLITE_ENABLE_PHONE_LOGIN` and `/api/auth/phone-login` retain their existing behavior; this work does not disable the current web sign-in. The session endpoint also continues to accept existing IVR magic-link sessions. OTP has separate flags and remains off; no login restructuring is active.

### OTP requirements

SMS OTP is a future, separate login addition—not the current sign-in flow. Its UI/API flags remain false, Twilio is not configured, and no OTP sign-in is active. Do not enable it until the OTP and rate-limit SQL drafts, Twilio delivery, private staging, per-phone/IP limits, daily SMS budget, and session behavior have been reviewed and tested. The existing phone-and-last-name and IVR magic-link paths remain as they are. The server-side OTP implementation is only a disabled draft; tests and a build do not mean SMS delivery is ready.

### Service request queue and notifications

The new customer request/callback APIs require an OTP-verified signed cookie and ignore browser-supplied identity. Existing sign-in sessions remain valid for account access, but are not marked OTP-verified; therefore leave the request and callback feature flags off until the OTP addition is staged and approved. `/staff/requests` is an invite-only support desk backed by Supabase Auth: each staff member has a separate account and must also be active in the private `staff_members` allowlist. There is no public staff sign-up or shared queue password. Staff sessions use a dedicated HttpOnly cookie and the server checks the active allowlist on each request. The queue combines service requests and callback tickets, shows only the relevant account context and verified contact, and supports assignment, priority, status, private notes, and an activity trail. `STAFF_SESSION_SECRET` is server-only and must be at least 32 bytes. `/staff/demo` is a separate, public UI preview with fictional sample records; its actions stay in browser state, do not call staff APIs, and reset when leaving or refreshing. Never put real customer data in the demo. See `docs/staff-support-workflow.md` for account provisioning and access controls.

`GREENLITE_ENABLE_NOTIFICATIONS` also requires Twilio settings. Customers explicitly opt into texts on each form. Staff SMS alerts are optional and require the server-only `GREENLITE_STAFF_NOTIFICATION_PHONE`. The database outbox leases work, retries transient failures, limits attempts, and expires stale messages. New request/status actions attempt delivery immediately; the protected `GET /api/cron/process-notifications` endpoint is available for an external/Vercel scheduler to retry failures and must use `Authorization: Bearer $CRON_SECRET`. No scheduler has been configured in this repository.

## Database and staging status

`supabase/migrations/20261130_phone_otp_atomic.sql`, `20261130_phone_otp_rate_limits.sql`, `20261130_service_requests_atomic.sql`, `20261130_service_request_queue_and_notifications.sql`, and `20261130_staff_support_tickets.sql` are **local, unvalidated migration drafts**. They have not been applied or concurrency-tested against a private staging database in this work. Review their role grants, constraints, retention, and RPC behavior before applying them. The returned Supabase migration history did not list the local OTP or initial request drafts, so their deployment state is not assumed. This branch work did not change live deployment flags or customer login settings, and no real SMS was sent.

Before launch, use a private staging database and deployment with fictional/test data and an approved test phone. Apply and inspect migrations, verify OTP uniqueness/rate limits and cookie gating, test request creation/queue/status transitions and opt-in notifications, confirm offline behavior, and run end-to-end checks. Verify provider costs, user consent/STOP handling, staff access controls, data retention, and payment destinations. Do not enable customer features in Production until these checks and independent security/privacy review are complete.

## Public demo data and carrier directory

`public.greenlite_demo_accounts` contains fictional profiles only; never put customer information there. It is separate from private customer tables but is in the same Supabase project. Demo actions do not send requests or process payments. The FAQ's public carrier directory uses a Supabase **publishable** key and RLS; it must not use a secret/service-role key. Vite embeds only explicitly public Supabase values.

Public loan applications, secure uploads, and EZLynx synchronization are not implemented. Verify the listed office details and contact number before launch.

## IVR and magic links

The trusted IVR lookup and link-creation endpoints remain separate from web authentication. Caller ID/ZIP alone is not strong identity proof; never send a link for an ambiguous match. Magic links remain the existing bearer handoff login and are not changed by this work. The future OTP check is not inserted into that handoff. New callback/request APIs require an OTP-marked session and stay disabled until the OTP addition is ready; this does not block the existing login paths.
