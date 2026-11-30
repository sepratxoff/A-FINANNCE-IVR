# Greenlite customer self-service preview

Spanish-first, bilingual mobile web preview with seven individual routes and `/qr-kit`. Run `npm install` and `npm run dev`; build with `npm run build`. Vercel rewrites are included for direct routes.

## Public fictional fixtures

The five demo profiles are in `public.greenlite_demo_accounts` in the current Greenlite Supabase project, deliberately readable by anonymous users. They are entirely fictional: **never insert real customer or personal information in this public table**. It is separate from the real customer tables, but it is in the same database, not a separate security boundary. Only when `NEXT_PUBLIC_DEMO_MODE=true`, choose “Use a test account” to select an account. The demo entry is disabled by default. The test profiles use the account views, including a fictional Allinsco assignment for Ana; Ana’s test account links to the public Alinsco website, not a policy-specific magic link or authenticated carrier account. No credentials or sample policy details are sent automatically. Demo actions do not send requests or process payments.

## Important: preview only

This is not a production financial service. No customer data is stored, applications and uploads are not sent, and no payment, SMS verification, carrier, magic-link, or database integration is configured. Demo account details are fictional and are explicitly marked. The office number and hours are supplied by the project specification and should be verified before launch. Do not enter real sensitive information.

GitHub stores source code, not a running database. Before launch, integrate a secure database, authenticated SMS/OTP and expiring magic links, a staff request workflow, private document storage with retention policies, and configurable carrier/loan payment adapters. Validate access control, privacy, and security before collecting customer data. The UI intentionally does not pretend that these services are connected.

## Public carrier directory and QR configuration

The FAQ can read only active carriers' names and claims numbers using Supabase's **publishable** key and RLS; no customer data or service-role key is exposed. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (an `sb_publishable_` key only), and `NEXT_PUBLIC_APP_URL` in the Vercel project and rebuild. Vite explicitly embeds only those three public values. Missing carrier configuration shows a friendly call-office fallback. QR codes use the configured HTTPS app origin; without it they use the current origin.

## Server integration status — not ready for production

A **disabled-by-default** Vercel Functions foundation implements HMAC-signed HttpOnly session cookies, session read/logout, bearer-protected IVR lookup and link creation, and atomic one-time magic-link consumption. `GREENLITE_ENABLE_CUSTOMER_API` must remain unset or `false` until the remaining work is completed and independently reviewed. These endpoints have mock-based tests (`npm test`) but have **not** been tested against live credentials or a Vercel deployment. The working-branch UI reads a valid session and displays account data, but has not been verified against a private staging deployment. Do not turn the API on for live customers.

A phone OTP UI and server implementation have been drafted behind separate disabled-by-default flags. They have only mock-based tests: the atomic OTP SQL migration has not been applied or concurrency-tested, and real SMS delivery has not been tested. The server refuses shared/ambiguous phone matches rather than choosing an account. A cross-IP/global abuse and SMS-spend protection layer is still required before enabling OTP. Authenticated service requests for policy changes, renewals and cards have been drafted behind disabled-by-default flags with mock tests, but the SQL migration, staff workflow and end-to-end behavior have not been tested in staging. Public loan applications, secure uploads and EZLynx synchronization are **not implemented**. Account screens use office contact as a fallback for requests and unavailable payment or card links. This is a Vite SPA, not a Next.js application. Use a private staging database and deployment, with atomic rate limits, replay protection, authorization and end-to-end tests before production use. Do not configure development OTP bypass for real customer data. Secrets must be set only on the server and never committed or added to a `NEXT_PUBLIC_` variable.


## IVR magic link handoff (not enabled for production)

The intended flow is: the trusted IVR receives a call, normalizes the caller number, and calls `POST /api/ivr/lookup-caller` with `{ "phone": "...", "zip": "..." }` (ZIP optional) and its server-only bearer secret. The Supabase RPC returns `match_status`: `unique`, `ambiguous_shared_phone`, `not_found`, or `invalid_phone`. Transfer ambiguous or unresolved callers to staff. A ZIP supplied by the caller may narrow a shared number, but a ZIP and caller ID alone are not strong identity verification. Never read the stored ZIP to the caller as a confirmation prompt. Once the IVR has established the correct recipient and applicant, it calls `POST /api/ivr/create-magic-link` with that `applicant_id`, `feature` (`home` or a route such as `pay-insurance`) and `language`. The response URL expires after 20 minutes by default. The IVR/SMS provider, **not this endpoint**, must deliver that URL to the intended number. A caller ID alone is not proof of identity: callers may spoof numbers, numbers may be shared or reassigned, and the lookup RPC can prioritize one match. Do not issue links based only on an ambiguous or unverified match.

Opening the link exchanges the one-time token for a secure cookie and redirects into Greenlite. The customer can then navigate to insurance and copy their policy number, ZIP and last name before opening the carrier website. No policy data or payment credentials are sent to the carrier automatically. The token is stored as a hash, and known prefetch requests are ignored, but link scanners that omit prefetch headers can still consume links. Treat links as bearer credentials: don't expose them in logs or forward them to others.

This flow has mock-based tests only; IVR recipient verification, actual SMS delivery, and end-to-end testing with an approved test account are still required before enabling live customer access.
