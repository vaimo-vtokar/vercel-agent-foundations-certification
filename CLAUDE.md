# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

Package manager is **pnpm** (see `package.json` and `pnpm-lock.yaml`).

- `pnpm dev` — start the Next.js dev server on http://localhost:3000
- `pnpm build` — production build
- `pnpm start` — serve the production build
- `pnpm lint` — validate code
- `pnpm format` — format code

There is no test framework wired up. The pre-commit hook runs lint-staged, `next typegen` and `tsc --noEmit`. commitlint checks the commit message (Conventional Commits, allowed types in `commitlint.config.ts`).

## Stack

- **Next.js 16** App Router with **React 19**
- **TypeScript** with `strict: true`, `@/*` path alias maps to the project root
- **Tailwind CSS v4** (PostCSS plugin); theme tokens are CSS variables defined in `app/globals.css`
- **shadcn/ui** (new-york style, neutral base) — components live in `components/ui/`, generator config in `components.json`. Use `cn()` from `lib/utils.ts` for class merging
- **AI SDK 7** (`ai`, `@ai-sdk/react`, `@ai-sdk/workflow`), **Vercel Workflows** (`workflow`), and **Vercel Sandbox** (`@vercel/sandbox`) run the two agents (see [Agents](#agents))
- **lucide-react** for icons

## Environment

`.env.local` (gitignored) holds:

- `BYPASS_SECRET` — required. Sent as the `x-vercel-protection-bypass` header on every API call. Must never be exposed to the client (no `NEXT_PUBLIC_` prefix).
- `VERCEL_OIDC_TOKEN` — from `vercel env pull .env.local`; authenticates AI Gateway and Vercel Sandbox locally. It is short-lived: if both agents fail, pull it again.
- `API_BASE_URL` — optional. Defaults to `https://vercel-agentic-swag-store-api.vercel.app/api` in `lib/api.ts`.
- `AI_GATEWAY_API_KEY` — optional. Local alternative to OIDC for AI Gateway.
- `NEXT_PUBLIC_SITE_URL` — optional. Public site URL for metadata. Defaults to `http://localhost:3000`.

`.env.example` is the redacted template for new developers.

## Architecture

The storefront brand is **Ship It Shop** (metadata, header, homepage copy). The store is backed by the live **Vercel Swag Store API** (no local product/cart database). The protection-bypass secret stays server-side: every API read happens in a Server Component or Server Action, every cart mutation goes through a Server Action, and the cart token cookie is `httpOnly`.

### Data layer (`lib/`)

- `lib/types.ts` — pure type module re-exporting the API schemas (`Product`, `CartWithProducts`, `CartItemWithProduct`, `Promotion`, `Category`, `StockInfo`, `StoreConfig`). Both server and client modules import from here. Also exports the `CATEGORY_SLUGS` const tuple used by the category filter.
- `lib/api.ts` — typed `fetch` wrapper. Functions: `getProducts`, `getProductById`, `getProductStock`, `getCategories`, `getPromotion`, `getStoreConfig`, `cartCreate`, `cartGet`, `cartAdd`, `cartUpdate`, `cartRemove`, `getOrder`, `createReturn`, `preauthorizeRefund`, `notifyReturnInProcess` (only a server log) and the `getBackOffice*` reads for the admin agent. **Server-only** by convention (reads `process.env.BYPASS_SECRET`). Throws `ApiRequestError` on non-200/`success:false` responses.
- `lib/cart-token.ts` — `getOrCreateCartToken()`/`getCartToken()`/`createCartToken()`/`clearCartToken()` using `next/headers`. Stores the API-issued cart UUID in an `httpOnly` cookie `cart_token` with a 30-day max-age.
- `lib/cart-actions.ts` — `'use server'` actions: `getCartAction`, `addToCartAction`, `updateCartItemAction`, `removeCartItemAction`, `getProductStockAction`. Each cart mutation calls the API and `updateTag('cart')`. The first add lazily creates the cart on the server.
- `lib/format.ts` — `formatPrice(cents, currency)` using `Intl.NumberFormat`. **API prices are integers in cents**, so always pass them through this helper.
- `components/cart-provider.tsx` — Client `CartProvider` that hydrates the cart on mount by calling `getCartAction()` (so the layout can stay synchronous and routes can be statically rendered). Mutations dispatch through Server Actions inside `startTransition`, with `useOptimistic` for snappy UI.

### Agents

Two separate agents with separate tools, routes, workflows and saved chats. Never give the shopping agent an admin tool.

| | Shopping (header robot icon) | Store admin (`/admin`) |
| --- | --- | --- |
| Agent (`lib/agent.ts`) | `createShoppingAgent` | `createAdminAgent` |
| Tools (`lib/tools.ts`) | `shoppingTools` | `adminTools(userId)` |
| Workflow (`lib/workflows/`) | `chatFlow`, `returnFlow` | `adminChatFlow` |
| Route | `/api/chat` | `/api/admin/chat` (signed-in only) |
| UI | `components/agent-chat.tsx` | `components/admin-agent-chat.tsx` |

- Every message starts one workflow run. `[id]/stream` reconnects to it after a refresh; `hooks/use-workflow-chat.ts` keeps the messages and run id in `localStorage`.
- `lib/workflows/reply.ts` closes every reply and writes a failure code to the stream. `lib/chat-errors.ts` turns the code into text. Agents must stream with `preventClose: true`.
- `lib/chat-stream.ts` serves both `[id]/stream` routes. It refuses the run of another workflow, so one chat can not read the other.
- `proxy.ts` guards `/admin` and `/api/admin`. The admin routes also check the sign-in themselves.
- `lib/chat-request.ts` checks everything the browser sends (roles, part types, tools, sizes).
- A `"use step"` function must be declared above the `tool({ execute })` that uses it.
- `lib/sandbox.ts` — the admin sandbox, without network access. Commands run in `/vercel/sandbox/workspace`. Store data goes to its `memories` folder and is removed after an hour. This is not the employee memory folder, `/vercel/sandbox/memories`: never point the two at the same path. Never pass secrets into it.
- `lib/admin-memory.ts` — one memory file per user in `/vercel/sandbox/memories`, at most 5,000 characters. Only `flushMemory` deletes it, and `findPrivateData` blocks secrets and personal data.
- `returnFlow` runs once per order: the hook token `return:<orderId>` blocks a second one for 30 days. A failed return releases the token, so the customer can try again.
- Steps that write to the store API send their `stepId` as the `idempotency-key`. The API ignored it for refund pre-authorizations when tested (December 2026).

### Caching strategy

Classic App Router (Cache Components / `'use cache'` are intentionally **not** used).

- Read endpoints (`getProducts`, `getProductById`, `getCategories`, `getPromotion`, `getStoreConfig`) pass `next: { revalidate: 300, tags: [...] }` to `fetch`. Tags: `products`, `product:{id}`, `categories`, `promotion`, `store-config`.
- `getProductStock` uses `cache: 'no-store'` so the indicator reflects live inventory.
- All cart endpoints use `cache: 'no-store'`. Mutations call `updateTag('cart')`, primarily for navigation re-renders — same-page UI relies on the action's return value + `useOptimistic`.

### Routes (App Router)

- `/` (`app/(store)/page.tsx`) — **Static** (`○`). Synchronous parent component renders three siblings (`<PromoBanner />`, `<FeaturedProducts />`, `<CategoryShowcase />`) so async children fan out in parallel. Each handles its own data fetch.
- `/search` (`app/(store)/search/page.tsx`) — **Dynamic** (`ƒ`, by necessity — uses `searchParams`). Reads `q` and `category`, fetches categories + products in parallel via `Promise.all`, and renders results inline (no `Suspense`). Loading feedback is a spinner inside `<SearchForm />` driven by `useTransition`.
- `app/(store)/search/search-form.tsx` — Client. `next/form` `<Form>` for the no-JS fallback, debounced 300ms `router.replace` wrapped in `startTransition` once `q.length >= 3` (or back to empty), `<Select>` from shadcn for the category dropdown.
- `/products/[param]` (`app/(store)/products/[param]/page.tsx`) — **SSG** (`●`). The `param` accepts both product **id** and **slug** (the API resolves either). `generateStaticParams` enumerates products via `getProducts({ limit: 100 })`; `generateMetadata` builds title, description, and `openGraph`/`twitter` cards using `product.images`. The page renders product image, name, price, description server-side; the only client island is `<ProductPurchase />`.
- `app/(store)/products/[param]/product-purchase.tsx` — Client. Stock + qty selector + Add-to-Cart. Fetches stock on mount via `getProductStockAction`, polls every 30s. Initial render shows "Checking availability…" until the action resolves; this is the cost of keeping the product page statically renderable.
- `app/(store)/products/[param]/related-products.tsx` — Server, async. `getProducts({ category, limit: 8 })`, filters out the current product, slices to 4.
- `/admin` (`app/admin/page.tsx`) — **Static** (`○`), but `proxy.ts` redirects signed-out visitors to `/admin/login`. It holds only the chat UI and no store data.
- `/api/chat`, `/api/admin/chat` and their `[id]/stream` routes — **Dynamic** (`ƒ`). See [Agents](#agents).

### Layout

`app/layout.tsx` and `app/(store)/layout.tsx` are **synchronous** so they don't opt routes out of static rendering. The store layout mounts `<Header />` (server) — which contains `<CartButton />` (client) — `<Footer />`, `<CartProvider>` (no initial cart prop; provider hydrates client-side), `<CartSheet />`, and the shopping agent's `<AgentSidebar />`. `app/admin/layout.tsx` has none of these. `metadataBase`, `title.template`, and root `openGraph`/`twitter` defaults live in `app/layout.tsx`.

### Client / server split

Client components are kept minimal — only where state, effects, or browser APIs are required:
- `cart-provider.tsx`, `cart-button.tsx`, `cart-sheet.tsx` (cart state + UI)
- `app/(store)/products/[param]/product-purchase.tsx` (stock polling, qty, add-to-cart)
- `app/(store)/search/search-form.tsx` (input state + URL sync)
- `agent-chat.tsx`, `admin-agent-chat.tsx`, the `shopping-agent/` and `admin-agent/` components, and the chat hooks in `hooks/` (chat state + streaming)
- `app/admin/login/login-form.tsx` (sign-in form)

Everything else (`Header`, `Footer`, `ProductCard`, `ProductGrid`, `PromoBanner`, `CategoryShowcase`, `RelatedProducts`, every page) is a Server Component.

### Configuration quirks

- `next.config.mjs` whitelists `images.remotePatterns` for `**.public.blob.vercel-storage.com` and `**.vercel-storage.com` (where API product images live); add hostnames here if the API ever returns images from a new domain.
- `next.config.mjs` wraps the config in `withWorkflow()`, which compiles the `"use workflow"` and `"use step"` functions. Do not remove it.
- `typescript.ignoreBuildErrors` is `true`, so `pnpm build` does not check types. Run `pnpm exec tsc --noEmit`.
- `@vercel/analytics` only mounts when `NODE_ENV === 'production'` (see `app/layout.tsx`).
- The repo is linked to v0 (`https://v0.app/chat/projects/prj_X7UGePkFlLC33RuxWiTZySFDcSzO`); merges to `main` auto-deploy via Vercel. v0 may push commits directly. When deploying, set `BYPASS_SECRET` in the Vercel project's environment variables.
- The root layout is intentionally synchronous so it doesn't opt routes out of static. `pnpm build` should report `/` as `○` (Static), `/products/[param]` as `●` (SSG), and `/search` as `ƒ` (Dynamic). If you ever convert the layout to `async function` and `await` something that uses `cookies()`/`headers()`/`searchParams`, you will silently switch every route back to dynamic — verify the build output after layout changes.
