# Framer Agent — Presentation Brief

> A complete, technically-accurate breakdown of the project for a slide deck.
> Everything below is grounded in the actual code. Goal of the deck: **prove this
> is a real autonomous agent — not a chatbot — and show exactly how it perceives,
> decides, plans, acts, observes, and learns.**

---

## 0. The One-Liner

**Framer is an autonomous academic agent for university students (IIUC).** It doesn't just
answer questions — it investigates a student's real academic state, decides what matters,
builds time-blocked study plans, takes real-world actions (Google Calendar, push
notifications, syllabus updates), runs unattended in the background, and learns from what
the student actually does.

---

## 1. What Makes It an AGENT (not a chatbot)

A chatbot maps *one message → one reply*. Framer runs the full agent loop:

**PERCEIVE → REASON → ACT → OBSERVE → (repeat) → REFLECT → LEARN**

The five properties that make it agentic — each is backed by real code:

| Agentic property | How Framer does it | Where |
|---|---|---|
| **Tool use** | The model calls READ tools (inspect state) and WRITE tools (change the world) | `lib/agent/loop.ts`, `lib/agent/actions.ts` |
| **Multi-step reasoning** | A loop runs up to 6 iterations: call tool → read result → call another tool → answer | `runAgentLoop()` in `lib/agent/loop.ts` |
| **Real actions ("hands")** | Writes to Google Calendar, sends push notifications, updates syllabus progress, corrects exam dates, saves memory | `lib/agent/actions.ts` |
| **Autonomy** | Runs with NO user prompt (watchdog, morning briefing) and decides for itself whether to act | `app/api/cron/watchdog/route.ts` |
| **Memory & learning** | Persists weak topics, confusions, preferences; carries skipped study blocks into tomorrow | `agent_memory` table, `lib/agent/block-status.ts` |
| **Self-correction** | A reflection pass critiques its own study plan and fixes errors before the student sees it | `reflectOnPlan()` in `lib/agent/loop.ts` |

> **Key talking point:** The same "brain" (`runAgentLoop`) powers BOTH the interactive chat
> AND the unattended background crons. Giving the crons tools + the ability to act is what
> turns them from dumb scheduled scripts into real agents.

---

## 2. The Core Agent Loop (THE central slide)

This is the heart of the system. From `lib/agent/loop.ts → runAgentLoop()`:

```
┌─────────────────────────────────────────────────────────────┐
│  1. PERCEIVE   System prompt is built from live student data: │
│                courses, progress %, upcoming exams, memory.   │
│                                                               │
│  2. REASON     Model decides: do I have enough info, or do I  │
│                need to call a tool? (tool_choice: "auto")     │
│                                                               │
│  3. ACT        Model calls a tool:                            │
│                 • READ tool  → inspect state (no side effect) │
│                 • WRITE tool → change the world (audited)     │
│                                                               │
│  4. OBSERVE    Tool result is fed back into the conversation. │
│                Loop returns to step 2.                         │
│                                                               │
│  ↻  Repeats up to 6 iterations until the model stops calling  │
│     tools and produces a final text answer.                   │
│                                                               │
│  5. REFLECT    If the answer contains a study_plan, a second  │
│                LLM pass critiques & corrects it.              │
│                                                               │
│  6. RESPOND    Final answer returned + every step logged.     │
└─────────────────────────────────────────────────────────────┘
```

**Concrete loop control (real values from the code):**
- `maxIterations = 6` (chat) / `5` (crons) — bounded so it can't spin forever
- `tool_choice: 'auto'` — the model, not a hardcoded rule, decides when to use tools
- Each iteration: `groqWithFallback()` → inspect `finish_reason` → if `tool_calls`, execute & loop; else, done
- Returns `{ text, iterations, actionsTaken }` — `actionsTaken` is the audit list of writes

---

## 3. The Agent's Tools — Eyes and Hands

