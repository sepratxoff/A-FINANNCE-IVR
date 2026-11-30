# Greenlite customer self-service preview

Spanish-first, bilingual mobile web preview with seven individual routes and `/qr-kit`. Run `npm install` and `npm run dev`; build with `npm run build`. Vercel rewrites are included for direct routes.

## Important: preview only

This is not a production financial service. No customer data is stored, applications and uploads are not sent, and no payment, SMS verification, carrier, magic-link, or database integration is configured. Demo account details are fictional and are explicitly marked. The office number and hours are supplied by the project specification and should be verified before launch. Do not enter real sensitive information.

GitHub stores source code, not a running database. Before launch, integrate a secure database, authenticated SMS/OTP and expiring magic links, a staff request workflow, private document storage with retention policies, and configurable carrier/loan payment adapters. Validate access control, privacy, and security before collecting customer data. The UI intentionally does not pretend that these services are connected.

## Public carrier directory and QR configuration

The FAQ can read only active carriers' names and claims numbers using Supabase's **publishable** key and RLS; no customer data or service-role key is exposed. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (an `sb_publishable_` key only), and `NEXT_PUBLIC_APP_URL` in the Vercel project and rebuild. Vite explicitly embeds only those three public values. Missing carrier configuration shows a friendly call-office fallback. QR codes use the configured HTTPS app origin; without it they use the current origin.

The remaining handoff—OTP, authenticated sessions, secure uploads and service requests, magic links, IVR and sync endpoints—is **not implemented**. This is a Vite SPA, not a Next.js application; a server-side layer, real SMS delivery, atomic rate limits and replay protection, authorization, tests, and a private staging environment are needed before production use. Do not configure development OTP bypass for real customer data.
