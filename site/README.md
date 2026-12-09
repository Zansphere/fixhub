# helptab.in static website

Plain HTML/CSS/JS. No build step, no dependencies.

## Files
- `index.html`: the page
- `styles.css`: styles
- `script.js`: menu, pincode check, Notify me, partner form
- `config.js`: **the only file to edit** (contact details, booking link, form endpoints, serviceable pincodes)
- `favicon.svg`

## Deploy
Upload the contents of this folder to the web root of helptab.in (any static host: Netlify, Vercel, Cloudflare Pages, S3, cPanel).

## Before going live, set in `config.js`
- `contactEmail` / `contactPhone`: the email is a placeholder (`hello@helptab.in`); confirm it exists
- `bookingUrl`: app or booking link. While empty, "Book" asks visitors to call or email
- `notifyMeEndpoint`, `partnerEndpoint`: optional URLs that accept a JSON POST (e.g. Formspree). While empty, the forms open a pre-filled email instead
- `privacyUrl`, `termsUrl`: footer links are hidden until set

## Preview locally
Open `index.html` in a browser, or run `npx serve .` in this folder.
