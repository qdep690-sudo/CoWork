# CoWorkMysore — Web Platform

Booking, coworking membership, enquiry, payment, and admin management platform for **CoWorkMysore** (2nd Floor, Suma Arcade, 1st Main Road, opposite Devi Hanumanthu, Saraswathipuram, Mysuru, Karnataka 570009).

---

## What the Project Does

- **Public Workspace & Room Showcase:** Landing page, meeting rooms, room detail pages, coworking plans, gallery, about, contact, and policy pages (with English and Kannada copy).
- **Meeting Room & Membership Checkout:** Real-time IST slot availability checks, 10-minute `HOLD` reservations, weekly recurring meeting bookings, coupon validation, Razorpay checkout, webhook verification, and downloadable PDF payment receipts (`jsPDF`).
- **Lead & Business Enquiries:** Tour booking requests, contact messages, and business service enquiries stored in PostgreSQL (`TourRequest`) with optional owner email alerts.
- **Member & Admin Portals:** Customer login (Email OTP and Google OAuth) for viewing/cancelling/rescheduling bookings and posting reviews, plus an Owner/Staff admin dashboard for booking approvals, walk-in bookings, blocked slots, spaces/plans/coupons, reports, site settings, and staff management.
- **Notifications & Reminders:** Email delivery via Resend and Nodemailer SMTP, WhatsApp notifications via Twilio / Meta WhatsApp Cloud API, and hourly reminder jobs (`/api/cron/reminders`).

---

## Tech Stack

This repository contains both a **split Vite + Express application** (`frontend/` + `backend/`) and a **Next.js App Router full-stack application** at the repository root (`.`):

- **Vite Frontend (`frontend/`):** React 19, TypeScript, Vite 8, React Router 7, Tailwind CSS 4, Framer Motion, GSAP, Radix UI, Lucide icons.
- **Express Backend (`backend/`):** Node.js, Express 4, TypeScript, Prisma 6 + PostgreSQL, Zod, `jose` (JWT cookies), `bcryptjs`, Razorpay SDK, `nodemailer`, `resend`, `twilio`, `jspdf`, `node-cron`, Vitest.
- **Next.js App (`.`):** Next.js 15 (App Router + Turbopack), React 19, TypeScript, Tailwind CSS 4, Prisma 6 + PostgreSQL, NextAuth v4, Vitest.
- **Deployment:** Configured for **Vercel Services** via root `vercel.json` (`frontend` + `backend` + `app`, with public rewrites routing `/api/(.*)` to `backend` and `/(.*)` to `frontend`, plus hourly Vercel Cron on `/api/cron/reminders`).

---

## Folder Structure

```text
CoWork/
├── backend/                 # Express API service
│   ├── prisma/              # Prisma schema & seed script (schema.prisma, seed.ts)
│   ├── src/
│   │   ├── app.ts           # Express app setup, CORS, webhooks, route mounting
│   │   ├── server.ts        # Local HTTP server & optional node-cron scheduler
│   │   ├── lib/             # Auth, availability, pricing, Prisma, Razorpay, email, WhatsApp, PDF
│   │   ├── routes/          # public, auth, checkout, account, admin, webhooks
│   │   └── __tests__/       # Backend Vitest suite
│   ├── package.json
│   └── tsconfig.json
├── frontend/                # Vite + React SPA service
│   ├── public/              # Static images and video assets
│   ├── src/
│   │   ├── App.tsx          # React Router routes
│   │   ├── components/      # UI sections, booking wizard, plans, admin dashboard
│   │   ├── lib/             # API client (api.ts), pricing, time, Razorpay helper, cache
│   │   └── pages/           # Route pages
│   ├── index.html
│   ├── package.json
│   ├── vercel.json          # SPA rewrite fallback to /index.html
│   └── vite.config.ts       # Vite config & /api dev proxy to localhost:5000
├── prisma/                  # Root Prisma schema & seed script (Next.js app)
├── public/                  # Next.js static assets
├── src/                     # Root Next.js App Router pages, API routes, components, libs & tests
│   ├── app/                 # Pages and /api/* Route Handlers
│   ├── components/          # Shared client components
│   ├── lib/                 # Server & shared utilities
│   └── __tests__/           # Root Vitest suite
├── eslint.config.mjs        # Root ESLint config (ignores backend/ and frontend/)
├── next.config.ts
├── package.json
├── tsconfig.json            # Root TypeScript config (excludes backend/ and frontend/)
├── vercel.json              # Vercel Services, rewrites, and crons config
└── vitest.config.ts
```

---

## Prerequisites

- **Node.js** 20+ (tested on Node 24) and **npm**
- **PostgreSQL** database (e.g., Neon, Supabase, or local PostgreSQL) for database-backed routes, Prisma migrations/push, and seeding
- Optional third-party credentials for payments, auth, email, WhatsApp, analytics, and maps (see Environment Variables)

---

## Setup

### 1. Install Dependencies

Install dependencies in each package you plan to run:

```bash
# Express backend
cd backend && npm install

# Vite frontend
cd frontend && npm install

# Root Next.js app (requires --legacy-peer-deps due to next-auth@4 peer range with React 19)
npm install --legacy-peer-deps
```

### 2. Configure Environment Variables

Create `.env` files locally (do not commit them):

- `backend/.env` (when running `backend/`)
- `frontend/.env` (optional, for `VITE_*` build/dev variables)
- `.env` at the repo root (when running the root Next.js app or root Prisma commands)

