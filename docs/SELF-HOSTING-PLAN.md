# Self-hosting plan

**Goal.** Anyone can deploy PlanCrest with one command or one button, create the owner in the browser, choose which features their team gets, add people, and change all of it later without touching a file.

## Status on 25 December 2026

| Phase | Built | Still open |
| --- | --- | --- |
| 1. A clean install | One image, compose file with HTTPS, setup screen, files on disk, clean-install CI job | The image has not been built with Docker on the author's computer |
| 2. Admin controls | People, features, join rules, services with tests, one-click demo sign-in | |
| 3. Safe to rely on | Backup, restore, update steps, dependency audit clean, image publishing on version tags | Database migrations, reminders stored in the database |
| 4. One-button deploys | Railway config and steps | Railway template button, hosted demo, Vercel |
| 5. Jira and Slack | CSV import, chat message to task, live boards, message search | Custom statuses, sprints, manual order, bulk edit, saved filters, Slack import, phone notifications |

The rest of this page is the original plan.

## Where it stands today

Checked on 25 December 2026 by running a clean production install with no optional services.

| Finding | Effect |
| --- | --- |
| Sign-up needs an emailed code, and there is no other way in | Without email set up, **nobody can sign in, including the owner** |
| The API refuses any web address not listed in `CLIENT_URL` | Opening it on a server's own address fails with "Origin not allowed" |
| The web image has `http://localhost:8000` built in | The ready-made Docker setup only works on the computer it runs on |
| Admins can invite people but not create accounts | Adding a person depends on email or passing a link by hand |
| Feature switches exist in the database, but nothing reads them | Turning a feature off is not possible |
| Uploads only work with a Cloudinary account | No files or profile photos on a plain server |
| Password reset says "code sent" when email is off | People wait for a code that never comes |
| Calendar reminders are timers in memory | A restart loses them |
| Certificate checks are off for some mail servers | Mail logins could be intercepted |

## Decisions

1. **One app container plus MongoDB.** The API serves the web app too. One address means no `CLIENT_URL`, `VITE_API_URL` or cross-site cookies to get wrong.
2. **Keep MongoDB.** SQLite would save roughly 200 MB of memory, but it means rewriting data access across about 50 files and it can't run on Vercel. Revisit only if a 512 MB server becomes a goal.
3. **Nothing outside is required.** Email, AI, cloud storage and Google sign-in are extras. Every flow must work without them.
4. **Settings live in the app.** Only the database address, port and an optional secret stay in the environment. Secrets are created on first start and kept in the data volume.
5. **Turning a feature off hides it and never deletes data.** Turning it on again brings everything back.
6. **VPS and Railway first, Vercel second.** See below for why.

MongoDB's server is free to run yourself, but its license (SSPL) isn't an OSI-approved open source license. PlanCrest itself stays MIT.

## Where people can run it

| | VPS | Railway | Vercel |
| --- | --- | --- | --- |
| Setup | One command | One button | One button plus a MongoDB Atlas account |
| Live chat | Yes | Yes | Reconnects at least every 5 minutes (free) or 13 minutes (Pro) |
| Reminders | On time | On time | Once a day on the free plan |
| Files | On the server's disk | On a volume | Needs separate file storage |
| Work use | Yes | Yes | Needs Pro, $20 a month per developer; the free plan is personal use only |
| Rough cost | About €6 a month (Hetzner CX23, 4 GB), or free on Oracle's Arm tier | About $5 a month | $0 personal, $20 and up for a team |

Prices were looked up in December 2026 and will change. The Railway figure is an estimate from its $10 per GB of memory a month and our measured memory.

**Vercel can't match the other two.** It runs code per request, so nothing stays on to push chat or fire reminders. Supporting it means keeping live events in the database. That work also lets big installs run several servers, so it isn't wasted, but it comes last. The deploy page will state these limits.

## Lowest compute

| | Now | Target | How |
| --- | --- | --- | --- |
| App memory, idle | 132 MB | 100 MB or less | Cap Node's memory (measured: 99 MB) |
| Database memory, idle | 198 MB | 200 MB | Smallest cache, 0.25 GB. The default takes half of the memory above 1 GB |
| Both together | 330 MB | 300 MB | Runs on a 1 GB server |
| Installed packages | 368 MB | Under 120 MB | Remove `googleapis` (191 MB), `@octokit/rest` and `uuid`: nothing imports them. Leave test tools out of the image |
| Containers | 3 | 2 | The app serves its own web files |

Measured on Windows, outside Docker, so Linux numbers will differ. Under a 25-connection burst the app grew to 342 MB, which is why the cap matters. Phase 1 re-measures in the real containers with a 1 GB limit.

For comparison, published minimums are 2 GB for Mattermost and 2 to 4 GB for Plane. Single-purpose trackers are lighter: Vikunja needs about 150 MB. PlanCrest's place is **tasks, chat and calendar together on a 1 GB server**.

## First run

Opening a new install shows setup instead of the landing page:

