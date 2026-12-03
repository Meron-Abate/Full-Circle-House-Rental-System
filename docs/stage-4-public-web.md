# Stage 4: Public Website

**Status:** Built and verified locally. Awaiting review before Stage 5.
**Date:** 2026-12-02
**Written for:** the product owner (what visitors see), and engineers building the renter and landlord portals (Stages 5–6).

---

## 1. What was built

The public site is in `apps/web`, built with Nuxt 3, Vue 3, TypeScript and Tailwind CSS 4. It renders on the server, so listings and titles are in the HTML before scripts run. This matters for search engines and for slow mobile connections.

| Page           | Path                   | What it does                                                                                                                                                                                |
| -------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home           | `/`                    | Hero with a quick search, the four steps (find, compare, secure, move in), three newly listed homes from the live API, trust points, and a call to action for landlords.                    |
| Browse         | `/properties`          | Filter panel, sort, paginated grid. Filters live in the URL, so a search can be shared or bookmarked. Loading, error and empty states.                                                      |
| Listing        | `/properties/:idOrRef` | Photo gallery with thumbnails, video where available, key facts, utilities, amenities, requirements, map of the area, price panel, share. Accepts a reference such as `PR-000002` or an id. |
| Sign in        | `/login`               | Email and password against the real API. Returns to the page you came from.                                                                                                                 |
| Create account | `/register`            | Renter or landlord, with client-side checks that mirror the API rules.                                                                                                                      |
| Account        | `/account`             | Profile, email confirmation with the 6-digit code, resend, sign out.                                                                                                                        |
| How it works   | `/how-it-works`        | The five stages of renting through the service.                                                                                                                                             |
| About          | `/about`               | Principles and approach.                                                                                                                                                                    |
| Moving         | `/moving`              | Moving and set-up services, marked "coming soon".                                                                                                                                           |
| Contact        | `/contact`             | Routes visitors to search or landlord sign-up. Contact details are not yet published.                                                                                                       |
| FAQ            | `/faq`                 | Accordion, grouped by topic.                                                                                                                                                                |

Shared layout: a header with navigation, a mobile menu, and signed-in state; and a footer with a live service-status indicator.

---

## 2. Design

- **Palette:** deep green (brand), warm sand backgrounds, terracotta accent. Chosen to read as calm and local, not as a generic real-estate template.
- **Typography:** a serif display face for headings (system fonts, so no font files are downloaded) and a system sans-serif for text.
- **Components:** cards, buttons, inputs, chips, alerts and a page hero, defined once in `assets/css/main.css`. Tokens (colours and fonts) are in the same file.
- **Motion:** gentle hover lift on cards and a shimmer while loading. Both are disabled when the visitor prefers reduced motion.
- **Accessibility:** skip link, visible focus rings, labelled form fields with error messages linked to inputs, `aria-live` on results, `aria-pressed` on toggles, and a semantic heading order.
- **Images:** listing photos are lazy-loaded. Hero and empty-state art is drawn with CSS and SVG, so the site makes no requests to stock-photo services.

---

## 3. How the pages get their data

Everything comes from the API built in Stages 2 and 3:

- Browse and home use `GET /properties`, which returns approved listings only.
- A listing uses `GET /properties/:idOrRef`. Unapproved listings return 404, so the page shows "no longer available" and does not reveal that the listing exists.
- Photos use the API's media URL. They are only served for approved listings.
- Sign-in, registration, refresh and email confirmation use the auth endpoints.
- The footer status reads `GET /health`.

Money is shown as `ETB 15,000` from decimal strings, so no floating-point rounding touches a price.

---

## 4. Decisions to review

