# Auth testing (Emergent-managed Clerk, web)

- Preview uses Clerk's development instance. The UI offers Google sign-in only. Clerk bot protection blocks headless sign-up/password login — expected, not a bug.
- Backend: create test users + session tokens with the Clerk Backend API using CLERK_SECRET_KEY read inside the script (env, else /app/backend/.env; never print it). Always send a `User-Agent` header to api.clerk.com. URL-encode `+` in email lookups.
  - POST /v1/users {email_address:[...], password:"Test-pass-12345!", skip_password_checks:true}
  - POST /v1/sessions {user_id}; POST /v1/sessions/{id}/tokens {expires_in_seconds:3600} → jwt → `Authorization: Bearer <jwt>`
  - Ready-made helper: /app/backend/tests/smoke_api.py (`token_for(email)`, `bapi(...)`).
- UI: POST /v1/sign_in_tokens {user_id, expires_in_seconds:1800} → ticket. Open <preview>/sign-in, wait for `window.Clerk?.loaded`, then in page JS:
  `const si = await window.Clerk.client.signIn.create({strategy:"ticket", ticket}); await window.Clerk.setActive({session: si.createdSessionId});`
  Do not pass `__clerk_ticket` in the URL.
- Verify: protected API → 401 without token, 200 with; user B cannot see user A's predictions (404); signed-in UI renders; sign-out returns to /sign-in.