### 3. Push Database Schema & Seed

Run from `backend/` (or repo root for the Next.js app):

```bash
npx prisma generate
npx prisma db push
npm run db:seed
```

---

## Environment Variables (Names Only)

### Database & Seeding (`backend/` and root `.env`)
- `DATABASE_URL`
- `DIRECT_URL`
- `ADMIN_SEED_EMAIL`
- `ADMIN_SEED_PASSWORD`

### Server, Auth & App URLs
- `NODE_ENV`
- `PORT` (backend default: `5000`)
- `FRONTEND_URL` (backend CORS / OAuth redirect override)
- `BACKEND_URL` (backend OAuth callback origin override)
- `AUTH_JWT_SECRET` (backend customer JWT/OTP secret)
- `ADMIN_JWT_SECRET` (admin JWT secret)
- `NEXTAUTH_SECRET` (NextAuth secret & JWT fallback)
- `NEXTAUTH_URL` (NextAuth canonical URL for root Next.js app)
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `CRON_SECRET`
- `ENABLE_CRON` (set `"false"` to disable `node-cron` in `backend/src/server.ts`)
- `BUSINESS_LEGAL_NAME`
- `NEXT_PUBLIC_APP_URL`
- `NEXT_PUBLIC_GA_ID`
- `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`

### Frontend (`frontend/.env`)
- `VITE_API_URL` (optional; defaults to `""` so requests use same-origin `/api/...`)
- `VITE_GOOGLE_MAPS_API_KEY`

### Payments (Razorpay)
- `RAZORPAY_KEY_ID`
- `NEXT_PUBLIC_RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`

### Email (SMTP & Resend)
- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_USER`
- `SMTP_PASSWORD`
- `EMAIL_FROM`
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL`
- `CONTACT_EMAIL`
- `OWNER_EMAIL`
- `ADMIN_NOTIFICATION_EMAIL`

### WhatsApp (Twilio & Meta Cloud API)
- `ENABLE_WHATSAPP` (`"true"` to enable)
- `TWILIO_ACCOUNT_SID`
- `TWILIO_AUTH_TOKEN`
- `TWILIO_WHATSAPP_FROM`
- `TWILIO_WHATSAPP_TO`
- `TWILIO_WHATSAPP_CONTENT_SID`
- `TWILIO_WHATSAPP_PAYMENT_RECEIVED_CONTENT_SID`
- `TWILIO_WHATSAPP_BOOKING_CONFIRMED_CONTENT_SID`
- `TWILIO_WHATSAPP_BOOKING_REJECTED_CONTENT_SID`
- `TWILIO_WHATSAPP_REFUND_COMPLETED_CONTENT_SID`
- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`
- `WHATSAPP_BOOKING_TEMPLATE_NAME`
- `WHATSAPP_TEMPLATE_LANGUAGE`
- `WHATSAPP_API_VERSION`

---

## Run & Build Commands

### Express Backend (`backend/`)
- `npm run dev` — Start Express server with `tsx watch` (default `http://localhost:5000`)
- `npm run typecheck` — Run `tsc --noEmit`
- `npm test` — Run backend Vitest suite
- `npm run build` — Run `prisma generate && tsc` (outputs to `backend/dist/`)
- `npm start` — Run compiled `node dist/server.js`

### Vite Frontend (`frontend/`)
- `npm run dev` — Start Vite dev server on `http://localhost:5173` (proxies `/api` to `http://localhost:5000`)
- `npm run lint` — Run ESLint
- `npm run build` — Run `tsc -b && vite build` (outputs to `frontend/dist/`)
- `npm run preview` — Preview production build

### Root Next.js App (`.`)
- `npm run dev` — Start Next.js dev server with Turbopack (`http://localhost:3000`)
- `npx tsc --noEmit` — Type-check Next.js codebase
- `npm run lint` — Run Next.js ESLint
- `npm test` — Run Vitest suite
- `npm run build` — Run `prisma generate && next build --turbopack`
- `npm start` — Start Next.js production server

---

## Deployment (Vercel Services)

Root `vercel.json` is configured for **Vercel Services**:

- **Services:**
  - `frontend` (`root: "frontend"`, `framework: "vite"`) — public SPA (`frontend/vercel.json` provides the `/index.html` fallback rewrite for client-side routes).
  - `backend` (`root: "backend"`, `framework: "express"`, `entrypoint: "src/app.ts"`).
  - `app` (`root: "."`, `framework: "nextjs"`).
- **Public Rewrites:**
  - `/api/(.*)` routes to `backend`
  - `/(.*)` routes to `frontend`
- **Cron:**
  - `GET /api/cron/reminders` runs hourly (`0 * * * *`), secured by `CRON_SECRET`.

### Local Multi-Service Testing & Production Checklist
1. Test all services together locally with `vercel dev` from the repository root.
2. Add all required environment variables (at minimum `DATABASE_URL`, `DIRECT_URL`, `AUTH_JWT_SECRET`, `ADMIN_JWT_SECRET`, `NEXTAUTH_SECRET`, `CRON_SECRET`, and Razorpay/email/WhatsApp keys) in **Vercel Project Settings → Environment Variables**.
3. Run `npx prisma db push` and `npm run db:seed` against your production database.
4. Configure Razorpay webhook URL to `https://<your-domain>/api/webhooks/razorpay` and Google OAuth authorized redirect URI to `https://<your-domain>/api/auth/google/callback`.
