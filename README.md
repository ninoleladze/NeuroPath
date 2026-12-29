# NeuroPath

[![CI](https://github.com/ninoleladze/NeuroPath/actions/workflows/ci.yml/badge.svg)](https://github.com/ninoleladze/NeuroPath/actions/workflows/ci.yml)

NeuroPath is a full-stack brain-training and learning platform: an ASP.NET Core 10 Web API with an Angular 22 front end. Users work through training plans and cognitive exercises, take quizzes and courses, learn about brain regions and neurotransmitters, track their mood and progress, earn achievements and certificates, collect daily bonus rewards, and compete on per-game and per-quiz leaderboards and in weekly challenges.

## Live demo

| | URL |
|---|---|
| **Web app** (Angular) | <https://neuropath-2xn0.onrender.com> |
| **API docs** (Swagger) | <https://neuropath-api-hx2i.onrender.com/swagger> |
| Health check | <https://neuropath-api-hx2i.onrender.com/health/ready> |

> Hosted on Render's free plan: the API sleeps after 15 minutes without traffic, so the first request can take ~50 seconds. Sign up with a real e-mail address — accounts are verified by e-mail.

| Landing | Brain games | Brain areas |
|---|---|---|
| ![Landing page](docs/screenshots/landing.png) | ![Games hub](docs/screenshots/games.png) | ![Brain areas](docs/screenshots/brain-areas.png) |

| Games on a phone | Memory Match on a phone | Dark theme |
|---|---|---|
| <img src="docs/screenshots/mobile-games.png" alt="Games hub on a phone" width="260"> | <img src="docs/screenshots/mobile-game.jpg" alt="Memory Match on a phone" width="260"> | ![Landing page in dark theme](docs/screenshots/landing-dark.png) |

## Brain games

Sixteen short, timed games run in the browser and score the player automatically. Signed-in players get points and streak credit for every finished run, and guests can play without an account. The layout is built phone-first: the games hub shows two cards per row on a phone and three on desktop, and a running game takes over the screen. Most games get harder as you improve, and the keyboard works as well as touch.

| Game | Trains | What you do |
|---|---|---|
| Digit Span | Memory | Repeat a growing sequence of digits |
| Grid Recall | Memory | Remember which tiles lit up |
| Memory Match | Memory | Flip cards and find all the pairs |
| N-Back | Memory, attention | Press Match when a tile is where it was N steps ago (1-back up to 4-back) |
| Color Clash | Attention | Name the ink colour, not the word |
| Number Hunt | Attention, speed | Tap the numbers in order |
| Odd One Out | Attention | Find the one tile with a slightly different shade; the grid grows and the difference shrinks |
| Arrow Focus | Attention | Give the direction of the middle arrow while the arrows around it try to mislead you |
| Go / No-Go | Processing speed | Tap on a green circle, hold back on a red square; faster reactions score more |
| Same or Different | Processing speed | Decide whether two codes match, with look-alike characters such as 0 and D |
| Math Sprint | Processing speed | Solve arithmetic before the timer runs out |
| Which Is Bigger? | Logic | Pick the bigger number or sum; later levels mix +, − and × |
| Mini Sudoku | Logic | Solve 4×4 Sudoku puzzles |
| Word Scramble | Language | Unscramble the letters into a word |
| Word Link | Creativity | Find the one word that links three others (cottage · swiss · cake → cheese) |
| Emotion Match | Emotional intelligence | Name the feeling in a short everyday situation, then read other people's feelings from small clues |

Each game reports a score, accuracy and best streak. The client saves the result as an exercise log, and the API turns it into points and brain-area experience. Every game is an exercise in the database, matched to its game in the client by title, and the seeder adds missing ones on start-up.

## Quizzes

Six quizzes are built in and added by the seeder on start-up (8 questions each, with an explanation after every answer): **Brain Basics**, **Memory & Learning**, **Sleep and the Brain**, **Logic Puzzles**, **Quick Math** and **Word Power**. Admins and trainers can create more quizzes in the app. Existing quizzes are matched by title, so the seeder never overwrites a quiz someone edited.

## Leaderboards

The leaderboard page has four tabs, and every board can be filtered by week, month or all time:

- **Overall**: points earned in the period, with a podium for the top three.
- **Games**: a card for every game showing the current champion, their best score, the number of players and your own rank. Opening a card shows that game's full board: each player's best score, accuracy and number of runs.
- **Quizzes**: the same for every quiz, ranked by best result and then by the fastest time.
- **Streaks**: the longest current streaks and the longest streaks ever.

On a game or quiz board you see your own rank and who to beat to move up, even when you are outside the top 50. The result screen of every game and quiz links straight to its board. Players who turn off *Show on leaderboard* in their settings do not appear anywhere.

## Brain-area levels

Every exercise trains one or more brain areas (memory, attention, logic, language, processing speed, …). Finished runs give each area experience, and the dashboard shows a level and a progress bar towards the next level for each area. The first level-up takes 100 XP and each next level costs 50 XP more (100, 150, 200, …), so early levels come quickly and later ones take real training. Levels are calculated from XP, so a change to the curve applies to everyone at once.

## Bonus rewards

The bonus page gives players a reason to come back every day. All rewards are points, and the real odds are shown in the app:

| Reward | How it works |
|---|---|
| Daily spin | One free spin a day: 10–100 points, a 2× points boost for an hour, a streak freeze, or a 500-point jackpot (2%) |
| 7-day calendar | Claim a reward every day (20 → 250 points); missing a day starts the week over |
| Hot streak | Finish games within 10 minutes of each other to raise a multiplier from ×1.2 up to ×2 |
| Mystery chest | Every scored game opens a chest (Common, Rare, Epic or Legendary), up to 10 a day; at least every 10th chest is Epic or better |

Claims are atomic on the server, so double clicks or parallel requests cannot claim a reward twice.

## Architecture

```
Angular 22 SPA (Render Static Site)
        │  HTTPS + JWT (access token in memory, rotating refresh token)
        ▼
ASP.NET Core 10 Web API (Docker on Render, Frankfurt)
        │  EF Core 10 / Npgsql            │  MailKit (SMTP, port 2525)
        ▼                                 ▼
PostgreSQL (Neon, Frankfurt)           Brevo (transactional e-mail)
```

## Features

- **Learning**: course modules with lessons, articles, quizzes, daily tips and an FAQ
- **Brain knowledge base**: brain areas and regions, neurotransmitters and cognitive skills
- **Brain games**: sixteen timed, phone-friendly games (memory, attention, logic, language, speed, creativity, emotional intelligence) with automatic scoring and rising difficulty
- **Training**: exercises with hints and reviews, training plans, daily sessions and skill assessments
- **Progress**: brain-area levels and XP, progress snapshots, mood logs, an activity log and reports
- **Gamification**: points ledger, streaks, achievements, certificates, weekly individual and team challenges and a shop
- **Leaderboards**: overall points, a board for every game and quiz, champions, and current and longest streaks
- **Bonus rewards**: daily spin wheel, 7-day login calendar, hot-streak multiplier and mystery chests, with the odds shown
- **Social**: friends, teams, direct messages, comments, bookmarks and notifications
- **Support**: support tickets and feedback
- **Accounts**: registration with e-mail verification or with Google (a social sign-in creates the account on first use), password reset, refresh-token rotation and self-service account deletion. Facebook sign-in is built in but switched off in the client (`facebookLogin` in `neuropath-client/src/environments`) until the Meta app passes App Review, which requires a verified business

The full endpoint list with access rules is in [docs/API.md](docs/API.md).

## Tech stack

**Backend**
- .NET 10, ASP.NET Core Web API
- ASP.NET Core Identity with JWT access tokens and rotating refresh tokens
- EF Core 10 with PostgreSQL (Npgsql)
- FluentValidation, MailKit, Serilog, Swagger, rate limiting, health checks, background jobs
- xUnit, `WebApplicationFactory` and SQLite for tests

**Front end** ([neuropath-client](neuropath-client/README.md))
- Angular 22: standalone components, signals, `httpResource`, lazy-loaded routes
- Functional HTTP interceptor: bearer token, 401 → refresh → retry
- Reactive forms, responsive SCSS design system with light/dark theme

**Infrastructure**
- Docker, Render (Web Service + Static Site), Neon PostgreSQL, Brevo SMTP
- GitHub Actions: build and test the API, build the Docker image, build the Angular app

## Project structure

```
NeuroPath.API/     Program.cs, controllers, middleware, health checks, background jobs
NeuroPath.Core/    Domain models, DTOs, interfaces, services, validators, settings
NeuroPath.Data/    DbContext, entity configurations, migrations, seed data
NeuroPath.Tests/   Unit, HTTP, authorization-matrix and concurrency tests
neuropath-client/  Angular front end (core / layout / shared / features)
docs/              API reference, deployment guide, screenshots
```

Dependencies flow `API → Core`, `API → Data` and `Data → Core`. Core depends only on the `INeuroPathDbContext` abstraction.

## Running locally

Prerequisites: the .NET 10 SDK, a PostgreSQL database (local or a free [Neon](https://neon.tech) project) and Node.js 22+ for the front end.

1. Set the required secrets. They are intentionally empty in `appsettings.json`:

   ```bash
   dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=localhost;Database=neuropath;Username=postgres;Password=<password>" --project NeuroPath.API
   dotnet user-secrets set "JwtSettings:SecretKey" "<random value, at least 32 characters>" --project NeuroPath.API
   dotnet user-secrets set "Seed:AdminPassword" "<strong password>" --project NeuroPath.API
   dotnet user-secrets set "SmtpSettings:Username" "<smtp user>" --project NeuroPath.API
   dotnet user-secrets set "SmtpSettings:Password" "<smtp password>" --project NeuroPath.API
   ```

   To develop without SMTP, set `SmtpSettings:LogEmailsInsteadOfSending` to `true`. E-mails are then written to the log.

2. Run the API:

   ```bash
   dotnet run --project NeuroPath.API
   ```

   In Development, pending migrations are applied on startup, the admin account from `Seed:AdminEmail` is created, and Swagger is available at `/swagger`.

3. To apply migrations manually, or after adding one:

   ```bash
   dotnet ef database update --project NeuroPath.Data --startup-project NeuroPath.API
   ```

4. Run the front end (expects the API on `https://localhost:7054`, see `neuropath-client/src/environments`):

   ```bash
   cd neuropath-client
   npm install
   npm start
   ```

   Open <http://localhost:4200>.

## Running with Docker

The compose file starts PostgreSQL and the API, applies migrations and seeds the admin account.

```bash
cp .env.example .env
docker compose up --build
```

Fill in `.env` first:

| Variable | Required | Notes |
|---|---|---|
| `POSTGRES_PASSWORD` | yes | Password for the database user. Do not use `;`, because the value goes into the connection string |
| `JWT_SECRET_KEY` | yes | At least 32 random characters |
| `ADMIN_PASSWORD` | yes | Password for the seeded admin account |
| `ADMIN_EMAIL` | no | Defaults to `admin@neuropath.com` |
| `API_PORT` | no | Host port, defaults to `8080` |
| `CLIENT_BASE_URL` | no | Front-end origin for CORS and e-mail links |
| `SMTP_USERNAME`, `SMTP_PASSWORD` | no | Needed only when real e-mails are sent |
| `SMTP_LOG_ONLY` | no | Defaults to `true`, which logs e-mails instead of sending them |

The API listens on `http://localhost:8080`. The database, uploads, logs and data-protection keys are kept in named volumes. Behind a reverse proxy, add the proxy addresses to `ForwardedHeaders:KnownProxies` or `ForwardedHeaders:KnownNetworks` so client IPs and HTTPS are detected correctly. On a PaaS whose proxy IPs change (such as Render), set `ForwardedHeaders:TrustAllProxies` to `true` instead.

## Deployment

The live demo runs on Render's free plan — the API as a Docker web service, the Angular app as a static site — with Neon PostgreSQL and Brevo SMTP. Step-by-step instructions and the full list of environment variables are in [docs/DEPLOY-RENDER.md](docs/DEPLOY-RENDER.md).

## Configuration

| Section | Purpose |
|---|---|
| `ConnectionStrings:DefaultConnection` | PostgreSQL connection |
| `JwtSettings` | Signing key, issuer, audience and token lifetimes |
| `Seed` | Admin account and whether to apply migrations outside Development |
| `ClientApp` | Front-end URL and allowed CORS origins |
| `SmtpSettings` | Outgoing e-mail |
| `ExternalAuth` | Google client id and Facebook app id and secret for social sign-in, see [docs/SOCIAL-LOGIN.md](docs/SOCIAL-LOGIN.md) |
| `FileUploadSettings` | Upload folder, public path, size limits and allowed extensions |
| `RateLimitSettings` | Global, auth and upload rate limits |
| `Gamification` | Daily point cap, scored repeats per exercise and minimum exercise duration |
| `BackgroundJobs` | Maintenance interval, snapshots, token retention and streak reset |
| `ForwardedHeaders` | Trusted proxies and networks, or `TrustAllProxies` behind a PaaS load balancer |
| `Swagger:Enabled` | Serve Swagger outside Development |
| `CacheSettings` | Cache lifetimes for reference data |

Any value can be overridden with an environment variable that uses `__` as the separator, for example `JwtSettings__SecretKey`.

## Health checks

| Endpoint | Meaning |
|---|---|
| `GET /health` | Liveness: the process is up. It does not touch the database |
| `GET /health/ready` | Readiness: the database is reachable |

## Security

- Access tokens are checked against the user's security stamp, so logging out, changing the password, blocking a user or deleting an account invalidates existing tokens immediately.
- Refresh tokens are stored hashed and rotated on every use. Reusing an old token outside a short grace period is rejected.
- Login, registration and password-reset endpoints have their own rate limit. All other requests are limited per user or per IP.
- Responses carry `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` and `Cross-Origin-Opener-Policy`. API responses also get a strict `Content-Security-Policy` and `Cache-Control: no-store`.
- Uploaded files are checked by content signature as well as extension. They are stored under random names, and PDFs are served as attachments.

## Tests

```bash
dotnet test
```

Tests run against SQLite and need no database server. They cover services, validation, the HTTP pipeline, an authorization matrix over every endpoint, and concurrent requests such as parallel token refreshes, quiz submissions and achievement checks. Stop a running API before testing, because it locks the build output.

## Continuous integration

GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml)) restores, builds and tests the solution on every push and pull request to `main`, uploads the test results, builds the Docker image, and builds the Angular client. Render redeploys both services automatically on every push to `main`.
