# Staff support desk

## Customer callback flow

The existing phone-and-last-name web login and IVR magic-link handoff remain unchanged. Callback/request APIs require an OTP-verified session, so keep their flags off until Twilio and the OTP flow have been reviewed in staging. This preserves current sign-in and account access without treating an unverified session as proof of the callback number.

When that feature is enabled, **Request a call back** opens a short form for a preferred morning, afternoon, or no-preference window and an optional message. Sending it creates a private ticket. The existing **Call now** link still opens the phone dialer and does not silently create a ticket. A requested window is a preference, not a booked appointment; staff must confirm availability. The ticket records the page where the request began and relevant account context. The callback number and applicant are derived on the server from the OTP-verified session, never from browser-supplied identity fields. Supplied policy/loan references are checked against that applicant before being stored.

Ordinary policy-change, renewal, and insurance-card requests also create a staff-facing ticket while retaining their customer-visible request/reference and status. The staff desk shows the customer's name and verified phone, the originating section, the related policy/loan context, the customer's reason, and the status. It does not load full account balances or unrelated account history.

## Staff access model

Staff sign in individually with invitation-only Supabase Auth email/password accounts. Public registration is not implemented. A successful Supabase Auth login alone is insufficient: the Auth user's UUID must also have an active row in the private `public.staff_members` allowlist. Staff passwords are handled by Supabase Auth; the portal does not store them. The server exchanges credentials over HTTPS and issues its own eight-hour `HttpOnly; Secure; SameSite=Strict` cookie. The server checks the allowlist on each staff API request, so setting `is_active=false` revokes access without waiting for the cookie to expire.

Provisioning (after staging migrations are reviewed and applied):

1. In the Supabase Dashboard, invite the person's individual email through **Authentication → Users** and have them set their own password using the invitation flow.
2. Copy their Auth user UUID and add an allowlist row through the SQL editor:

   ```sql
   insert into public.staff_members (auth_user_id, display_name, role)
   values ('<auth-user-uuid>', 'Staff display name', 'staff');
   ```

3. To suspend a staff member, set `is_active = false` for their row. Do not share accounts. Disable users rather than deleting them so ticket-note attribution and the audit history remain intact.

`role` is currently an identity label (`staff` or `manager`), not a permission split: all active staff may see and manage the same queue. Individual roles/assignment scopes should be designed before exposing sensitive fields to a broader group.

## Queue controls and private information

The `/staff/requests` desk combines service-request and callback tickets. Staff can filter by status/type/assignment, search recent tickets, assign an active staff member, set priority, update status, add private internal notes, and review recent activity. Status, priority, assignment, and notes are written through server-only RPCs with staff identity; customer-facing request status remains synchronized for service requests. Notes never appear in the customer inbox or SMS. The queue is private and uncached; the service worker bypasses `/api` responses.

The first callback form records a requested time window but does not integrate with a calendar or guarantee a slot. Do not represent it as an appointment. Customers are warned not to put Social Security, payment-card, or bank-account numbers in their note. Staff should keep notes concise and relevant and should not copy unnecessary financial information into them.

## Public demo preview

The home-page **Staff** button opens `/staff/requests`, where real staff access remains behind the invitation-only sign-in and server-side allowlist checks. A separate **View demo with fictional data** option opens `/staff/demo` without requiring login. This preview is intentionally public and contains only hard-coded fictional sample tickets and reserved fictional phone numbers. Filters, assignments, status/priority changes, and notes are simulated in browser state; the demo makes no staff API requests and changes reset when leaving or refreshing. Never add real customer information to this page or its fixtures. It is a UI preview, not access to the live staff queue.

## Required configuration and release gate

- Keep `GREENLITE_ENABLE_CUSTOMER_API`, `GREENLITE_ENABLE_SERVICE_REQUESTS`, and `GREENLITE_ENABLE_STAFF_QUEUE` false until private-staging review and end-to-end validation are complete. Browser flags only control presentation and are not access control.
- Set server-only `STAFF_SESSION_SECRET` to a high-entropy random value of at least 32 bytes. Do not expose it through a `NEXT_PUBLIC_*` variable.
- Staff sign-in also requires the existing server-side Supabase service-role key for private allowlist/ticket reads and the Supabase Auth URL plus publishable key for password verification. The service-role key must never be sent to the browser.
- Apply `20261130_staff_support_tickets.sql` only after the request-queue migration has been reviewed and applied in a private staging database. The staff/ticket migration has not been applied or tested against a live or staging database in this work.
- Before enabling access, test invitations, wrong-password handling, inactive-user revocation, cookie expiry/logout, cross-origin write rejection, callback identity/context validation, assignment/status transitions, audit history, internal-note privacy, and data retention with fictional customer accounts. Review Supabase Auth email confirmation, password reset, MFA, rate limits, and recovery procedures before launch.

No staff invitation was created, no migration was applied, and no customer/staff feature flag was enabled during implementation.