### READ tools — "the eyes" (inspect state, pure, no side effects)
From `lib/agent/loop.ts`:

| Tool | What it does |
|---|---|
| `get_upcoming_exams` | Lists exams/CTs in the next N days, sorted by urgency |
| `get_weak_topics` | Courses < 70% complete, sorted weakest-first |
| `generate_practice_questions` | Pulls real incomplete subtopics for a course to quiz on |
| `build_study_plan` | Gathers urgent exams + weak courses, returns structured data to plan from |

### WRITE tools — "the hands" (change the world, every call audited)
From `lib/agent/actions.ts`:

| Tool | Real-world effect |
|---|---|
| `save_memory` | Persists weak topics / confusions / preferences to `agent_memory` |
| `mark_topic_complete` | Marks a syllabus subtopic done in `user_progress` |
| `add_to_calendar` | Creates a real event in the student's **Google Calendar** (OAuth) |
| `set_exam_date` | Records an authoritative exam-date correction (overrides) |
| `send_reminder` | Sends a real **Web Push notification** to the student's device |

> **Talking point — trust boundary:** Write tools are only enabled when an authenticated
> user is present (`actionCtx`). Without auth, the agent degrades to read-only. Every write
> is logged to `framer_automation_log` with `success`/`error` status — the agent's autonomy
> is fully **observable and auditable**.

---

## 4. The Two Faces of the Agent

### A) Interactive Agent (Chat) — `app/api/agent/chat/route.ts`
The student talks to it. It investigates, acts, and answers. The system prompt enforces
**8 agentic behaviours**: proactive (flag urgent exams first), specific (never "study more"),
structured output (renders study-plan / quiz / checklist JSON cards), memory, context-awareness,
pacing math ("you need X topics/day to finish before the exam").

**Hard rule it must obey:** *Never claim an action succeeded unless the tool confirmed it.*
If Calendar isn't connected, it must say so — not lie. (This is an explicit anti-hallucination guardrail.)

### B) Autonomous Agent (Crons) — runs with NO human prompt
This is the strongest "it's a real agent" evidence:

| Cron | What the agent does autonomously |
|---|---|
| **Watchdog** (`cron/watchdog`) | Runs daily for every user. The agent *decides on its own* whether anything is urgent enough to interrupt the student, and sends a push **only if it judges it's warranted**. "The decision is the model's, not a hardcoded `if daysUntil <= 3`." Conservative by design — a needless notification erodes trust. |
| **Morning Briefing** (`agent/morning-briefing`) | A real agent loop (not a template). Investigates today's state with its tools, sends a nudge if something is critical, then writes a short personalized briefing. |
| **Morning Email** (`cron/morning-email`) | Builds a deterministic time-blocked plan, then has the LLM write a clean HTML briefing email. Honors each user's chosen send-time via a 15-min window. |
| **Daily Tasks** (`cron/daily-tasks`) | Orchestrates email + calendar-push in one slot (sequential to avoid an OAuth-token race). |
| **Calendar Push / Sync / Framedit Sync** | Push today's plan to Google Calendar; refresh cached course data. |

> **Talking point:** The watchdog is the showpiece. The agent wakes up, looks at the
> student's situation *with no one asking*, and makes a judgment call about whether to act.
> That is autonomy.

---

## 5. How It DECIDES (the intelligence story)

Decisions happen at **three layers** — emphasize this; it shows real engineering:

1. **LLM judgment (reasoning):** The model chooses which tools to call and whether a
   situation is urgent (e.g. watchdog deciding to nudge or stay silent). `tool_choice: 'auto'`.

2. **Deterministic scheduling (reliability):** `lib/agent/scheduler.ts` builds the actual
   time-blocked plan with **provably correct rules** — never schedule in the past, rank
   courses by nearest exam then lowest progress, 15-min breaks, distribute study hours.
   This is the "calculator" the LLM can lean on so plans are never hallucinated.

