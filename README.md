# Duka

WhatsApp-to-storefront commerce for solo Nigerian merchants. Customers browse a catalog
link, tap through checkout, and land in a pre-filled WhatsApp message to the merchant.
The order is logged before that redirect happens, so nothing gets lost in chat scroll.

No backend server, no build step — plain HTML/CSS/JS + Firebase, loaded straight from CDN.

## What's in here

```
index.html        Landing page
signup.html        Merchant sign-up (creates Firebase Auth account + shop)
login.html         Merchant log-in
dashboard.html      Merchant dashboard (products + orders)
store.html          Public storefront (customer-facing)
css/style.css        Design system
js/firebase-config.js   ← you fill this in with your Firebase project keys
js/firebase-init.js      Shared Firebase singletons
js/utils.js              Helpers (slug, currency, WhatsApp link builder)
js/signup.js, login.js, dashboard.js, store.js
js/pwa-register.js   Registers the service worker on every page
manifest.json         Makes Duka installable (home-screen icon, standalone window)
sw.js                 Service worker — caches the app shell for offline/flaky-connection use
assets/icon-*.png      App icons (generated from the brand mark)
firestore.rules      Security rules (deploy these — don't skip this step)
storage.rules        Security rules for product photos
firebase.json        Hosting config + clean shop-link rewrites
```

## This is installable (PWA)

Duka is a website, not something from an app store — but it's set up as a **Progressive Web
App**, so once it's deployed over HTTPS (Firebase Hosting gives you this automatically),
people can install it like a real app:

- **Android (Chrome):** visit the site → a banner or the ⋮ menu offers "Install app" /
  "Add to Home screen." On `index.html` there's also an explicit **Install app** button that
  appears once Chrome decides the site qualifies.
- **iPhone (Safari):** open the site → tap the Share icon → **Add to Home Screen**. iOS
  doesn't show an automatic install prompt like Android does — this manual step is the only
  way on iOS, and it's normal.

Once installed, it opens in its own window with no browser address bar, with the "D." icon
on the home screen. It still needs an internet connection for anything involving live data
(orders, products, login) — the offline support only covers the app shell (pages, styling)
loading instantly, not placing orders while offline.

**Note:** service workers only run over HTTPS or on `localhost`. If you test with
`firebase emulators:start`, that counts as `localhost` and works fine. Opening the HTML
files directly by double-clicking them (`file://`) will not register the service worker —
that's expected, not a bug.

## 1. Create the Firebase project

1. Go to https://console.firebase.google.com → **Add project**.
2. Once created, go to **Build → Authentication → Sign-in method** → enable **Email/Password**.
3. Go to **Build → Firestore Database** → **Create database** → start in **production mode**,
   pick a region close to Nigeria (e.g. `eur3` if you're reusing the same region as MediPath).
4. Go to **Build → Storage** → **Get started** (default bucket is fine).
5. Go to **Project settings → General → Your apps → Add app → Web (</>)**. Give it any nickname.
   Firebase will show you a config object — copy it into `js/firebase-config.js`, replacing the
   `REPLACE_ME` placeholders.

## 2. Install the Firebase CLI (one-time, if you don't have it)

```
npm install -g firebase-tools
```

## 3. Log in and connect this folder to your project

```
firebase login
```

```
firebase use --add
```
Pick the project you just created, and give it an alias like `default` when prompted.

## 4. Deploy security rules (do this before real merchants sign up)

```
firebase deploy --only firestore:rules,storage:rules
```

## 5. Run it locally to test

```
firebase emulators:start --only hosting
```
Then open the URL it prints (usually `http://localhost:5000`).

Since `firebase-config.js` points at your **real** Firebase project (not an emulator), signups,
products, and orders during local testing write to your real database — that's fine for
solo testing, just don't spam-create test shops you'll need to clean up later.

## 6. Deploy to the internet

```
firebase deploy --only hosting
```
Firebase will give you a live URL like `https://your-project.web.app` — that's your
`duka.app` for now. A merchant's shareable link becomes:
`https://your-project.web.app/their-shop-slug`

You can point a real `duka.app`-style domain at this later from
**Hosting → Add custom domain** — no code changes needed.

## How the core flow works

- **Merchant signs up** (`signup.html`) → creates a Firebase Auth account and a
  `merchants/{uid}` document with `shopName`, `shopSlug`, `whatsappNumber`.
- **Merchant adds products** (`dashboard.html`) → each is a doc in
  `merchants/{uid}/products/{productId}` with `name`, `price`, `stock`, `photoUrl`.
- **Customer opens the storefront** (`store.html?shop=slug`, or the clean `/slug` URL once
  hosting rewrites are deployed) → picks items → taps **Order via WhatsApp**.
- That write happens **first**: an `orders` doc is created with `status: "New"` — this is
  the part that used to just vanish into chat history. *Then* a `wa.me` link opens with the
  order pre-filled, so the merchant still confirms and settles payment exactly the way they
  already do (bank transfer, cash on delivery, whatever).
- **Merchant manages orders** (`dashboard.html` → Orders tab) → taps through
  New → Confirmed → Fulfilled. Marking an order **Fulfilled** runs a transaction that
  deducts each item's quantity from that product's stock count.

## Explicitly not in this build (per the MVP scope)

No in-app payments, no WhatsApp Business API/chatbot automation, no multi-staff accounts,
no analytics dashboard. All of that is fair game for v2 once real merchants are using this.

## Before you write more code

Take the storefront + dashboard as-is (or screenshots of it) to 5–10 merchants already
selling on WhatsApp/Instagram/Twitter. Confirm they'd actually drop this link into their
WhatsApp status before you invest in anything past this MVP.
