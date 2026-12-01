<div align="center">

<img src="apps/web/public/illustrations/logo.png" alt="Barber Booking logo" width="110" />

# Barber Booking

**Find a barber, see real prices and open hours, and book a time slot in under a minute.**
Barbers run their shop from a dashboard, admins keep the platform clean, and an AI assistant answers questions from
the platform's own data.

![Next.js](https://img.shields.io/badge/Next.js_16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL_+_pgvector-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini_RAG-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white)
![Playwright](https://img.shields.io/badge/Tested_with_Playwright-2EAD33?style=for-the-badge&logo=playwright&logoColor=white)

[Features](#-features) · [Architecture](#-architecture) · [Tech stack](#-tech-stack) · [Testing](#-testing-playwright--vitest) ·
[Getting started](#-getting-started) · [Screenshots](#-screenshots)

</div>

---

## ✨ Why this project

Booking a haircut in Pakistan still mostly means calling a shop or walking in and waiting. Barber Booking puts every
shop's services, prices, staff, opening hours and reviews in one place, shows only slots that are actually free, and
makes double-booking impossible at the database level.

It is a complete, production-style full-stack app with **four roles**, an **admin panel**, a **RAG chatbot**, and
**58 Playwright end-to-end tests** on top of 200+ unit and API test files. It runs entirely on **free services**.

---

## 🚀 Features

### 👤 Guests
- **Search and filter** shops by name, area or city, service category, price range, rating and "open now"
- **List and map views** (Leaflet + OpenStreetMap), **"Near me"** sorting by distance, sort by rating, price or distance
- **Shop pages** with cover, logo, photo gallery, services and prices, staff, weekly hours, live "Open now · closes 9:00 pm",
  location map with directions, and reviews with the shop's public replies
- **Help centre**, About, Contact, Terms and Privacy pages, SEO metadata, sitemap and Open Graph images
- **Light and dark mode**, fully responsive from 360 px phones to 1440 px desktops

### 💇 Customers
- **4-step booking flow:** services → barber (or "any available barber") → date and time → confirm with a note
- **Real-time free slots** on a 15-minute grid that respect opening hours, time off, minimum notice and existing bookings
- **My bookings** (upcoming and past): view details, **reschedule**, **cancel** (up to 2 hours before), book again
- **Reviews:** 1–5 stars and a comment for completed visits, editable for 7 days; report abusive reviews
- **Favourites**, **profile** editing, **notification bell** and **emails** for confirmations, changes and reminders
- **Email verification**, **forgot / reset password**, optional **Sign in with Google**

### ✂️ Barbers (shop owners)
- **6-step onboarding wizard:** details → address and map pin → opening hours → services → photos → submit for approval
- **Dashboard:** today's bookings, pending requests, this week, average rating, next customer, today's schedule
- **Bookings:** filter by date, status, barber or customer; **confirm, complete, mark no-show or cancel** with a reason
- **Calendar view** and **walk-in bookings** that block the slot for online customers
- **Services** (prices, durations, categories, visibility, ordering), **staff** (photos, which services each offers),
  **opening hours and time off**, **booking rules** (auto-confirm, minimum notice, how far ahead)
- **Photos** uploaded straight to Cloudinary (logo, cover, up to 10 gallery photos)
- **Reviews inbox** with rating summary and public replies

### 🛡️ Admins
- **Dashboard** with platform stats, bookings-over-time chart (30 days / 90 days / 12 months, with table view) and top shops
- **Shop approval workflow:** review submitted shops, then **approve, reject, suspend or reactivate**; the owner is emailed
- **Users:** search, filter by role and status, deactivate or reactivate accounts
- **All bookings**, **moderation** of reported reviews and photos, **categories and cities**
- **Chatbot knowledge base:** upload a PDF / Markdown / text file, see indexing status, read chat logs and unanswered questions
- **Activity log** of every admin action

### 🤖 AI assistant (RAG chatbot)
- Answers questions about **how the platform works** and **specific shops** (services, prices, hours, staff, location)
- **Streams** the answer token by token, cites **numbered sources** that link to the shop or help page
- Grounded in the platform's own data only: says *"I don't know"* instead of inventing shops, prices or policies
- Thumbs up / down feedback, guest and logged-in use, rate limited, never sees customer data

---

## 🏗️ Architecture

```mermaid
flowchart LR
    U(["🌐 Browser"])

    subgraph WEB["apps/web · Next.js 16 (App Router)"]
        direction TB
        RSC["Server Components<br/>+ Cache Components"]
        PX["proxy.ts<br/>route protection (JWT · jose)"]
        RW["/api/* rewrite"]
    end

    subgraph API["apps/api · Express 5"]
        direction TB
        R["routes → controller"] --> S["service<br/>(rules + ownership checks)"] --> REPO["repository<br/>(Drizzle ORM)"]
        CHAT["RAG pipeline<br/>(LangChain.js)"]
        NOTIF["notifier<br/>(bell + email)"]
        JOBS["jobs: reminders,<br/>re-index shops"]
    end

    DB[("PostgreSQL<br/>+ pgvector · btree_gist · pg_trgm")]
    CLD["☁️ Cloudinary<br/>images"]
    LLM["✨ Gemini<br/>chat + embeddings<br/>(Groq fallback)"]
    MAIL["📧 Email<br/>SMTP / Resend"]
    CRON["⏱️ GitHub Actions cron"]

    U -->|"one origin, first-party cookies"| WEB
    RW --> R
    RSC --> R
    REPO --> DB
    CHAT --> DB
    CHAT --> LLM
    NOTIF --> MAIL
    U -.->|"signed direct upload"| CLD
    CRON -->|"x-cron-secret"| JOBS
```

**Monorepo** (npm workspaces):

```text
apps/
  web/        Next.js 16 frontend: App Router, Tailwind CSS 4, shadcn/ui, TanStack Query
  api/        Express REST API: modules/<feature>/{routes,controller,service,repository}.ts
packages/
  shared/     Zod schemas, enums and route rules shared by both apps
e2e/          Playwright: functional + accessibility specs, README screenshots, recorded walkthrough
docs/         Architecture, build plan, per-phase specs and code reviews
```

### Key design decisions

| Concern | How it is solved |
|---|---|
| **No double-booking** | A PostgreSQL `EXCLUDE USING gist` constraint on `(staff_id, tstzrange(starts_at, ends_at))` for pending and confirmed bookings. The race is settled by the database itself; a clash returns **409 `SLOT_TAKEN`** and the UI offers the next slot |
| **Slot engine** | Duration = sum of the chosen services → candidate barbers who offer all of them → opening hours minus time off → 15-minute grid → remove overlaps, minimum notice and the booking horizon. "Any barber" tries each free barber in a savepoint |
| **Auth** | Own JWT auth: 15-minute access token + rotating 7-day refresh token (hashed, reuse detection), `httpOnly` cookies. The browser only talks to the Next.js origin and `/api/*` is rewritten to Express, so cookies stay first-party across Vercel and Render |
| **Role-based access** | `proxy.ts` guards pages per role; Express adds `authenticate` + `authorize(role)`, and **ownership is checked in every service**. Every route has a Supertest **403** case |
| **Layering** | `routes → controller → service → repository → db`, one way only. Zod validates every request; errors always look like `{ "error": { "code", "message", "details" } }` |
| **RAG without a vector DB** | Embeddings (Gemini, 768 dims) live in Postgres with **pgvector** and an HNSW cosine index. One LLM call rewrites the question and extracts filters (city, service, max price); retrieval is filtered and thresholded; answers stream over **Server-Sent Events** with citations |
| **Keeping the bot fresh** | Any change to a shop's profile, hours, services or staff queues a re-index; approving, suspending or rejecting a shop adds or removes its chunks |
| **Time and money** | Stored in UTC and shown in the shop's time zone (`Asia/Karachi`); money is `numeric(10,2)` PKR |
| **Images** | The API signs an upload, the browser uploads straight to Cloudinary, and the API verifies the asset before saving it. Delivery uses Cloudinary transforms + `next/image` |
| **Notifications** | Booking, review and shop-status events create bell notifications and emails after the transaction commits; a failed email never fails a request. Reminders are claimed with `FOR UPDATE SKIP LOCKED`, so they are never sent twice |
| **Resilience** | Gemini falls back to Groq, with a circuit breaker. If the chatbot is down, nothing else is affected |

### Booking lifecycle

```mermaid
stateDiagram-v2
    [*] --> pending: customer books (manual-confirm shop)
    [*] --> confirmed: auto-confirm shop or walk-in
    pending --> confirmed: barber confirms
    pending --> cancelled: customer or barber cancels
    confirmed --> completed: barber marks completed (after start)
    confirmed --> no_show: barber marks no-show (after start)
    confirmed --> cancelled: cancel (customer up to 2 h before)
    completed --> [*]: customer can leave a review
```

### RAG answer flow

```mermaid
sequenceDiagram
    participant B as Browser (chat widget)
    participant A as Express /api/v1/chat
    participant G as Gemini
    participant P as Postgres + pgvector
    B->>A: question (+ session history)
    A->>G: rewrite as a standalone question + extract filters
    A->>G: embed the question (768-d)
    A->>P: top 6 chunks by cosine distance (shop + help-centre data)
    alt best match below threshold
        A-->>B: "I don't know the answer to that yet" + link to Help
    else grounded answer
        A->>G: answer using the context only, cite [n]
        G-->>A: token stream
        A-->>B: SSE: meta → tokens → sources → done
    end
```

---

## 🧰 Tech stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js 16 (App Router, Server Components, Cache Components), React 19, TypeScript, Tailwind CSS 4, shadcn/ui (Radix), TanStack Query, React Hook Form + Zod, react-leaflet, Recharts, lucide-react, next-themes |
| **Backend** | Node.js 22, Express, Zod, Drizzle ORM, pino, helmet, express-rate-limit, bcrypt, jsonwebtoken, multer, Nodemailer |
| **Database** | PostgreSQL 16 with `pgvector`, `btree_gist`, `pg_trgm` (Neon free tier or Docker locally) |
| **AI** | LangChain.js, Google Gemini (chat + `gemini-embedding-001`), Groq as fallback |
| **Services** | Cloudinary (images), OpenStreetMap + Nominatim (maps, geocoding), SMTP / Resend (email), Google OAuth (optional) |
| **Testing** | Playwright (E2E + video), axe-core (accessibility), Vitest, Testing Library, Supertest |
| **Tooling** | npm workspaces, ESLint (type-checked), Prettier, GitHub Actions (CI + cron), Docker Compose |

**Design system:** a classic barbershop look: deep charcoal, brass-gold accents and warm stone neutrals, Playfair
Display headings with Inter body text, soft shadows, and WCAG AA contrast checked in both themes.

---

## 🧪 Testing (Playwright + Vitest)

The whole app was tested end to end in a real browser with **Playwright**, against a production build, a real
database and the live Gemini model.

| Suite | What it covers | Result |
|---|---|---|
| `e2e/tests/01-public` | Home, search and filters, shop page, 404, static pages, guest redirects, dark mode, **no horizontal scroll at 360 px** | ✅ |
| `e2e/tests/02-auth` | Register, validation, duplicate email, wrong password, role homes + **403 between roles**, forgot password, profile | ✅ |
| `e2e/tests/03-booking-flow` | **Full journey:** guest signs up from "Book now" → books → barber confirms → customer sees it and gets a notification → barber completes → customer reviews (checked in the UI and the API) | ✅ |
| `e2e/tests/04-barber` | Services CRUD, staff, hours, calendar, walk-ins, review replies, **Cloudinary logo and cover upload**, settings | ✅ |
| `e2e/tests/05-admin` | Dashboard, **approve a pending shop** (then publicly searchable), users, all admin pages, categories | ✅ |
| `e2e/tests/06-chatbot` | Live RAG answers about booking and about a specific shop's hours | ✅ |
| `e2e/tests/07-a11y` | **axe-core** on 9 key pages in **light and dark** mode: no serious or critical violations | ✅ |

**58 / 58 Playwright tests pass**, alongside ~200 Vitest and Supertest files (595 web unit tests, API tests with a
403 case for every route). Testing found and fixed six real bugs, including a mobile header overflow, sign-up losing
the "return to booking" link, manual map coordinates being reformatted while typing, and low-contrast red text in
dark mode.

Playwright also produced the **screenshots below** and a **narrated walkthrough video** (`e2e/showcase/`) with a
visible cursor, captions and title cards, converted with ffmpeg (`npm run e2e:video`).

```bash
npm run e2e               # functional + accessibility suite
npm run e2e:screenshots   # README screenshots → e2e/screenshots
npm run e2e:showcase      # record the walkthrough
npm run e2e:video         # → e2e/videos/*.mp4 (1.5x by default; pass a speed, e.g. -- 2.25)
```

> The E2E helpers edit the database (moving a booking into the past, verifying an email), so they only run with
> `E2E_ALLOW_DB=1` and refuse anything that looks like production.

---

## 🏁 Getting started

**Prerequisites:** Node.js 22, a PostgreSQL 16 database with pgvector (a free [Neon](https://neon.tech) branch, or
`docker compose up -d`), and free API keys for Gemini and Cloudinary.

```bash
git clone <your-fork-url> barber-booking && cd barber-booking
npm install
cp .env.example .env          # fill in DATABASE_URL, JWT secrets, GOOGLE_API_KEY, CLOUDINARY_*
npm run db:migrate
npm run db:seed               # demo shops, users, bookings and reviews
npm run chat:index -w @barber/api   # embed the help centre and shops for the chatbot
npm run dev                   # web on http://localhost:3000, API on :4000
```

**Demo accounts** (password `Demo@12345`, or `SEED_DEMO_PASSWORD`):

| Role | Email |
|---|---|
| Admin | `admin@demo.com` |
| Barber (Fade Studio) | `barber@demo.com` |
| Customer | `customer@demo.com` |

**Scripts:** `npm run dev` · `npm run build` · `npm run lint` · `npm run typecheck` · `npm test` · `npm run e2e` ·
`npm run db:migrate` · `npm run db:seed` · `npm run eval -w @barber/api` (chatbot quality check, 30 questions)

> All environment variables are documented in [`.env.example`](.env.example). Every service used has a free tier.

---

## 📚 Documentation

| Document | Contents |
|---|---|
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Stack, structure, conventions, booking algorithm, auth, RAG design |
| [`docs/BUILDPLAN.md`](docs/BUILDPLAN.md) | The 13-phase build plan with tasks and acceptance criteria |
| [`docs/specs/`](docs/specs) | One specification per phase, written and approved before coding |
| [`docs/reviews/`](docs/reviews) | An independent code review for every phase |

The project was built phase by phase (**spec → build → independent review**) from setup and database through auth,
shops, booking, reviews, notifications, admin, the RAG chatbot and a final polish and accessibility pass.

---

## 📸 Screenshots

<table>
  <tr>
    <td width="50%"><img src="e2e/screenshots/01-home.png" alt="Home page with search, service categories and top-rated barbershops" /><p align="center"><b>Home</b>: search, categories and top-rated shops</p></td>
    <td width="50%"><img src="e2e/screenshots/04-shop-page.png" alt="Fade Studio shop page with gallery, services, hours, map and reviews" /><p align="center"><b>Shop page</b>: services, hours, map and reviews</p></td>
  </tr>
  <tr>
    <td><img src="e2e/screenshots/07-booking-slots.png" alt="Booking flow showing free time slots for the selected date" /><p align="center"><b>Booking</b>: live free slots on a 15-minute grid</p></td>
    <td><img src="e2e/screenshots/06-chat-assistant.png" alt="AI assistant answering with Fade Studio prices and a cited source" /><p align="center"><b>AI assistant</b>: grounded answers with sources</p></td>
  </tr>
  <tr>
    <td><img src="e2e/screenshots/10-barber-dashboard.png" alt="Barber dashboard with stats, next customer and today's schedule" /><p align="center"><b>Barber dashboard</b>: stats, next customer, schedule</p></td>
    <td><img src="e2e/screenshots/15-admin-dashboard.png" alt="Admin dashboard with platform stats, bookings chart and top shops" /><p align="center"><b>Admin dashboard</b>: stats, bookings chart, top shops</p></td>
  </tr>
</table>

More in [`e2e/screenshots/`](e2e/screenshots): shop map, help centre, barber calendar and bookings, admin shops and
users, dark mode and mobile.

<div align="center">

**Built with Next.js, Express, PostgreSQL and Gemini · Tested with Playwright**

</div>
