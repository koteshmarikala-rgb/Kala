# KALA

A theatre for creativity, where everyone can take the stage or enjoy the show. People gather in **theatres** (a university, a company, a city, a group), share work on their stages, take on **challenges**, answer each other's work with **interpretations**, and rank what they love in **collections**. Connected people can write to each other in **Messages**, and shared videos play in **Watch**.

This repository holds the shared code for KALA on web, Android and iOS. The web app runs in two ways: as a **demo** with sample people, kept in your own browser, or connected to a **Supabase** database with real accounts.

## Run it

You need Node 22 and pnpm.

```
pnpm install
pnpm dev          # opens the web app at http://localhost:5173
pnpm test         # rules and demo backend
pnpm typecheck
pnpm build        # the web app, in apps/web/dist
pnpm build:demo   # the whole demo as one HTML file, in apps/web/dist-demo
```

## Connect it to Supabase

1. In a new, empty Supabase project, run every file in `supabase/migrations`, in order, once.
2. Under Authentication, URL Configuration, set the Site URL to the app's address and add `<address>/**` to the Redirect URLs.
3. Copy `apps/web/.env.example` to `apps/web/.env.local` and fill in the project URL and the **publishable** key. Never use the secret or service_role key.

To make someone a moderator, run `insert into public.admins (user_id) select id from public.profiles where username = 'their_username';` in the SQL Editor.

Database changes always go in a new migration file. To test them you need Docker:

```
npx supabase start
pnpm test:database   # privacy rules, against the local copy
```

## The demo

Use **Switch person** at the top of the demo to act as any sample person, including the moderator (KALA team).

## Layout

| Folder | What it holds |
| --- | --- |
| `apps/web` | The web app (React, Vite, Tailwind CSS) |
| `packages/types` | Data types, art forms, interests, report reasons |
| `packages/schemas` | Validation shared by every client |
| `packages/business-logic` | Limits, matching and feed ranking, notification grouping |
| `packages/api-client` | `KalaApi`, the one interface screens talk to, with its Supabase and demo implementations |
| `supabase` | Database tables, privacy rules and matching, as migrations |
| `packages/design-tokens` | KALA's colours and typeface |
| `packages/analytics` | The list of event names |

Screens only use `KalaApi` (`packages/api-client/src/contract.ts`). Without the two settings above, `apps/web/src/lib/api.tsx` chooses the demo. In the demo, privacy rules run in the browser. In Supabase, row-level security in the database enforces them.

Matching is computed in the database for Supabase, and in `packages/business-logic` for the demo. Change both together.

Messages can only be read through the functions in `supabase/migrations/20261223000005_messages_watch.sql`, never straight from the table. An open conversation checks for new messages every 5 seconds.

## Not built yet

- Sign-in with Google
- Android and iOS apps (`apps/mobile`)
- Shared projects, events and exhibitions in theatres (phases 3 to 5 of the theatre plan)
- Counting visits, so that return rates can be measured
- KALA Daily and Feedback
- Email and push notifications, account suspension and appeals
- A log of which recommendations were shown, for tuning
- In ranking: reserved places for emerging artists and cross-discipline matches
- Final legal text: the pages under `/legal` are drafts for a lawyer to review
