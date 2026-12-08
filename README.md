# Pandora

Pandora is an AI-powered full-stack app builder. You describe an app in plain English, and an autonomous coding agent scaffolds, installs dependencies, writes code, and runs commands inside a secure E2B sandbox — then gives you a live preview and the source files to inspect or download.

Built with **Next.js 15**, **Inngest + Agent Kit**, **E2B Code Interpreter**, **OpenRouter**, **tRPC**, **Prisma**, **Clerk**, **Tailwind CSS**, and **Shadcn UI**.

---

## Features

- **Prompt-to-app**: Send a natural-language request and watch the agent build a complete Next.js 15 app.
- **Sandboxed execution**: Every task runs in an isolated E2B sandbox with public traffic enabled, so the built app is previewable live.
- **Autonomous coding agent**: The agent can read/write files, run terminal commands (npm installs, etc.), and iterate until the task is complete.
- **Live preview + code explorer**: View the running app in a Demo tab and browse every generated file in the Code tab.
- **Fragments**: Each generation is saved as a fragment with its files, sandbox URL, and title attached to the project message thread.
- **Authentication & projects**: Clerk-based auth with per-user projects and message history.
- **Credit system**: Free tier gets 5 generation credits (30-day window); Pro tier gets 100. One credit per generation.
- **Real-time updates**: Messages are polled every 5 seconds so results appear as soon as the agent finishes.

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | Next.js 15.3.4 (App Router, Turbopack) |
| Language | TypeScript |
| Styling | Tailwind CSS + Shadcn UI |
| State / API | tRPC + TanStack Query |
| Auth | Clerk |
| Database / ORM | PostgreSQL + Prisma |
| Agent orchestration | Inngest + `@inngest/agent-kit` |
| LLM | NVIDIA Nemotron-3-Ultra via OpenRouter |
| Sandbox | E2B Code Interpreter |
| Rate limiting | `rate-limiter-flexible` (Prisma-backed) |

---

## Getting Started

### Prerequisites

- Node.js 20+
- A PostgreSQL database (for Prisma)
- A Clerk application (for authentication)
- An OpenRouter API key
- An E2B API key

### Installation

```bash
# Install dependencies
npm install

# Generate Prisma client
npx prisma generate

# Run database migrations (if you have a DATABASE_URL)
npx prisma migrate dev
```

### Environment variables

Create a `.env` file in the project root with the following:

```env
# Next.js
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Clerk
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...

# Database
DATABASE_URL="postgresql://user:password@localhost:5432/pandora?schema=public"

# OpenRouter (LLM)
OPENROUTER_API_KEY=sk-or-...

# Inngest (agent orchestration)
INNGEST_SIGNING_KEY=...
INNGEST_EVENT_KEY=...   # if using Inngest Cloud

# E2B (sandbox)
E2B_API_KEY=e2b-...
```

> If you don't have an `.env`, copy your values into a new `.env` file. There is no committed `.env.example` in this repo.

### Running locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Building for production

```bash
npm run build
npm start
```

---

## How it works

1. **User sends a prompt** via the chat form in a project.
2. A `USER` message is saved to the database and an Inngest event (`app/task.created`) is emitted.
3. The **`process-task`** Inngest function:
   - Spins up a public E2B sandbox running a Next.js 15.3.3 app.
   - Loads previous project messages as conversation context.
   - Runs an autonomous **coding agent** (Nemotron via OpenRouter) with tools to read/write files and execute terminal commands.
   - The agent is instructed to end its work with a `<task_summary>...</task_summary>` block.
4. Once the summary is detected, two follow-up agents generate:
   - A short user-friendly **response message**.
   - A short **fragment title** (max 3 words, title case).
5. A `RESULT` (or `ERROR`) assistant message is saved with the fragment attached.
6. The frontend polls messages every 5 seconds and renders the result with a live iframe preview and a file explorer.

---

## Project structure

```
src/
├── app/                 # Next.js App Router pages & route handlers
├── components/          # Shared UI components (shadcn + custom)
├── generated/           # Prisma-generated client & enums
├── hooks/               # Custom React hooks
├── inngest/             # Inngest client, agent functions, utils
│   ├── client.ts        # Inngest client instance
│   ├── functions.ts     # process-task agent function
│   └── utils.ts         # Sandbox + message-content helpers
├── lib/                 # Prisma client, usage/credit tracking
├── modules/             # Domain modules (projects, messages, etc.)
│   └── projects/
│       ├── server/      # tRPC procedures
│       └── ui/          # Project view, messages, fragments
├── trpc/                # tRPC init & context
├── usage/               # Usage-related code
├── middleware.ts        # Clerk middleware / route protection
├── prompts.ts           # System prompts for agents
└── types.ts             # Shared TypeScript types
```

### Key files

- `src/inngest/functions.ts` — The core agent workflow (`process-task`).
- `src/prompts.ts` — System prompts for the code agent, title generator, and response generator.
- `src/modules/messages/server/procedures.ts` — Emits `app/task.created` on new messages.
- `src/modules/projects/server/procedures.ts` — Emits `app/task.created` on new projects.
- `src/lib/usage.ts` — Credit/rate-limit logic (free vs Pro).
- `prisma/schema.prisma` — Database schema (Project, Message, Fragment, Usage).

---

## Scripts

```bash
npm run dev     # Start dev server with Turbopack
npm run build   # Production build
npm run start   # Start production server
npm run lint    # Run ESLint
```

---

## Deployment

- **Vercel**: Connect the repository and add the environment variables above.
- Make sure `DATABASE_URL`, `OPENROUTER_API_KEY`, `E2B_API_KEY`, and Clerk keys are set in your deployment environment.
- Run `npx prisma migrate deploy` as part of your deploy step to apply migrations.

---

## License

This project is private / proprietary.