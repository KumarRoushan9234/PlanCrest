# Security

Please don't open a public issue for a security problem. Use **Report a vulnerability** on the repository's [Security tab](https://github.com/KumarRoushan9234/PlanCrest/security), with the steps to reproduce it and what an attacker could do.

Fixes go to the latest version on `main`.

## How it's built

- Passwords are hashed with bcrypt. Sessions are signed tokens in `httpOnly` cookies, and changing your password ends the others.
- Every request is authorised on the server, per workspace, project and object (`server/middlewares/permissions.js`, `resourceAccess.js`).
- Requests that change data are refused from origins you haven't allowed.
- Sign-in, email and AI routes are rate limited.
- Integration tokens are encrypted at rest with `ENCRYPTION_KEY`. Jira and webhook addresses can't point at private networks.
