# DRH v11.15 — Discord join requests

Base: v11.14 plus the subsequently delivered background-band styles.css. No change to championship calculations, existing Race Director exports or Design Method.

1. Discord: verify fpv=alerts (1557020826602315878) is private and only authorized Admins have access. Under channel Settings > Integrations > Webhooks, reuse an existing webhook for this exact channel or create a dedicated one named Race Director. Copy URL privately.
2. Cloudflare dashboard > Turnstile > Add widget, Managed mode. Add the exact Vercel Preview hostname(s) and eventual production hostname. Copy public Site Key and private Secret Key.
3. Vercel project > Settings > Environment Variables (Preview first):
   - TURNSTILE_SITE_KEY = public key
   - TURNSTILE_SECRET_KEY = private key
   - DRH_JOIN_WEBHOOK_URL = Discord webhook URL (must belong to the exact channel above)
   - DRH_JOIN_HOSTNAMES = comma-separated allowed hostnames, no https:// or trailing slash
   Do not commit any credentials to GitHub or paste them in chat. Redeploy after setting variables.
4. Upload files preserving api/join-request.js path. Vercel must support Node serverless functions (not a static-only export). Test from the configured HTTPS preview domain. No external service credentials are included here.
5. Open ΠΩΣ ΣΥΜΜΕΤΕΧΩ, enter your own Discord username, complete Turnstile, send. Confirm message in the private channel. Admin replies APPROVED or REJECTED and manually contacts the requester; send invite only after approval. No automated invitations, no public feed, no automatic approval buttons. Username alone does not verify ownership or guarantee DM delivery. Avoid mentioning or posting usernames publicly.
6. Production: verify private channel permissions, real CAPTCHA, mobile keyboard/focus, real delivery, and configure Vercel firewall rate limiting for POST /api/join-request if available before public launch. No durable deduplication or rate limiter included; CAPTCHA tokens are verified once by Cloudflare. Do not retry after an ambiguous network error without checking channel for duplicates.

Local checks: node --check app.js, join-request.js, api/join-request.js; node --test tests/join-request.test.cjs (mocked network). Real Discord, Turnstile, browser and Vercel tests are pending. Existing official participation steps still depend on the Race Director export. The first step is the website's administrative request workflow, not an independent racing rule.
