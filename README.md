# Ship It Shop — Vercel Agent Foundations Certification

A Next.js e-commerce app used as the hands-on project for the [Vercel Agent Foundations Certification](https://ship-sf-agent-foundations-docs.vercel.app/docs). The storefront brand is **Ship It Shop**; the backend it talks to is the Vercel Swag Store API.

The repo has two layers:

1. **A working storefront** — products, search, product pages, cart, promotions, and categories, backed by the live Vercel Swag Store API. There is no local product or cart database; reads happen in Server Components and mutations go through Server Actions, so the deployment-protection secret never reaches the client.
2. **Shopping & Store Admin Agents** — two separate AI agents (`lib/agent.ts`, `lib/tools.ts`, `lib/workflows/*`, the `/api/chat*` and `/api/admin/chat*` routes). The shopping agent helps customers find products and file returns. The admin agent helps store employees analyze tickets, returns, stock and sales. See [Agents](#agents).

## Tech stack

- **Next.js 16** (App Router) with **React 19**
- **TypeScript** (`strict`), `@/*` path alias → project root
- **Tailwind CSS v4** + **shadcn/ui** (new-york style); `lucide-react` icons
- **AI SDK 7** (`ai`, `@ai-sdk/react`, `@ai-sdk/workflow`), **Vercel Workflows** (`workflow`), and **Vercel Sandbox** (`@vercel/sandbox`) for the agents
- **pnpm** (see `package.json` and `pnpm-lock.yaml`)

## Getting started

Prerequisites: Node.js 22+, [pnpm](https://pnpm.io) 11+ and the [Vercel CLI](https://vercel.com/docs/cli).

```bash
pnpm install
vercel link
vercel env pull .env.local   # BYPASS_SECRET, API_BASE_URL and VERCEL_OIDC_TOKEN
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

`vercel env pull` gets only the variables that your Vercel project has. If `BYPASS_SECRET` is not there, add it to `.env.local`.

The storefront only needs `BYPASS_SECRET` to run. The agents also need `VERCEL_OIDC_TOKEN`. This token expires. If both agents fail locally, run `vercel env pull .env.local` again.

## Environment variables

| Variable               | Required         | Purpose                                                                                                                                                                                          |
| ---------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `BYPASS_SECRET`        | Yes              | Vercel deployment-protection bypass secret. Sent as the `x-vercel-protection-bypass` header (and query param) on every Swag Store API call. Server-only — never give it a `NEXT_PUBLIC_` prefix. |
| `API_BASE_URL`         | No               | Override the backend API base URL. Defaults to `https://vercel-agentic-swag-store-api.vercel.app/api`.                                                                                           |
| `AI_GATEWAY_API_KEY`   | Optional (local) | Vercel AI Gateway API key. Not needed when linked to a Vercel project via `vercel link` / OIDC.                                                                                                  |
| `VERCEL_OIDC_TOKEN`    | Yes (agents)     | Short-lived token from `vercel env pull`. Authenticates the AI Gateway and Vercel Sandbox locally; provided automatically on Vercel.                                                             |
| `NEXT_PUBLIC_SITE_URL` | No               | Public site URL used for metadata. Defaults to `http://localhost:3000`.                                                                                                                          |

`.env.local` is gitignored; `.env.example` is the redacted template.

## Scripts

| Command       | Description                                    |
| ------------- | ---------------------------------------------- |
| `pnpm dev`    | Start the dev server on http://localhost:3000  |
| `pnpm build`  | Production build                               |
| `pnpm start`  | Serve the production build                     |
| `pnpm lint`   | Check the code with oxlint and fix what it can |
| `pnpm format` | Format the code with oxfmt                     |

There is no test framework configured. A pre-commit hook runs the linter, the formatter and the type check. Commit messages must follow [Conventional Commits](https://www.conventionalcommits.org).

## Project structure

```
app/
  (store)/                 # storefront route group
    page.tsx               # / — home (force-static, revalidate 60)
    search/                # /search — dynamic, reads ?q & ?category
    products/[param]/      # /products/:idOrSlug — SSG product detail
  admin/                   # /admin dashboard + /admin/login (demo auth)
  api/
    chat/route.ts          # customer chat
    chat/[id]/stream/      # reconnect to a running shopping reply
    admin/chat/route.ts    # admin agent chat (signed-in only)
    admin/chat/[id]/stream/ # reconnect to a running admin reply
  layout.tsx               # synchronous root layout (keeps routes statically renderable)
lib/
  api.ts                   # typed fetch wrapper for the Swag Store API (server-only)
  types.ts                 # shared API/domain types
  format.ts                # formatPrice() — API prices are integer cents
  cart-token.ts            # httpOnly cart_token cookie helpers
  cart-actions.ts          # 'use server' cart mutations (updateTag('cart'))
  admin-auth.ts            # demo admin auth constants
  admin-actions.ts         # 'use server' admin login/logout
  agent.ts, tools.ts       # Shopping and Store Admin agents + agents tools
  workflows/               # chat / admin-chat / return flows
  sandbox.ts               # Vercel Sandbox for the admin agent
  admin-memory.ts          # saved facts per admin user
  chat-request.ts          # checks on every chat request
  chat-errors.ts           # error texts for the chats
hooks/
  use-workflow-chat.ts     # chat state, saved chat and reconnect
proxy.ts                   # sign-in check for /admin and /api/admin
components/
  cart-*.tsx               # cart provider, button, and sheet (client)
  agent-chat.tsx, admin-agent-chat.tsx, ai-elements/   # chat UI
  shopping-agent/, admin-agent/   # tool result components
  header, footer, product-*, promo-banner, category-showcase, ...
```

## How it works

### Storefront & data layer

`lib/api.ts` is a typed `fetch` wrapper that talks to the live Swag Store API and injects the `BYPASS_SECRET`. It's server-only by convention. Read endpoints use ISR (`next: { revalidate: 300, tags: [...] }`); stock checks and all cart endpoints use `cache: 'no-store'`. Cart mutations run as Server Actions and call `updateTag('cart')`.

The cart UUID issued by the API is stored in an `httpOnly` `cart_token` cookie (`lib/cart-token.ts`). `components/cart-provider.tsx` hydrates the cart on the client at mount and uses `useOptimistic` for snappy updates, so the root layout can stay synchronous and routes can render statically.

Render modes: `/` is **static** (`force-static`, `revalidate = 60`), `/products/[param]` is **SSG** (`generateStaticParams` + `generateMetadata`), and `/search` is **dynamic** (it reads `searchParams`).

### Admin

`/admin` is gated behind `/admin/login` with a simple demo cookie set by `lib/admin-actions.ts`. The dashboard hosts the admin agent chat UI, which posts to `/api/admin/chat`. That route checks admin cookie and returns 401 if it is missing.

### Agents

|              | Shopping agent                                                           | Store admin agent                                                                   |
| ------------ | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| Where        | Robot icon in the store header                                           | `/admin`, after sign-in                                                             |
| Tools        | `searchProducts`, `getAllCategories`, `getProductDetails`, `returnOrder` | Tickets, returns, stock, sales, product search, `bash`, `saveMemory`, `flushMemory` |
| Store access | Reads products and orders, files returns                                 | Read-only                                                                           |

- **Models:** both agents call a model through Vercel AI Gateway. Set the model ids in `lib/agent.ts`.
- **Durable chats:** each message starts one Vercel Workflow run. After a page refresh, the chat reconnects to the same run.
- **Returns:** `returnFlow` runs in the background. It notifies the customer, pre-authorizes the refund and files the return. The notification is only a server log in this demo.
- **Repeat returns:** a second return for the same order is blocked for 30 days. If a return fails, the customer can try again. A return always includes the full order.
- **Calculations:** the admin agent calculates with `bash` in a Vercel Sandbox. The sandbox has no network access and gets no secrets.
- **Memory:** the admin agent saves lasting facts in one file per user, with at most 5,000 characters. It deletes them only when the employee asks. It refuses secrets and personal data that it recognizes.

Known limits of this demo:

- The return tool does not check who owns an order. Anyone who knows an order id can return that order.
- The admin sign-in is not suitable for production.
- All admin users share one sandbox.

## Deployment

Deploys to [Vercel](https://vercel.com). In the project's environment variables set `BYPASS_SECRET` (and `AI_GATEWAY_API_KEY` if you are using a provided key instead of Vercel OIDC). On Vercel, AI Gateway and Sandbox use the project's OIDC identity, so do not set `VERCEL_OIDC_TOKEN` there. `images.remotePatterns` in `next.config.mjs` is whitelisted for the Vercel Blob hosts the API serves product images from — add hostnames there if the API starts returning images from a new domain.
