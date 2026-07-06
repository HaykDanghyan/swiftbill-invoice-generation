# SwiftBill

**SwiftBill** is a mobile-first invoicing & payments app for service businesses
(photographers, contractors, freelancers). Create clients, build invoices, send a
secure payment link, get paid through **Stripe**, and track everything from
**Draft → Sent → Paid → Overdue** — all from your phone.

The repo has two parts:

| Part | Path | Stack |
| ---- | ---- | ----- |
| **Backend API** | repo root | Node.js + Express, Stripe, Twilio, Nodemailer, OpenAI |
| **Mobile app** | [`mobile/`](mobile/) | React Native (Expo SDK 56) + TypeScript |

---

## Features

- **Client management** — create, edit, search clients (name, email, phone, address, tax #).
- **Invoice builder** — multiple line items, tax rate, percent/amount discounts, notes, due date, CAD/USD, live totals.
- **Stripe payments** — each invoice gets a hosted pay page (card, Apple Pay, Google Pay, Link). Payment status syncs back automatically via webhook.
- **Multi-channel delivery** — the client is notified by:
  - **Email** — branded invoice email with a "Pay Now" button, sent via **Gmail SMTP** (works in Stripe test mode, no domain required).
  - **SMS** — payment link texted via **Twilio**.
  - Stripe's own hosted-invoice email (in live mode).
- **🎙️ Voice-to-invoice** — dictate "Invoice John Doe, phone 416 555 1234, fifteen hundred dollars" and OpenAI Whisper transcribes it, extracts the client + amount, creates the client, and pre-fills the invoice for review.
- **Quick SMS path** — a client can be invoiced by texting a Twilio number directly.
- **Dashboard** — outstanding total, paid-this-month, overdue count, recent invoices.
- **Status tracking** — `draft → sent → paid`, with `overdue` derived when a sent invoice passes its due date.

---

## Backend

### Quick start

```bash
npm install
cp .env.example .env   # fill in keys (see below)
npm start
```

Health check: `GET http://localhost:3500/health` (port configurable via `PORT`).

### Database (MySQL)

Data is stored in **MySQL**. You only need a running MySQL server and credentials in
`.env` (`MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`).
On startup the server **auto-creates the database and tables** (`clients`, `invoices`,
`counters`) if they don't exist — no manual schema step required.

Migrating from the old JSON store? Run:

```bash
npm run migrate   # imports data/db.json into MySQL
```

### Environment variables

| Variable | Required | Purpose |
| -------- | -------- | ------- |
| `STRIPE_SECRET_KEY` | ✅ | Stripe API key (use a `sk_test_...` test key for development). |
| `STRIPE_WEBHOOK_SECRET` | optional | Verifies Stripe webhook signatures (falls back to unverified parsing in dev). |
| `TWILIO_ACCOUNT_SID` | for SMS | Twilio account SID. |
| `TWILIO_AUTH_TOKEN` | for SMS | Twilio auth token. |
| `TWILIO_PHONE_NUMBER` | for SMS | Sending number, e.g. `+16592469424`. |
| `TWILIO_MESSAGING_SERVICE_SID` | optional | Use a Messaging Service instead of a single number. |
| `GMAIL_USER` | for email | Gmail address used to send invoice emails. |
| `GMAIL_APP_PASSWORD` | for email | Gmail **App Password** (requires 2-Step Verification). |
| `OPENAI_API_KEY` | for voice | Enables the voice-to-invoice transcription/extraction. |
| `MYSQL_HOST` | ✅ | MySQL host (default `127.0.0.1`). |
| `MYSQL_PORT` | optional | MySQL port (default `3306`). |
| `MYSQL_USER` | ✅ | MySQL user (default `root`). |
| `MYSQL_PASSWORD` | ✅ | MySQL password. |
| `MYSQL_DATABASE` | optional | Database name (default `swiftbill`, auto-created). |
| `PORT` | optional | Server port (default `3500`). |
| `DEFAULT_CURRENCY` | optional | `cad` or `usd`. |

### REST API

#### Clients

| Method | Path | Purpose |
| ------ | ---- | ------- |
| `GET`  | `/clients?search=` | List / search clients |
| `POST` | `/clients` | Create `{ name, email?, phone?, address?, taxNumber? }` (email **or** phone required) |
| `GET`  | `/clients/:id` | Get one |
| `PUT`  | `/clients/:id` | Update |

#### Invoices

| Method | Path | Purpose |
| ------ | ---- | ------- |
| `GET`  | `/invoices?status=&clientId=&from=&to=&search=` | List / filter |
| `POST` | `/invoices` | Create draft (see body below) |
| `GET`  | `/invoices/:id` | Get one |
| `POST` | `/invoices/:id/send` | Finalize in Stripe + deliver `{ channels?: ["sms","email"] }` |
| `POST` | `/invoices/:id/mark-paid` | Record a manual payment `{ method?: "cash" }` |
| `POST` | `/invoices/:id/duplicate` | Duplicate as a new draft |

Create-invoice body:

```json
{
  "clientId": "optional-existing-client-id",
  "client": { "name": "Acme Co", "email": "ap@acme.com", "phone": "4165551234" },
  "lineItems": [
    { "description": "Lawn mowing", "quantity": 2, "unitAmount": 75 },
    { "description": "Hedge trim", "quantity": 1, "unitAmount": 120 }
  ],
  "taxRate": 13,
  "discount": { "type": "percent", "value": 10 },
  "notes": "Thanks for your business!",
  "dueInDays": 7,
  "currency": "cad"
}
```

Provide **either** `clientId` (existing) **or** `client` (created/matched on the fly).
`discount.type` is `"percent"` or `"amount"`. `currency` is `cad` or `usd`.

#### Voice-to-invoice

`POST /voice/parse` — `multipart/form-data` with an `audio` file field (an `.m4a`
voice clip). Transcribes with OpenAI Whisper, extracts the client details + amount,
creates/looks up the client, and returns:

```json
{
  "transcript": "Invoice John Doe, phone 416 555 1234, fifteen hundred dollars",
  "client": { "id": "...", "name": "John Doe", "phone": "+14165551234", "email": "" },
  "parsed": {
    "name": "John Doe", "phone": "+14165551234", "email": "",
    "amount": 1500, "currency": "cad", "description": "Services"
  }
}
```

**Name, phone, and amount are required**; email is optional. If a required field is
missing, the endpoint returns a 422 with the transcript so the user can retry.
Requires `OPENAI_API_KEY`.

#### Dashboard

`GET /dashboard` → outstanding total, paid-this-month, overdue count, status counts, recent invoices.

#### Quick SMS path

`POST /sms-webhook` (Twilio webhook). Body field `Body`: `Name, email, phone, amount`.
Creates a client + invoice, texts the pay link to the client, and replies to the sender.

#### Stripe webhook

`POST /webhooks/stripe` — on `invoice.paid` / `invoice.payment_succeeded`, marks the
matching invoice **Paid**. Set `STRIPE_WEBHOOK_SECRET` for signature verification.

### Delivery notes

- **Email** is sent through **Gmail SMTP** (`nodemailer`) using `GMAIL_USER` /
  `GMAIL_APP_PASSWORD`. This delivers real emails even with Stripe **test** keys and
  needs no domain. Gmail forces the "From" to the authenticated account.
  > Note: Stripe does **not** send invoice emails in test mode (it only does in live
  > mode), which is why SwiftBill sends the email itself.
- **SMS** is sent through **Twilio** when the `TWILIO_*` keys are set. Trial Twilio
  accounts can only text verified numbers.
- The Stripe **hosted pay page** supports card, Apple Pay, Google Pay, and Link.

---

## Mobile app

See [`mobile/README.md`](mobile/README.md) for full details.

```bash
cd mobile
npm install
npx expo start          # press i / a, or scan the QR with Expo Go
```

Set the backend URL during onboarding or in **Settings** (e.g. `http://localhost:3500`
for the iOS simulator, `http://10.0.2.2:3500` for the Android emulator, or your
computer's LAN IP for a physical device).

### Screens

- **Onboarding** — business profile + API URL (3 steps).
- **Dashboard** — KPIs, recent invoices, `+` (new invoice) and 🎙️ (voice invoice) FABs.
- **Invoices** — list with status filter chips + search, plus `+` and 🎙️ FABs.
- **Invoice Builder** — client picker / **New Client** page, line items, tax, discount, currency, due date, live total. Creating an invoice finalizes it in Stripe and sends it to the client.
- **Invoice Detail** — totals, activity/delivery timeline, Send / Resend, Mark Paid, Duplicate, open Stripe pay page.
- **Voice Invoice** — record a spoken invoice; the app transcribes it and pre-fills the builder.
- **Clients** — searchable list, add/edit.
- **Settings** — business profile + API URL.

### Mobile tech

- Expo SDK 56, React Native, TypeScript
- React Navigation (bottom tabs + native stack)
- `expo-audio` for voice recording (bundled in Expo Go)
- AsyncStorage for profile + API URL
- Custom StyleSheet design system (Deep Navy / Sky Blue / Emerald / Amber / Red)

---

## Status model

`draft → sent → paid`. `overdue` is derived when a `sent` invoice passes its due date.
Stripe webhooks keep `paid` status in sync automatically.
