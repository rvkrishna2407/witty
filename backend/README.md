# Witty backend

The backend runs on Bun and uses Prisma 7, Supabase Auth, Tavily web search, and
Groq. Simple research tasks use `GROQ_API_KEY`; complex coding or reasoning
tasks use `GROQ_SECOND_API_KEY`. The task planner and unclassified requests use
the primary key. Independent tasks run in parallel, and the combined answer
streams after all tasks finish.

## Configure

Copy `.env.example` to `.env` and set `DATABASE_URL`, `SUPABASE_API_SECRET`,
`TAVILY_API_KEY`, `GROQ_API_KEY`, and `GROQ_SECOND_API_KEY`. `SUPABASE_URL`
defaults to this project's current Supabase URL; set it explicitly when using a
different project.

Enable Google and GitHub sign-in in the Supabase project's Authentication
providers. The browser only needs the Supabase URL and publishable key; keep
`SUPABASE_API_SECRET` and all AI/search keys on the backend.
`FRONTEND_ORIGIN` accepts comma-separated origins; localhost and the production
Vercel app are allowed by default.

## Run

```sh
bun install
bun run dev
```

The API listens on port `3001` by default. From the backend directory, run
`npx prisma migrate dev` when you intend to apply local database migrations.
