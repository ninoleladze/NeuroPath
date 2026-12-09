# Deploying NeuroPath.API to Render (free plan)

The API runs as a Docker web service on Render; the database is PostgreSQL on Neon.
**Never commit secrets** — set them only in Render's *Environment* tab.

## 1. Create the web service

1. <https://dashboard.render.com> → **New +** → **Web Service** → connect GitHub → pick `NeuroPath`.
2. Settings:
   | Field | Value |
   |---|---|
   | Name | `neuropath-api` (becomes `https://neuropath-api.onrender.com`) |
   | Region | Frankfurt (EU Central) — same as Neon |
   | Branch | `main` |
   | Root Directory | *(empty)* |
   | Language / Runtime | **Docker** (uses `./Dockerfile`) |
   | Instance Type | **Free** |
3. **Advanced** → Health Check Path: `/health`. Auto-Deploy: *On Commit*.
4. Add the environment variables below, then **Create Web Service**.

## 2. Environment variables

| Key | Value |
|---|---|
| `PORT` | `8080` |
| `ConnectionStrings__DefaultConnection` | Neon connection string in Npgsql format, e.g. `Host=<ep-xxx-pooler>.eu-central-1.aws.neon.tech;Database=neondb;Username=<user>;Password=<password>;SSL Mode=Require` |
| `JwtSettings__SecretKey` | a **new** random value (see below) — not the one used locally |
| `Swagger__Enabled` | `true` |
| `Seed__AdminEmail` | admin e-mail |
| `Seed__AdminPassword` | strong admin password (8+ chars, upper, lower, digit, symbol) |
| `Seed__ApplyMigrations` | `true` |
| `ClientApp__BaseUrl` | front-end URL (used in e-mail links); `http://localhost:4200` until the client is deployed |
| `ClientApp__AllowedOrigins__0` | front-end URL (CORS), no trailing slash |
| `ClientApp__AllowedOrigins__1` | `http://localhost:4200` (optional, for local dev against the live API) |
| `ForwardedHeaders__TrustAllProxies` | `true` — Render's proxy sets `X-Forwarded-For/Proto` |
| `SmtpSettings__Host` | `smtp-relay.brevo.com` |
| `SmtpSettings__Port` | `2525` |
| `SmtpSettings__EnableSsl` | `true` (STARTTLS) |
| `SmtpSettings__Username` | Brevo SMTP login (looks like `xxxx@smtp-brevo.com`) |
| `SmtpSettings__Password` | Brevo SMTP key |
| `SmtpSettings__FromEmail` | a sender verified in Brevo |
| `SmtpSettings__FromName` | `NeuroPath` |
| `SmtpSettings__LogEmailsInsteadOfSending` | `false` (`true` = only log e-mails) |

Generate a JWT secret in PowerShell:

```powershell
$b = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
```

## 3. Brevo (e-mail)

Render's free plan blocks outbound SMTP on 25/465/587, so Brevo is used on port **2525**.

1. Sign up at <https://www.brevo.com> (free: 300 e-mails/day).
2. **Senders, Domains & Dedicated IPs → Senders** → add and verify the sender address used in `FromEmail`.
3. **SMTP & API → SMTP** → *Generate a new SMTP key*. Login = `SmtpSettings__Username`, key = `SmtpSettings__Password`.

No code changes are needed — `EmailService` uses MailKit with STARTTLS on whatever host/port is configured.

## 4. Verify

- `https://<service>.onrender.com/health` → `Healthy`
- `https://<service>.onrender.com/health/ready` → `Healthy` (database reachable)
- `https://<service>.onrender.com/swagger`
- `https://<service>.onrender.com/api/brain-areas`

## 5. Front end (Render Static Site)

1. Make sure `neuropath-client/src/environments/environment.ts` has the API URL (`https://neuropath-api-hx2i.onrender.com` — Render may add a suffix to the name), commit and push.
2. **New +** → **Static Site** → same repo.
   | Field | Value |
   |---|---|
   | Name | `neuropath` (becomes `https://neuropath.onrender.com`) |
   | Branch | `main` |
   | Root Directory | `neuropath-client` |
   | Build Command | `npm ci && npm run build` |
   | Publish Directory | `dist/neuropath-client/browser` |
3. **Redirects/Rewrites** → add rule: Source `/*`, Destination `/index.html`, Action **Rewrite** (needed for Angular routes like `/dashboard` on refresh).
4. After the first deploy, on the **API** service set
   `ClientApp__BaseUrl` and `ClientApp__AllowedOrigins__0` to the static site URL (no trailing slash) and save — the API redeploys.

Static sites never sleep; only the API has cold starts.

## Production notes

- **Cold starts:** free instances sleep after ~15 min without traffic; the first request then takes ~30–60 s.
- **Uploads are temporary:** the container disk is wiped on every deploy/restart, so avatars and other files in `wwwroot/uploads` disappear. Fine for a demo; for real use move them to object storage (e.g. Cloudinary, Supabase Storage).
- **Data-protection keys** are kept in the container too, so e-mail verification / password-reset links issued before a restart stop working after it.
- **MaintenanceWorker** only runs while the instance is awake (first run ~30 s after start-up, then hourly), so jobs run less often on a sleeping free instance.
- **Logs:** read them in Render's *Logs* tab (console sink); the `logs/` files are temporary.
- **Rate limiting** keys on the real client IP thanks to `ForwardedHeaders__TrustAllProxies=true`; without it every visitor would share the proxy's IP and the auth limit (10 requests / 5 min).
