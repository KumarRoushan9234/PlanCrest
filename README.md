<img src="client/public/logo.svg" width="64" height="64" alt="" />

# PlanCrest

Project management you host yourself: boards, timelines, chat, calendar and time tracking for one team, on your own server and your own MongoDB.

[![CI](https://github.com/KumarRoushan9234/PlanCrest/actions/workflows/ci.yml/badge.svg)](https://github.com/KumarRoushan9234/PlanCrest/actions/workflows/ci.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-2563eb)](LICENSE)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/board-dark.webp" />
  <img src="docs/screenshots/board-light.webp" alt="A project board with tasks in progress, in review and done" />
</picture>

## Try it

You need Node 20 or newer. No database: the demo runs on a temporary one, filled with sample work.

```bash
git clone https://github.com/KumarRoushan9234/PlanCrest.git
cd PlanCrest
npm run setup
npm run dev
```

Open http://localhost:5173 and sign in as `alex@plancrest.demo` with `PlanCrest-demo-1`. The first start downloads MongoDB once (about 500 MB). Nothing is kept when you stop it.

## Run it for your team

You need Docker with Compose.

```bash
docker compose up -d --build
docker compose logs app   # shows the setup address and code
```

Open the address, enter the code and create the first account. Email, AI, file storage and sign-in with Google are optional and set on the Admin page; invitations work by link without email. [Deployment](docs/DEPLOYMENT.md) covers HTTPS, Railway, updates and backups.

## What's in it

**Open a task without losing the board.** Subtasks, comments with @mentions, time, files, labels and what it's waiting on, in one panel.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/task-dark.webp" />
  <img src="docs/screenshots/task-light.webp" alt="A task open beside the project board" />
</picture>

**Start with what's due.** Open tasks from every project, soonest first.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/mywork-dark.webp" />
  <img src="docs/screenshots/mywork-light.webp" alt="Tasks grouped into overdue, today and the next seven days" />
</picture>

**Every date on one timeline.** Each task from its start to its due date, with today marked.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/timeline-dark.webp" />
  <img src="docs/screenshots/timeline-light.webp" alt="A project timeline with a bar for each task" />
</picture>

| | |
| --- | --- |
| **Chat** | Channels per project, direct messages, reactions, pins and a thread on every task |
| **Calendar** | Events with RSVPs beside task due dates, with optional Google Calendar sync |
| **Automations** | When a task changes, set a field, assign someone, comment or notify |
| **Team** | Workload per person, timesheets and an activity log |
| **Goals** | Targets that roll up from numbers, tasks and checkpoints |
| **Assistant** | Plans your day, breaks tasks down and creates tasks, with the AI provider you choose |
| **Integrations** | Google Workspace, GitHub, Slack, Microsoft Teams, Jira and Trello |
| **Moving in** | Import tasks from a Jira, Trello or Asana CSV export, and turn chat messages into tasks |
| **Admin** | Add people by link, switch features on and off, set up services and download backups |

Press `Ctrl K` to search or run a command, and `C` for a new task.

## Work on it

| Command | What it does |
| --- | --- |
| `npm run dev` | API with demo data on :8000, web app on :5173 |
| `npm test` | Server tests against an in-memory MongoDB |
| `npm run check` | Lint, build and tests |
| `npm run smoke` | End-to-end checks against a running `npm run dev` |

React 19, Vite and Tailwind in `client/`; Express 5 and Mongoose in `server/`. [Architecture](docs/ARCHITECTURE.md) explains how they fit, [API](docs/API.md) lists every route, and [Contributing](CONTRIBUTING.md) covers pull requests, and the [Roadmap](docs/ROADMAP.md) says what is next. Report security problems [privately](SECURITY.md).

## License

[MIT](LICENSE)
