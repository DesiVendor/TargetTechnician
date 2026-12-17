# Target Technician Shop website

A one-page site for Target Technician Shop's three repair shops west of Montréal
(Île-Perrot, Vaudreuil-Dorion and Salaberry-de-Valleyfield).

- **Interactive map**: tap a shop on the map or in the list to zoom in and see its address, phone, rating and repairs.
- **Nearest shop**: "Use my location", or type an address or postal code, ranks the shops by distance and preselects the closest one in the form.
- **Repair request form**: shop, device, brand, model, issue, contact details.
- **English and French**, following the visitor's browser language, with a toggle.

Plain HTML, CSS and JavaScript, no build step. Leaflet 1.9.4 is vendored in `vendor/leaflet`.

## Edit shop details

All shop facts (addresses, phones, ratings, services) and the review excerpts live in
`js/data.js`. Copy in both languages is in `js/i18n.js`.

## Repair requests by email

`api/repair-request.js` is a Vercel function that emails each request through
[Resend](https://resend.com). Set these in the Vercel project's environment variables:

| Variable | Value |
| --- | --- |
| `RESEND_API_KEY` | API key from Resend |
| `REPAIR_TO_EMAIL` | Where requests go, e.g. `technicianshop@gmail.com` |
| `REPAIR_FROM_EMAIL` | Optional sender on a domain verified in Resend |

Until they are set, submitting the form opens the visitor's own email app with the
request filled in, addressed to the shop.

## Map tiles (CARTO)

The map uses CARTO's Voyager tiles. To use your CARTO key, add `CARTO_API_KEY` in the
Vercel project's environment variables and redeploy. The page reads it from
`/api/config` and requests `https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=…`.
CARTO no longer serves tiles without a key, so without it (or if CARTO refuses the key)
the page falls back to OpenStreetMap's standard tiles. Because tile requests come from the
visitor's browser, the key is visible to them: restrict it to your domains in CARTO.

## Analytics (Google Tag Manager)

The page loads Google Analytics 4 (`G-184LTM3Z3P`) directly with gtag.js, and also Google Tag
Manager container `GTM-PHHJ7QVV` for any other tags. **Don't add a GA4 Google tag in Tag
Manager**, or every visit is counted twice.

Consent: Google Consent Mode v2 starts with analytics and ads cookies **denied**. A banner
(English/French) asks visitors; their choice is saved in the browser and can be changed from
"Cookie preferences" in the footer. This follows Québec's Law 25 opt-in approach for tracking.

The site pushes these events to the `dataLayer` (no names, phones or emails):

| Event | Parameters |
| --- | --- |
| `repair_inquiry` / `appointment_request` | `shop`, `device`, `issues`, `delivery` (`email_sent` or `email_app`) |
| `find_nearest_shop` | `shop`, `distance_km` |
| `shop_select` | `shop`, `source` |
| `click_to_call` | `shop` |
| `get_directions` | `shop` |

Each event is sent straight to GA4 as well (via `gtag('event', …)`), so it shows up under
Reports → Engagement → Events without any Tag Manager setup. Mark `repair_inquiry` and
`appointment_request` as **key events** in GA4 (Admin → Events) to count them as conversions.

## Run locally

```sh
python3 -m http.server 8080   # then open http://localhost:8080
```

(The form's email function only runs on Vercel, or locally with `vercel dev`.)

## Third-party services the page calls

- Map tiles: CARTO basemaps (OpenStreetMap data)
- Address search: OpenStreetMap Nominatim, only when a visitor types an address

## Search engines

`sitemap.xml` and `robots.txt` are served at the site root. The main address is
`https://www.technicianshop.com/` (the bare domain redirects there), so the
sitemap and the canonical link use it. Submit
`https://www.technicianshop.com/sitemap.xml` in Google Search Console. If you add
pages, add a `<url>` for each to `sitemap.xml`.