3. **Self-reflection (quality):** `reflectOnPlan()` is a second LLM call that acts as a
   *strict reviewer*: most-urgent exam first, no overlapping blocks, no past times, real
   topic names. It returns a corrected plan — "what separates a one-shot generation from
   an agent: the model reviews its own output against hard constraints before it reaches the student."

> **Hybrid architecture is the headline:** LLM for judgment + deterministic code for
> correctness + reflection for quality. Best of both worlds.

---

## 6. How It LEARNS (memory & the feedback loop)

This closes the loop and makes it improve over time:

- **Semantic memory** (`agent_memory` table): weak topics, past confusions (with timestamps),
  study preferences (e.g. `prefersMorning: true`). Pulled into every future system prompt so
  sessions get more personalized. The agent saves this *silently* — "Don't ask permission, just record it."

- **Execution feedback loop** (`framer_block_status` + `lib/agent/block-status.ts`):
  The student marks each study block **done / skipped / too_hard**. The next day's plan
  **carries forward** skipped blocks (rescheduled as-is) and too_hard blocks (with +15 min
  extra time). This is closed-loop learning from real behaviour, not just chat text.

- **End-of-day reflection** (in the watchdog): reviews how many of today's blocks were
  completed and what needs carrying forward — logged so the activity feed shows the agent reasoning.

---

## 7. The Glass Box — Observability (great visual slide)

Every step the agent takes is logged to `framer_automation_log` and surfaced in a **live
activity feed** (`app/api/agent/activity/route.ts` + `components/framer-agent/agent-activity.tsx`).

The feed shows the **full trace**, not just final answers — human-readable labels like:
- `Reading: "plan my week..."` (thinking)
- `Found 3 exams — next: CSE-3524 in 5 days` (read tool)
- `2 courses need attention — weakest: Computer Networks (40%)` (read tool)
- `Building today's plan (3 courses, 1 urgent exam)` (planning)
- `Reviewing the plan for conflicts and urgent exams` (reflection)
- `Marked "TCP/IP" complete in Computer Networks` (write action)
- `Watchdog ran — checked your schedule for risks` (autonomous)

> **Talking point:** You can *watch the agent think*. Reasoning, tool calls, reflections,
> and actions are all visible — this is what makes its autonomy trustworthy.

---

## 8. Resilience — Production-Grade Engineering

`lib/groq.ts → groqWithFallback()` — never let a single failure break the agent:
- **Model fallback chain:** 6 models in priority order; on failure, try the next.
- **API-key rotation:** Each key has its own rate-limit bucket; on a 429, rotate keys
  before switching models — `(model × key)` matrix.
- **Graceful tool-error recovery:** If the model emits a malformed tool call
  (`tool_use_failed`), re-run the same model with tools off so it still answers cleanly
  instead of leaking a raw 400 error.
- **Never leaks raw errors:** chat route catches everything and returns a friendly message.

---

## 9. System Architecture (the big diagram slide)

```
                          ┌──────────────────────────┐
                          │      STUDENT (browser)    │
                          │  Chat · Plan · Progress · │
                          │  Calendar · Notifications │
                          └────────────┬─────────────┘
                                       │
          ┌────────────────────────────┼────────────────────────────┐
          │                            │                            │
    INTERACTIVE                   AUTONOMOUS                    INTEGRATIONS
   /api/agent/chat            /api/cron/* (no human)         Google Calendar
          │                   watchdog · briefing ·            Web Push
          │                   morning-email · sync             Email (SMTP)
          └──────────────┬────────────┘                            ▲
                         ▼                                         │
              ┌─────────────────────┐                              │
              │   AGENT LOOP (brain) │  lib/agent/loop.ts           │
              │  perceive→reason→act │                              │
              │  →observe→reflect    │                              │
              └──────┬───────┬───────┘                              │
                     │       │                                      │
            READ tools     WRITE tools (actions.ts) ────────────────┘
            (the eyes)     (the hands)
                     │       │
                     ▼       ▼
              ┌────────────────────────────────────────────┐
              │  DATA LAYER                                  │
              │  • Supabase: agent_memory, user_progress,    │
              │    agent_conversations, push_subscriptions   │
              │  • Postgres/Drizzle: student_cache,          │
              │    study_settings, automation_log,           │
              │    block_status                              │
              │  • Framedit API (live course/syllabus data)  │
              └────────────────────────────────────────────┘
                     │
                     ▼
              LLM: Groq (Llama 3.3 70B + fallback chain)
                   via groqWithFallback()
```

