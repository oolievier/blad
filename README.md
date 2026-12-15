# Blad

Je eigen rustige leesplek voor pdf's. Upload documenten, lees ze zonder afleiding, en deel ze privé of openbaar. Volledig vanaf nul gebouwd met een eigen groen-wit thema — geen site-template of UI-kit gebruikt.

## Wat het kan

- Accounts: registreren, inloggen, uitloggen, naam wijzigen
- Pdf's uploaden (max 25 MB) en opslaan in Vercel Blob (privé)
- Eigen boekenkast met zoeken en filters (alles / mijn pdf's / openbaar / gedeeld met mij)
- Lezer met paginanavigatie, zoom, leesmodus en bewaarde leesvoortgang
- Per document: privé of openbaar, deel-link, en delen met een specifieke gebruiker
- Toegangscontrole op alle routes: privé documenten zijn alleen voor de eigenaar (of wie je toevoegt)

## Techniek

- Frontend: Vite + React + TypeScript, eigen CSS
- Backend: Vercel Serverless Functions (`/api`) in TypeScript
- Database: Neon Postgres (Vercel Marketplace), tabellen worden automatisch aangemaakt bij de eerste request
- Bestanden: Vercel Blob (private store, OIDC-koppeling)
- PDF-weergave: PDF.js

## Lokaal draaien

1. `npm install`
2. Kopieer `.env.example` naar `.env.local` en vul `DATABASE_URL` en `SESSION_SECRET` in.
   Met Vercel CLI: `npx vercel env pull .env.local`
3. `npx vercel dev` (start API op poort 3000 en de Vite-app op 5173 via de proxy).
   Of: `npm run dev` in één terminal en `npx vercel dev` in een andere.

## Deploy op Vercel

Het project is gekoppeld aan deze GitHub-repo. Elke push naar `main` deployt automatisch.

Benodigde environment variables (production, preview, development):

- `DATABASE_URL` — Neon Postgres verbindingsstring
- `BLOB_STORE_ID` + `VERCEL_OIDC_TOKEN` — automatisch toegevoegd door de gekoppelde Blob store
- `SESSION_SECRET` — willekeurige geheime sleutel voor sessie-cookies

## Repo

https://github.com/oolievier/blad (privé)