1. **Refresh token in localStorage.** The web app keeps the refresh token in the browser's local storage, so a reload does not sign the user out. The safer option is an httpOnly cookie, which needs the web and API to share a site or a proxy. Stage 17 (deployment) should decide. Until then, a successful script injection could read the token. The access token stays in memory only.
2. **Map from OpenStreetMap.** The listing map is an embedded OpenStreetMap frame centred on the listing coordinates, which means the browser contacts OpenStreetMap. It is free and needs no key. If you prefer Mapbox or Google Maps (brief section 6), swap the embed in `pages/properties/[idOrRef].vue`. The map shows only the general area, and the page says so.
3. **Relevance sort.** The default sort is "recently verified", since there is no free-text search yet. The label is written so it is not misleading.
4. **Viewing requests are not live.** The listing page shows a disabled "Request a viewing (coming soon)" button. The real flow arrives in Stage 6. I did not build a form that would collect enquiries with nowhere to send them.
5. **Contact details are placeholders.** The contact page says the phone, email and address "will be published here before launch". Real details are needed before launch.
6. **Brand name.** The site is called "Home Rental" in one place, `app.config.ts`. Change it there.
7. **Copy on fees and payments.** The footer says rent is paid directly to the landlord and that fees are shown separately. This reflects the brief (section 3). The FAQ states that the company does not hold rent yet. Please confirm the wording before launch.

---

## 5. Sample data (development only)

`scripts/seed-demo.mjs` creates three listings through the real API: a landlord creates them, uploads a generated photo, submits, and an administrator approves them. They are titled `[Sample] …` and their photos are illustrations.

- It refuses to run when `NODE_ENV=production`.
- Run it with `node scripts/seed-demo.mjs` while the API is running.
- Do not run it against a shared or production database.

---

## 6. Verification

| Check                            | Result                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------- |
| `nuxt build` (production)        | Passes.                                                                         |
| `vue-tsc` type check             | 0 errors.                                                                       |
| ESLint and Prettier (whole repo) | Pass.                                                                           |
| All 13 public routes             | Return 200 from the production server.                                          |
| Homepage HTML                    | Contains the live sample listings (server-rendered).                            |
| Headless Chrome screenshots      | Home, browse, listing, sign-in and filtered browse rendered and checked by eye. |
| API tests                        | Unchanged: 37 unit, 82 end-to-end, all passing.                                 |

**Not verified:**

- **Mobile layout.** Headless Chrome would not render a viewport narrower than about 500 px, so the mobile screenshot was cut off by the window size, not by the page. Please check on a real phone or in Chrome's device mode.
- **Clicking through the flows.** Sign-in, registration and email confirmation were checked through the API tests and by loading each page. Clicking through them in a browser is still needed.
- **Keyboard-only and screen-reader use.** Built to the standard, not yet tested with assistive technology.

---

## 7. Not built yet

- **Viewing requests and enquiries** (Stage 6).
- **Saved homes and search alerts.** The brief lists favourites for renters (Stage 5).
- **Renter profile and passport** (Stage 5).
- **Landlord listing tools in the web app.** Landlords can create listings through the API, but there is no screen for it yet (Stage 6).
- **Password reset screens.** The API supports it; the screens are not built.
- **Free-text search, map search and radius search** (Stage 4 follow-up with PostGIS).
- **Video seeking.** Videos play, but seeking needs byte-range support on the API.
- **Image optimisation.** Photos are served as uploaded. Resizing and thumbnails belong with media processing.
- **sitemap.xml, robots.txt and social preview images.** SEO basics for launch.
- **Content security policy and cookie banner.** Security headers belong with deployment (Stage 17).
- **Multi-language.** English only, as the brief allows for now.

---

## 8. Files

- Layout and shell: `apps/web/layouts/default.vue`, `components/AppHeader.vue`, `components/AppFooter.vue`, `components/PageHero.vue`, `app.vue`, `app.config.ts`.
- Pages: `apps/web/pages/` (index, properties, login, register, account, faq, how-it-works, about, moving, contact).
- Listing components: `components/PropertyCard.vue`, `components/PropertyFilters.vue`.
- Composables: `composables/useApi.ts` (API base, error messages), `useAuth.ts` (session), `useFormat.ts` (ETB and labels), `useProperties.ts` (listing decoration, amenities).
- Types: `types/property.ts`.
- Styles: `assets/css/main.css` (tokens and component classes).
- Config: `nuxt.config.ts`, `tsconfig.json`.
- Sample data: `scripts/seed-demo.mjs`.
