# Cut Tracker Next.js Starter

A small weekly cut-tracker app with:
- Monday to Sunday daily logging (start day configurable)
- Daily weigh-ins with a 7-day trend
- Weekly archive flow, with a monthly view and editable archived days
- Local history saved in browser localStorage
- Charts for daily calories, weekly averages, and weight trend
- Next.js + TypeScript + Recharts
- Docker support for local development

## Run locally

### Option 1: npm
```bash
npm install
npm run dev
```

Open http://localhost:3000

### Option 2: Docker
```bash
docker compose up --build
```

## Next steps
- Add Supabase auth and sync
- Add server-side database for history
- Add Sunday reminder via n8n webhook or cron flow
- Add AI weekly summary using local LLM or API
