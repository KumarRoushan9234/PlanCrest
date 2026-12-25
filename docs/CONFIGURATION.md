# Configuration

Every setting is an environment variable, documented line by line in **[`.env.example`](../.env.example)**. That file is the single reference: it lists each variable the code reads, marks it required, recommended or optional, and says where to get the value.

| File | What goes in it |
| --- | --- |
| [`.env.example`](../.env.example) | The complete reference: server settings (sections 1 to 8) and web app settings (section 9) |
| [`server/.env.example`](../server/.env.example) | Just the server settings. Copy to `server/.env` |
| [`client/.env.example`](../client/.env.example) | Just the web app settings. Copy to `client/.env` |
| [`server/config.example.json`](../server/config.example.json) | The same server settings as JSON, if you prefer `server/config.local.json` |

Real environment variables win over `.env`, and `.env` wins over `config.local.json`. All of these real files are git ignored; only the `*.example` files are committed. A test (`server/tests/env.test.js`) fails if the code starts reading a variable that the examples don't document, or if an example ever contains a real key.

### Nothing is required

A new install asks for what it needs on the setup screen. These have defaults:

| Variable | Default |
| --- | --- |
| `DATABASE` (or `MONGO_URL`) | `mongodb://127.0.0.1:27017/plancrest` |
| `JWT_SECRET`, `ENCRYPTION_KEY` | Generated on the first start and kept in `DATA_DIR` |
| `CLIENT_URL` | The address used during setup. Set it when the web app is hosted apart from the server |

### By feature

Email, AI, file storage, Google and the integration apps can be set on the **Admin** page or here.

| Feature | Variables | Without them |
| --- | --- | --- |
| Email | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` (or `EMAIL_SERVICE`, `EMAIL_USER`, `EMAIL_PASS`) | Invitations and sign-in links are copied and sent by you; no reminders or password reset emails |
| File uploads | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Files are kept in `DATA_DIR` |
| Google sign-in | `FIREBASE_PROJECT_ID`, `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_APP_ID` | The button is hidden |
| The assistant | `OPENROUTER_*`, `GROQCLOUD_*`, `DEEPSEEK_*`, `AI_BASE_URL`, `AI_MODELS` | Assistant features are hidden |
| Integrations | `GOOGLE_*`, `GITHUB_*`, `SLACK_*` | Those providers show as needing setup |

**Gmail users:** a normal password will not work. Turn on 2 step verification, then create an **app password** (16 characters) at <https://myaccount.google.com/apppasswords> and use that as `EMAIL_PASS`, without spaces.

## Assistant

The assistant talks to any OpenAI compatible chat API. You choose the providers and models in the environment, and PlanCrest tries them in order until one answers.

```bash
LLM_FALLBACK_ORDER="openrouter,groqcloud,deepseek"

OPENROUTER_API_KEY=
OPENROUTER_MODELS="deepseek/deepseek-v4-flash,google/gemini-2.5-flash"

GROQCLOUD_API_KEY=
GROQCLOUD_MODELS="openai/gpt-oss-120b,openai/gpt-oss-20b"

DEEPSEEK_API_KEY=
DEEPSEEK_MODELS="deepseek-chat"
```

**How the fallback works**

1. Providers are tried in `LLM_FALLBACK_ORDER`; each provider's models are tried left to right.
2. A rejected key skips the rest of that provider's models.
3. A missing model, a timeout or an outage moves on to the next model.
4. A provider without a key, or with a placeholder such as `your_key_here`, is skipped.
5. The answer shows which model produced it, and usage is recorded per workspace.

**What it can do**

| Tab | Behaviour |
| --- | --- |
| Assistant | Ask about projects and tasks, or ask it to create a task. It looks things up through tools instead of guessing, and links to anything it creates. |
| Plan my day | Reads your open assigned tasks and suggests what to focus on and what can wait. |
| Task breakdown | Proposes subtasks for a task; you review them before they are added. |

**Privacy and limits.** The assistant only sees what the signed in user can already access. Requests are rate limited per user (`AI_REQUESTS_PER_HOUR`, default 60). Your request and the task details it looks up are sent to the provider you configured, so choose one that fits your data policy. Model ids differ per provider and per key; to list the ones your Groq key can use, run `curl -H "Authorization: Bearer $GROQCLOUD_API_KEY" https://api.groq.com/openai/v1/models`.