1. **Setup code**, printed in the server log, so a stranger can't claim your server first.
2. **Owner:** name, email, password. No emailed code.
3. **Team name.**
4. **Features:** start from *Projects* (like Jira), *Chat* (like Slack) or *Everything*, then switch single items.
5. **People:** add names and emails, get a sign-in link for each. Can be skipped.

Email, AI and storage aren't asked here. They wait in Admin, each with a **Test** button.

## Admin

**People**
- Create an account and copy its one-time sign-in link. The person picks their own password, so the admin never knows it. With email on, the link is also sent.
- Change role, reset password by link, sign out everywhere, deactivate and reactivate.
- Who can join: only people I add (default), anyone with an address at my domain, or anyone.

**Features**

| Always on | Can be switched |
| --- | --- |
| Projects, tasks, My work, notifications, people | Chat, calendar, documents, goals, time tracking, workload, automations, assistant, activity log, each integration |

Off means gone from the menu, search, shortcuts and task panel. The API refuses it and its background jobs stop. The instance admin decides what's available, and a workspace owner can narrow it further.

**Adding new features later** works in two ways:
- *Built in:* new ones arrive with updates, switched off, and appear in the list to turn on.
- *Your own tools:* API tokens and signed webhooks connect outside apps. PlanCrest won't load other people's code into the server, because one bad add-on could read everything.

**Services:** email (any SMTP server), files (server disk or S3-compatible), AI (any OpenAI-compatible address, including a local model), Google sign-in.

**System:** version and update notice, storage used, backup and restore, export, audit log.

## Your public site

The site you deploy becomes the front door:
- **Try the demo:** one click, no password, sample data, wiped daily.
- **Run your own:** the VPS command, a Railway button and later a Vercel button.

Hosting other people's teams on your server is a separate choice. The app already supports many workspaces, but it would make you responsible for their data, backups, abuse and bills. Start with the demo and deploy buttons, and add hosted accounts only if people ask.

## Phases

Each phase can ship on its own.

### 1. A clean install works
- One container serving web and API, a `docker-compose.yml` with MongoDB, optional automatic HTTPS with Caddy
- Secrets created on first start; setup screens; owner without email
- Files on the server's disk, with access checked on every download
- Honest messages when email is off; certificate checks back on
- Remove unused packages, cap memory, ship fonts with the app so it works without Google

**Done when** a new 1 GB server goes from one command to a working team with no file edited, everything survives a restart, and CI repeats that on every pull request.

### 2. Admin controls
- People, features, join policy, services with Test buttons
- One feature list that drives the menu, routes, search and jobs, with a test for each feature that it's refused when off
- One-click demo sign-in, only in demo mode. It also lets Keiroid test the signed-in app without a password

**Done when** an owner can add a person and switch chat off and on, without email, and no chat data is lost.

### 3. Safe to rely on
- Upgrade Mongoose to clear 2 critical and 4 moderate audit findings
- One-command backup, restore and update, with database changes applied on start
- Reminders stored in the database
- Published, versioned images for Intel and Arm

**Done when** a backup from the old version restores on a new server running the new one.

### 4. One-button deploys
- Railway template and button; the public site with its demo
- Live events through the database, then Vercel with its limits stated

**Done when** someone who has never seen the project deploys it from the site without help.

### 5. A real replacement for Jira and Slack

| From Jira | From Slack | Moving in |
| --- | --- | --- |
| Custom statuses per project | Search across all messages | CSV import |
| Sprints and a backlog | Unread and mention inbox | Jira import |
| Live boards and manual order | Phone notifications | Trello import |
| Saved filters, bulk edit | Turn a message into a task | Slack export import |

**Done when** a small team can import its Jira project and work a full sprint without going back.

Later: two-step sign-in, single sign-on, API tokens and webhooks. Smaller improvements stay in the [roadmap](ROADMAP.md).

## Risks

- **Old servers:** MongoDB 5 and later needs a processor with AVX. The installer checks and says so.
- **Lost secrets:** the encryption key lives in the data volume, so backups must include it. The backup command does.
- **Scope:** Jira and Slack are huge. Phases 1 to 3 come first because a feature nobody can install helps nobody.

## Sources

- [Railway pricing](https://docs.railway.com/pricing) and [templates](https://docs.railway.com/templates/create)
- [Vercel function limits](https://vercel.com/docs/functions/limitations), [cron limits](https://encore.dev/articles/vercel-cron-jobs) and [commercial use](https://justinmckelvey.com/blog/is-vercel-free)
- [Atlas free tier: 512 MB](https://www.mongodb.com/pricing), [MongoDB processor requirements](https://www.mongodb.com/docs/manual/administration/production-notes/)
- [Hetzner](https://costgoat.com/pricing/hetzner) and [Oracle free tier](https://fastero.com/blog/oracle-cloud-free-tier) prices
- Memory: [Mattermost](https://selfhostvps.com/en/mattermost-vps-requirements/), [Plane](https://ossalt.com/guides/huly-vs-plane-vs-focalboard-2026), [Vikunja](https://selfhosting.sh/apps/focalboard/)
