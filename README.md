# KALA

A social network for artists and art lovers, built around ranked collections. People connect through what they collect.

This repository holds the shared code for KALA on web, Android and iOS. The web app works today as a **demo**: sample people and artworks, with everything you do kept in your own browser. There is no server or real sign-in yet.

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

Use **Switch person** at the top of the demo to act as any sample person, including the moderator (KALA team).

## Layout

| Folder | What it holds |
| --- | --- |
| `apps/web` | The web app (React, Vite, Tailwind CSS) |
| `packages/types` | Data types, art forms, interests, report reasons |
| `packages/schemas` | Validation shared by every client |
| `packages/business-logic` | Limits, matching and feed ranking, notification grouping |
| `packages/api-client` | `KalaApi`, the one interface screens talk to, and its demo implementation |
| `packages/design-tokens` | KALA's colours and typeface |
| `packages/analytics` | The list of event names |

Screens only use `KalaApi` (`packages/api-client/src/contract.ts`). Connecting Supabase means writing a second implementation of it and choosing that one in `apps/web/src/lib/api.tsx`. In the demo, privacy rules run in the browser. In the real app they must be enforced by row-level security in the database.

## Not built yet

- Supabase database, sign-in by email link or Google, and file storage
- Android and iOS apps (`apps/mobile`)
- KALA Daily, Challenges, Circles, Feedback and Collaboration (release R2)
- Email and push notifications, account suspension and appeals
- In ranking: reserved places for emerging artists and cross-discipline matches
- Final legal text: the pages under `/legal` are drafts for a lawyer to review
