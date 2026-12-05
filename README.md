# Framedit Agent

**The autonomous study agent for [Framedit.tech](https://www.framedit.tech).**

Framedit Agent works on top of a student's real Framedit data: their courses, syllabus progress and upcoming exams. It is more than a chatbot. It looks at where a student stands, decides what matters, builds time-blocked study plans and acts on them through Google Calendar, push notifications, email and syllabus updates. It also runs on its own in the background and learns from what the student actually does.

[![Framedit.tech](public/framedit-preview.png)](https://www.framedit.tech)

---

## How it works

Framedit Agent runs a complete agent loop:

**Perceive → Reason → Act → Observe → (repeat) → Reflect → Learn**

| Capability | What it does | Where |
|---|---|---|
| **Tool use** | Calls read tools to inspect a student's state and write tools to make changes | `lib/agent/loop.ts`, `lib/agent/actions.ts` |
| **Multi-step reasoning** | Runs up to 6 tool-calling iterations before it answers | `runAgentLoop()` |
| **Real actions** | Adds Google Calendar events, sends Web Push reminders, marks topics complete, corrects exam dates, saves memory | `lib/agent/actions.ts` |
| **Autonomy** | Background jobs run without a prompt, and the agent decides for itself whether to step in | `app/api/cron/watchdog` |
| **Memory & learning** | Keeps weak topics, confusions and preferences, and moves skipped study blocks to the next day | `agent_memory`, `lib/agent/block-status.ts` |
| **Self-correction** | A reflection pass reviews each study plan and fixes it before the student sees it | `reflectOnPlan()` |

### Tools

**Read tools** (no side effects): `get_upcoming_exams`, `get_weak_topics`, `generate_practice_questions`, `build_study_plan`

**Write tools** (only for authenticated users, and every call is logged): `save_memory`, `mark_topic_complete`, `add_to_calendar`, `set_exam_date`, `send_reminder`

### Interactive and autonomous

- **Chat** (`/api/agent/chat`): students ask questions. The agent looks into their data, takes action and answers with study-plan, quiz and checklist cards.
- **Background agents** (`/api/cron/*`): a daily **watchdog** decides whether anything is urgent enough to notify the student about. A **morning briefing** and **morning email** send a personalized plan at the time each student picks. **Calendar sync** adds the week's plan to Google Calendar. **Framedit sync** keeps course data up to date.

### Glass-box activity feed

Every reasoning step, tool call, reflection and action is logged to `framer_automation_log` and shown in a live activity feed, so students can see what the agent did and why.

### Resilience

`lib/groq.ts → groqWithFallback()` falls back across several models and rotates API keys when it hits a rate limit. It recovers from malformed tool calls and never shows a raw error to the student.

---

## Features

- **Dashboard**: morning card, deadline radar, risk alerts and quick actions
- **Agent chat**: an agentic chat that remembers past conversations
- **Study plan & calendar**: time-blocked plans you can push to Google Calendar
- **Progress**: syllabus completion for each Framedit course
- **Knowledge graph**: an interactive map of courses and topics
- **Workflows**: a visual view of the agent's automations
- **Notifications**: Web Push reminders and nudges
- **Settings**: study hours, briefing time, preferred model and integrations

---

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · shadcn/ui · Supabase (auth + data) · Postgres + Drizzle ORM · Groq (Llama 3.3 70B with a fallback chain) · Google Calendar OAuth · Web Push · Nodemailer · Vercel Cron + GitHub Actions

---

## Project structure

```
app/
  (dashboard)/framer-agent/   Dashboard, chat, calendar, progress, knowledge graph, workflows, settings
  api/agent/                  Chat, memory, calendar, activity, briefing, push subscription
  api/cron/                   Watchdog, morning briefing/email, calendar push/sync, Framedit sync
  login/                      Sign in with a Framedit account
components/framer-agent/      Agent UI (chat, plan blocks, quiz cards, activity feed, …)
lib/agent/                    Agent loop, write actions, scheduler, context, block status
lib/                          Groq client, Framedit API, Google auth/calendar, email, web push, DB
supabase/migrations/          SQL migrations
.github/workflows/cron.yml    15-minute scheduler for the background agents
```

---

## Getting started

### Prerequisites

- Node.js 20+
- pnpm
- A Supabase project, a Postgres database, a Groq API key and Google OAuth credentials

### Install & run

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

### Environment variables

Create a `.env.local` file in the project root:

```bash
# Framedit (source of student/course data)
NEXT_PUBLIC_FRAMEDIT_SUPABASE_URL=
NEXT_PUBLIC_FRAMEDIT_SUPABASE_ANON_KEY=
AGENT_API_SECRET=

# Agent Supabase project
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Postgres (Drizzle)
DATABASE_URL=

# LLM (extra keys are optional and used for rotation)
GROQ_API_KEY=
GROQ_API_KEY_2=
GROQ_API_KEY_3=
GROQ_API_KEY_4=

# Google Calendar OAuth
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
NEXT_PUBLIC_GOOGLE_CLIENT_ID=

# Web Push
NEXT_PUBLIC_VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=

# Email (SMTP)
SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASS=
SMTP_FROM=

# Protects the /api/cron/* endpoints
CRON_SECRET=
```

### Database

Apply the SQL files in `supabase/migrations/` to your Supabase project, then push the Drizzle schema:

```bash
pnpm drizzle-kit push
```

---

## Deployment

The app is deployed on **Vercel**. Vercel Cron runs the daily Framedit sync and daily tasks (see `vercel.json`). The GitHub Actions workflow in `.github/workflows/cron.yml` calls the background-agent endpoints every 15 minutes, so each student's chosen briefing time is honored. Add `CRON_SECRET` as a repository secret for this to work.

---

## Links

- **Framedit**: [www.framedit.tech](https://www.framedit.tech)
- [Privacy](https://www.framedit.tech/privacy) · [Terms](https://www.framedit.tech/terms)
