# Christmas Cookie Swap Party

Open `site/index.html` for the local invitation. For HTTP preview, run `python3 -m http.server 8765 --bind 127.0.0.1 --directory site` and open http://127.0.0.1:8765. The registry requires the live Google setup below.

Change the event details, dietary goal and cookie counts in `site/config.js`. Set `finalQuantity` to the confirmed number when ready. The ignored `site/location.js` holds the local-only address. A fresh checkout can recreate the file with `window.cookieSwapAddress = 'Your event address';`.

## Connect Google once

1. In the response spreadsheet, keep General access set to **Restricted**. Share directly with any co-organizer who needs to review responses.
2. On **Form Responses 1**, add optional columns after the form's existing columns with these exact headers: `RSVP status`, `Registry first name`, `Gluten-free`, `Dairy-free`. Enter a verified first name in the registry column, since the form accepts either a personal or family name. Enter **Yes** or use checked checkboxes for each dietary designation after reviewing the ingredients. Write **Declined** or **Canceled** to exclude a response. Blank status counts as attending because this form only accepts registrations. The existing party-size field already includes the respondent.
3. Open **Extensions → Apps Script** and paste `Registry.gs`. In **Project Settings → Script properties**, add `RESPONSE_SHEET_ID` (the part of the sheet link between `/d/` and `/edit`) and `REGISTRY_KEY` (a random secret of at least 32 characters, e.g. from `openssl rand -hex 32`).
4. **Deploy → New deployment → Web app**. Set **Execute as Me** and **Who has access: Anyone**, then authorize spreadsheet access and copy the URL ending in `/exec`. The web app requires the secret on every request. The spreadsheet remains Restricted. [Google web app setup](https://developers.google.com/apps-script/guides/web)

## Deploy after approval

Push to a **private** GitHub repository. Use a Cloudflare Worker on the free plan for the guest site. Every page, asset and registry request goes through the Worker's HTTP Basic authentication. Guests use the shared credential and need no account. [Cloudflare static asset routing](https://developers.cloudflare.com/workers/static-assets/binding/)

With Node.js installed, run `npx wrangler login`. Configure secrets using `npx wrangler secret put NAME` for each of these:

- `INVITE_PASSWORD` — random shared invitation password, at least 16 characters. The username is `guest`.
- `EVENT_ADDRESS` — the residential address from the invitation.
- `REGISTRY_URL` — the Google Apps Script `/exec` URL.
- `REGISTRY_KEY` — same value as the Google Script property.

Run `npx wrangler deploy`. The Worker stays closed while the invitation password is missing. Before sharing the URL and password, test it in a private window. An unauthenticated visitor should see an authentication prompt and an authenticated guest should see the invitation and live registry.
