# Roadmap

In order. Each item says why it matters and what done looks like. Sizes: S is about a day for one person, M a few days, L a week or more.

## 1. Before real teams use it

| | Why | Done when | Size |
| --- | --- | --- | --- |
| Export and delete my data | The privacy page tells people to ask their operator, who can only back up the whole server | Settings can export a workspace as JSON or CSV and delete an account | M |
| Browser tests in CI | Several of the worst bugs were in the screens themselves, which server tests can't see | Sign-in, tasks, board and chat run in CI on every pull request | M |
| Keep reminders across restarts | Reminders are scheduled in memory | A restart loses none | S |

## 2. What people will miss first

| | Why | Done when | Size |
| --- | --- | --- | --- |
| Custom statuses | Every team names its steps differently | Each project edits its own columns, and reports still know which mean done | L |
| Sprints and a backlog | Teams coming from Jira plan this way | Tasks move from a backlog into a dated sprint with a burndown | L |
| Manual order | Cards can change column but not position, so a column can't show priority | Dragging within a column sticks for everyone | M |
| Bulk edit | Planning means changing ten tasks at once | Select several, then set status, assignee, date or label | M |
| Archived tasks | Archived projects can be restored, single tasks can't | A list of archived tasks to restore | S |
| Slack export import | Teams want their history | Channels and messages arrive with their authors and dates | M |

## 3. Daily use

| | Why | Done when | Size |
| --- | --- | --- | --- |
| Saved filters | The same filter gets rebuilt every day | Filter by assignee, label and date, save it, share the link | M |
| Daily email | Reminders arrive per task; a morning summary replaces several | One optional email with overdue, today and mentions | S |
| Dependencies on the timeline | It shows dates, not what blocks what | Lines between tasks, and a warning when dates conflict | M |
| Installable phone app with push | Phones work in the browser, but nothing notifies you | It installs from the browser and pushes mentions and assignments | M |
| Rich descriptions | Task descriptions are plain text | Lists, links, code and pasted images | M |

## 4. Growing

| | Why | Done when | Size |
| --- | --- | --- | --- |
| More than one API server | Live chat and reminders live in one process | A shared message channel and a reminder lock | M |
| Outgoing webhooks and personal API tokens | Teams will want to connect their own tools | Tokens with limited access, and signed webhooks | M |
| Two-step sign-in, then SSO | Usually the first question from a company | Authenticator codes, then OpenID Connect | L |
| Client portal | The data models exist but nothing uses them | Either clients can view and comment on chosen projects, or the models go | L |

## Leave out

Whiteboards, a document editor, video calls, invoicing and more dashboards. Other tools do these well, and each makes PlanCrest harder to learn and to host.