## Integrations

Open **Integrations** in the app. Each provider shows what it needs and whether the server is configured. OAuth providers share one OAuth app per group; register this redirect URL in each provider's console, using your own `API_PUBLIC_URL`:

```
{API_PUBLIC_URL}/api/integrations/<google|github|slack>/callback
```

| Provider | How you connect | Server settings | What you get |
| --- | --- | --- | --- |
| Google Calendar | OAuth (personal) | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Two way event sync |
| Google Drive | OAuth (personal) | same Google app | Browse Drive and attach files to workspace documents |
| Google Meet | OAuth (personal) | same Google app | Create meeting links and schedule them on your calendar |
| Gmail | OAuth (personal) | same Google app | Turn emails into tasks and send mail from PlanCrest |
| GitHub | OAuth (personal) | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Link repositories, sync issues to tasks and follow pull requests |
| GitHub Actions | Uses your GitHub connection | same GitHub app | Watch workflow runs, re-run failures and see build health per repository |
| Slack | OAuth (workspace) | `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET` | Post task and project updates to a Slack channel |
| Microsoft Teams | Paste a workflow webhook URL (workspace) | none | Post updates to a Teams channel |
| Jira | Paste site, email and API token (workspace) | none | Import Jira issues as tasks and create issues from tasks |
| Trello | Paste API key and token (workspace) | none | Import cards from boards and push tasks out as cards |

Tokens are encrypted at rest with `ENCRYPTION_KEY`. Webhook and site URLs you paste are checked so internal and private addresses are rejected. Any task can be sent to GitHub, Jira or Trello from its page, and the link is kept on the task.

## Roles and permissions

| Level | Role | Can |
| --- | --- | --- |
| Workspace | **Owner** | Everything; the person who created the workspace |
| Workspace | **Admin** | Manage members, projects, integrations and workspace settings, including deleting the workspace |
| Workspace | **Member** | Work in the projects they belong to |
| Workspace | **Client** | View their projects; editing only if the workspace allows it |
| Project | **Admin** | Manage that project's members, automations and fields |
| Project | **Member** | Create and edit tasks |
| Project | **Viewer** | Read only |

Access is checked on the server for every request, including routes that only carry a task, comment or attachment id, so hiding something in the interface is never the only protection.

## Troubleshooting

| Symptom | Likely cause and fix |
| --- | --- |
| Docker is healthy but `localhost` never loads (seen on Windows) | Open `http://127.0.0.1:8000` instead; the IPv6 side of the port forward is not answering |
| Server exits with "can't use its database" | MongoDB isn't running, or `DATABASE` is wrong |
| `npm run dev` pauses on first start | It is downloading a MongoDB binary for the demo database; this happens once |
| Invitation or reset emails never arrive | Use **Test** on Admin → Services. For Gmail, use a 16 character app password |
| Signed in but immediately signed out | Web app and server are on different sites: serve both from one address, or use HTTPS subdomains of one domain |
| An integration says "not configured" | Add its `*_CLIENT_ID` and `*_CLIENT_SECRET` and restart the server |
| OAuth returns "redirect_uri_mismatch" | The callback registered with the provider must exactly equal `{API_PUBLIC_URL}/api/integrations/<group>/callback` |
| The assistant says it isn't set up | Add a key and a model list for at least one provider, then restart |
| AI answers but from an unexpected model | An earlier provider failed; the model that answered is shown under each reply |
| A page is blank after editing code on OneDrive | The dev server missed the change. Restart `npm run dev` |