**Tech stack:** Next.js (App Router) · TypeScript · Supabase (auth + RLS data) ·
Postgres + Drizzle ORM · Groq LLM API (Llama 3.3 70B primary) · Google Calendar OAuth ·
Web Push · Nodemailer · Vercel cron + GitHub Actions scheduler.

---

## 10. End-to-End Walkthrough (a "demo story" slide)

**Scenario: student types "plan my study for this week"**

1. **Perceive** — Chat route builds a system prompt with live courses, progress %, exams,
   and remembered weak topics. Logs `agent_stage:thinking`.
2. **Reason** — Model decides it needs data; calls `get_upcoming_exams` then `get_weak_topics`.
3. **Observe** — Sees "CSE-3524 exam in 5 days, Computer Networks only 40% done."
4. **Act** — Calls `build_study_plan(week)`; gets urgent exams + weak courses back.
5. **Generate** — Emits a `study_plan` JSON: time blocks with real topic names + reasons.
6. **Reflect** — `reflectOnPlan()` reviews: urgent exam first? no overlaps? no past times?
   real topics? Returns corrected plan.
7. **Respond** — Splices the corrected plan back into the answer; UI renders it as a card.
8. **(Later) Act for real** — Student taps "Add to Calendar"; `add_to_calendar` writes real
   Google Calendar events. **(Autonomous)** Next morning, watchdog checks the exam and pushes
   a nudge if Networks is still behind.
9. **Learn** — Student marks a block "too_hard"; tomorrow's plan auto-allocates +15 min to it.

---

## 11. Suggested Slide Order (deck skeleton)

1. **Title** — "Framer: An Autonomous Academic Agent"
2. **Problem** — Students drown in deadlines; a chatbot answers, an agent *acts*.
3. **Chatbot vs. Agent** — the comparison table (Section 1)
4. **The Agent Loop** — the central perceive→reason→act→observe→reflect diagram (Section 2)
5. **Tools: Eyes & Hands** — read vs. write tools (Section 3)
6. **Two Faces** — Interactive + Autonomous (Section 4)
7. **How It Decides** — the 3-layer hybrid: LLM + deterministic + reflection (Section 5)
8. **How It Learns** — memory + carry-forward feedback loop (Section 6)
9. **The Watchdog** — autonomy showpiece (Section 4, deep-dive)
10. **Glass Box** — live activity feed / observability (Section 7)
11. **Resilience** — fallback chain (Section 8)
12. **Architecture** — the big diagram (Section 9)
13. **Live Walkthrough** — the demo story (Section 10)
14. **Tech Stack & Close**

---

## 12. Design Direction for the Deck

Premium dark agentic UI (matches the existing product):
- Palette:  blue /  glassmorphism cards.
- body: Inter.
- Visual motifs: the loop diagram (circular arrows), node-graph for architecture,
  a "trace timeline" for the activity feed, animated tool-call chips.
- Tone: confident, technical, true. Every claim on a slide is backed by real code.

---

### Honesty note for the presenter
Every capability above exists in the codebase. The one nuance worth stating plainly: the
study-plan *time-blocking math* is deterministic code (reliable by design), while *judgment*
(what's urgent, whether to nudge, what to quiz on) is the LLM. That hybrid is a strength, not
a gap — present it as the architecture decision it is.
