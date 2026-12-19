# Theophilux Connect

A client-side React + Vite + TypeScript single-page app powered by Supabase and hosted as static assets on Cloudflare Workers.

## Local Development

```bash
npm install
npm run dev
```

Copy `.env.example` to `.env` and add your public Supabase credentials:

```env
VITE_SUPABASE_URL="https://your-project.supabase.co"
VITE_SUPABASE_ANON_KEY="your-anon-key"
```

## Production Build

```bash
npm run build
npm run preview
```

The production static site is generated in the `dist/` directory.

## Deploy to Cloudflare (Workers Static Assets)

```bash
npx wrangler login
npx wrangler deploy
```

Cloudflare serves `./dist` with single-page application routing fallback configured in `wrangler.jsonc` and headers configured in `public/_headers`.
