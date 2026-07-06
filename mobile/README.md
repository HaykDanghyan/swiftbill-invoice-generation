# SwiftBill Mobile

React Native (Expo) app for SwiftBill — create clients, build invoices, **dictate
invoices by voice**, send pay links by SMS/email, and track status. Talks to the
SwiftBill backend API in the repo root.

## Run

1. **Start the backend** (repo root):

```bash
cd ..
npm install
cp .env.example .env   # add Stripe + Twilio + Gmail + OpenAI keys
npm start              # http://localhost:3500
```

2. **Start the app**:

```bash
npm install
npx expo start
```

Press `i` (iOS simulator), `a` (Android emulator), or scan the QR code with Expo Go.

## Connecting to the backend

The app needs to reach the API. Set the URL during onboarding or in **Settings**:

| Where the app runs | API URL |
|--------------------|---------|
| iOS simulator | `http://localhost:3500` |
| Android emulator | `http://10.0.2.2:3500` |
| Physical device (Expo Go) | `http://<your-computer-LAN-IP>:3500` |
| Web (`expo start --web`) | `http://localhost:3500` |

Find your LAN IP with `ipconfig getifaddr en0` (macOS). Phone and computer must be on the same Wi-Fi.

## Screens

- **Onboarding** — business profile + API URL (3 steps)
- **Dashboard** — outstanding, paid-this-month, overdue, recent invoices, `+` (new invoice) and 🎙️ (voice invoice) FABs
- **Invoices** — list with status filter chips + search, plus `+` and 🎙️ FABs
- **Invoice Builder** — client picker, **New Client** page, line items, tax, discount, currency, due date, live total. Creating an invoice finalizes it in Stripe and sends it to the client.
- **Invoice Detail** — totals, activity/delivery timeline, Send / Resend, Mark Paid, Duplicate, open Stripe pay page
- **Voice Invoice** — record a spoken invoice (name, phone, amount; email optional); the backend transcribes it with OpenAI Whisper and pre-fills the builder
- **Clients** — searchable list, add/edit
- **Settings** — business profile + API URL

## Tech

- Expo SDK 56, React Native, TypeScript
- React Navigation (bottom tabs + native stack)
- `expo-audio` for voice recording (bundled in Expo Go; mic permission requested on first use)
- AsyncStorage for profile + API URL
- Custom StyleSheet design system using PRD colors (Deep Navy / Sky Blue / Emerald / Amber / Red)
