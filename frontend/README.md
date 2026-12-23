# Witty frontend

Copy `.env.example` to `.env` and set the Supabase project URL and publishable
key. Enable Google and GitHub OAuth providers in Supabase Authentication and add
the local app URL (`http://localhost:3000/dashboard`) to the allowed redirect
URLs.

```sh
bun install
bun run dev
```
