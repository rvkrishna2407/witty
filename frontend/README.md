# Witty frontend

Copy `.env.example` to `.env` and set the Supabase project URL and publishable
key. Set `BUN_PUBLIC_BACKEND_URL` to the backend URL; it defaults to
`http://localhost:3001` for local development and to the deployed Render API
when building on Vercel. Enable Google and GitHub OAuth providers in Supabase
Authentication and add the local app URL (`http://localhost:3000/dashboard`) to
the allowed redirect URLs.

```sh
bun install
bun run dev
```
