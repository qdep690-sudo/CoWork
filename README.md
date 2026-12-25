# CoWorkMysore — Production Web Platform

Complete Next.js App Router, Prisma + PostgreSQL, Razorpay, Resend, and Admin Dashboard codebase for **CoWorkMysore.com** (2nd Floor, Suma Arcade, 1st Main Road, opposite Devi Hanumanthu, Saraswathipuram, Mysuru, Karnataka 570009).

---

## 1. Local Development Setup

### Prerequisites
- Node.js 20+
- A PostgreSQL database (recommended: [Neon](https://neon.tech) or [Supabase](https://supabase.com) free tier)
- Razorpay account (Test Mode keys)
- Resend account (for Email OTP, booking confirmations, and owner lead alerts)
- Meta WhatsApp Business Platform account (for WhatsApp booking confirmations)

### Steps
1. **Install dependencies:**
   ```bash
   npm install --legacy-peer-deps
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   Fill in `DATABASE_URL`, `NEXTAUTH_SECRET`, `ADMIN_JWT_SECRET`, `CONTACT_EMAIL`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and `RESEND_API_KEY`.
3. **Push schema & seed initial data:**
   ```bash
   npx prisma db push
   npm run db:seed
   ```
   This creates:
   - **Spaces:** `executive-meeting-room` (7 seats, Rs. 500/hr, Rs. 1,800 half day, Rs. 3,200 full day) & `coworking-hall-desk` (14 seats)
   - **Plans:** Hot Desk (Rs. 400/day, Rs. 2,000/week, Rs. 5,500/month), Dedicated Desk (Rs. 8,000/month), Team / Meeting Room Retainer (Rs. 18,000/month)
   - **Coupons:** `MYSURU10` (10% off up to Rs. 500) & `FIRST200` (Rs. 200 flat off on Rs. 1,000+)
   - **Admin Accounts:** Owner (`ADMIN_SEED_EMAIL` / `ADMIN_SEED_PASSWORD`) and Staff (`desk@coworkmysore.com`)
4. **Run locally:**
   ```bash
   npm run dev
   ```
   - Public site: `http://localhost:3000`
   - Customer account: `http://localhost:3000/account`
   - Admin login: `http://localhost:3000/admin/login`

### Booking confirmation messages

After a payment succeeds, the customer receives a confirmation email through
Resend and, when configured, a WhatsApp message through the Meta WhatsApp Cloud
API. Email delivery requires a valid `RESEND_API_KEY` and a verified sender.

To enable WhatsApp confirmations:
1. Configure `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` from your
   Meta WhatsApp Business Platform app.
2. Create and get approval for a WhatsApp message template, then set
   `WHATSAPP_BOOKING_TEMPLATE_NAME` and `WHATSAPP_TEMPLATE_LANGUAGE` to match.
   The template body must use these seven placeholders in order:

   `Hi {{1}}, we received your payment for booking {{2}} at {{3}} on {{4}} from {{5}} to {{6}}. Amount paid: {{7}}. Your booking is awaiting our team's review. We'll update you shortly.`

3. Add the WhatsApp environment variables to your local `.env` or deployment
   environment. Messages are sent only after payment confirmation.

---

## 2. Razorpay Test-Mode Verification Steps

1. Log in to **Razorpay Dashboard → Settings → API Keys**, switch the top toggle to **Test Mode**, and generate keys (`rzp_test_...`).
2. Put `NEXT_PUBLIC_RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` into `.env`.
3. **Set up Webhooks (for local testing use ngrok/Cloudflare Tunnel, or test on Vercel Preview):**
   - In Razorpay Dashboard → **Webhooks → Add New Webhook**:
     - URL: `https://coworkmysore.com/api/webhooks/razorpay`
     - Secret: set a strong secret and copy it to `RAZORPAY_WEBHOOK_SECRET`
     - Events: select `payment.captured`, `payment.failed`, `refund.processed`
4. **Test the full flow:**
   - Go to `/book`, select **Executive 7-Seater Meeting Room**, pick an available date and slot, and enter your contact details.
   - Click **Pay Now** → Razorpay Test Checkout opens (a 10-minute `HOLD` lock is placed in PostgreSQL).
   - Use Razorpay Test UPI (`success@razorpay`) or Test Card (`4111 1111 1111 1111`, any future expiry, any CVV).
   - Verify redirect to `/booking/confirmation/[code]`, download the **GST Tax Invoice PDF**, and verify the booking appears in `/account` and `/admin`.
   - Test **Cancel & Refund** from `/account` or `/admin` to verify Razorpay Refund API integration.

---

## 3. Deploying to Vercel & Connecting `CoWorkMysore.com`

### Deploy to Vercel
1. Push this repository to GitHub/GitLab.
2. Import the project in [Vercel](https://vercel.com/new).
3. Add all environment variables from `.env.example` in **Vercel Project Settings → Environment Variables**.
   - Set `NEXTAUTH_URL=https://coworkmysore.com`
   - Set `NEXT_PUBLIC_APP_URL=https://coworkmysore.com`
4. Vercel runs `npm run build` (`prisma generate && next build --turbopack`) and automatically configures the hourly booking reminder cron from `vercel.json`.
5. Run `npx prisma db push` and `npm run db:seed` against your production `DATABASE_URL`.

### Connect `CoWorkMysore.com` (DNS Settings)
1. In **Vercel Project → Settings → Domains**, add:
   - `coworkmysore.com`
   - `www.coworkmysore.com` (redirect to `coworkmysore.com` or vice versa)
2. At your domain registrar (GoDaddy, Namecheap, Cloudflare, BigRock):
   - **A Record** for `@` (root domain) → `76.76.21.21`
   - **CNAME Record** for `www` → `cname.vercel-dns.com`
3. Wait 5–30 minutes for DNS propagation and automatic Let's Encrypt SSL provisioning in Vercel.
4. Update your **Google OAuth Authorized Redirect URI** (if enabled) to `https://coworkmysore.com/api/auth/callback/google` and switch Razorpay from Test Mode to Live Mode keys.

---

## 4. Automated Test Suite

Run unit & integration tests (pricing, 18% GST math, cancellation policy refunds, Razorpay HMAC verification, PDF generation, and IST slot scheduling):
```bash
npm test
```
