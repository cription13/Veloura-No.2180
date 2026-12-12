# Jyothiraj & Ragil — Wedding Invitation (Veloura Invite)

A self-contained, offline copy of the Jyothiraj & Ragil wedding
invitation, published under the **Veloura Invite** brand
(`https://velourainvite.com/`).

Everything the page needs is inside this folder: HTML, theme CSS, JS libraries,
webfonts, photos, SVG decorations and the background music. It runs without an
internet connection.

## Run it

```
node server.js
```

Then open <http://localhost:3000>. To use a different port:

```
PORT=8080 node server.js      # macOS / Git Bash
set PORT=8080 && node server.js   # Windows cmd
```

## Why there is a server instead of just opening index.html

The page posts guest wishes to `POST /api/send-wishes`, which on the live site
is handled by the host's backend. `server.js` reimplements that endpoint
locally:

| Route | Behaviour |
| --- | --- |
| `POST /api/send-wishes` | Accepts `{name, email, message, invitation_id}`, validates it, appends the wish to `wishes.json`, returns `{status:true, message:"Thank you, <name>! ..."}` |
| `GET /api/wishes` | Returns `{status:true, wishes:[...]}` |
| everything else | Static file serving from this directory (with byte ranges for audio/video) |

Both wish forms on the page — "Send Greeting" and "Send Wish" — use this
endpoint, so they work exactly as they do online. Submitted wishes are stored
in `wishes.json` (cleared to `[]`; reset it by replacing the file contents).

If you only want to view the page and never send a wish, `index.html` also
opens directly as a file, but the forms will fail without the server.

## Folder layout

```
index.html          page markup (mirrors the original page.html)
config.json         single source of truth for all editable content
config.js           applies config.json to the page
server.js           static server + /api/send-wishes + config injection
wishes.json         stored guest wishes
css/                bootstrap, slick, and the theme stylesheet (style4e44.css)
js/                 jquery, bootstrap.bundle, slick
fontawesome/        icon font + webfonts
fonts/              Inter + Monallesia (theme fonts)
fonts/sacramento/   locally hosted script font used by the titles
img/                photos, logos, SVG/PNG decorations
assets/             gallery styles + photobox UI images
song/love-wedding.mp3   background music
photobox.css/.js    gallery lightbox
```

## Configuration

Everything editable on the page lives in **`config.json`**. Open it, change a
value, save, reload — no build step, no code changes.

```jsonc
{
  "site":     { "title": "…", "description": "…", "ogImage": "…" },
  "theme":    { "accent": "#e01f34", "accentHover": "#ff2d45" },
  "couple":   { "names": "…", "bride": { … }, "groom": { … }, "marquee": [ … ] },
  "countdown":{ "month": "08", "day": "29", "year": null },
  "overlay":  { "heading": "…", "dateText": "…", "venueHtml": "…" },
  "hero":     { "slides": [ { "src": "…", "alt": "…" } ] },
  "sections": { "couples": { "eyebrow": "…", "heading": "…" }, "events": { … } },
  "events":   [ { "title": "…", "dateText": "…", "venueLines": [ … ] } ],
  "calendar": { "title": "…", "start": "20260829T170000", "end": "…" },
  "gallery":  { "alt": "…", "images": [ "img/couple/gallery1.jpeg", … ] },
  "video":    { "embedUrl": "…", "title": "…" },
  "music":    { "src": "song/love-wedding.mp3" },
  "share":    { "whatsappMessage": "…", "modalTitle": "…" },
  "footer":   { "complimentsName": "…", "copyrightYear": "2026", "siteUrl": "…" },
  "buttons":  { "sendWish": "…", "copy": "…" },
  "forms":    { "namePlaceholder": "…", "emailPlaceholder": "…" },
  "nav":      { "home": "Home", "gallery": "Gallery", … },
  "icons":    { "invitationCard": "img/…", "share": "img/…" },
  "invitation": { "id": 360, "cardImage": "img/…" }
}
```

Notes:

- **Paths are relative to this folder** (`img/couple/bride.jpeg`,
  `song/love-wedding.mp3`, …). The countdown `year` may be `null`, in which case
  the next occurrence of that month/day is used.
- `overlay.venueHtml` and `event.venueLines` accept HTML/line breaks; every
  other text field is inserted as plain text.
- The `share.whatsappMessage` may contain `{url}`, which is replaced with the
  page address at share time.
- `invitation.id` is the id sent with a wish — keep it a number.

### How it is resolved

1. `server.js` reads `config.json` and injects it into the HTML before
   `config.js` runs, so the theme colour and the countdown date are correct
   from the first paint — no flash of the default values.
2. On a plain static host there is no injection, so `config.js` falls back to
   `GET config.json`.
3. If neither works (opened as `file://`, or the file is missing or invalid),
   the page keeps the values baked into `index.html`.

The markup in `index.html` therefore still holds every default value and the
page renders correctly with no config at all.

### Applying config from your own code

`config.js` exposes two globals:

```js
window.INVITATION_CONFIG          // the resolved config object
window.INVITATION_TEXT(path, fb)  // raw value at a dotted path, e.g. "couple.bride.name"
```

It also fires a `invitation:config` event on `document` once the config has
been applied:

```js
document.addEventListener('invitation:config', function (e) {
    console.log(e.detail);          // the config object
    console.log(window.INVITATION_CALENDAR.url);   // Google Calendar link
    console.log(window.INVITATION_CALENDAR.ics);   // .ics contents
});
```

`window.__invitationConfigReady` is a promise that resolves with the config (or
`null` if none could be loaded) — useful for deferring your own work until the
page is configured.


## Notes and deliberate differences from the live site

- **Analytics removed.** The original page carried Google Analytics
  (GT-`G-Z8J8CRL3L7` / AW-`18037516612`). That tag belongs to the site owner and
  would report traffic from this copy into their property, so it was dropped.
  Nothing else in the page was changed.
- **Google Fonts link kept.** The CDN `<link>` is still in the markup for
  identical rendering, but the page also self-hosts the "Sacramento" script font
  so the titles look right offline.
- **One asset was already broken on the original site** and is kept
  byte-identical so behaviour matches: `img/savedate-logo.html` (the server
  returns a 404 page with a 200 status). `Video/intro.mp4` 404s on the original
  as well, but it sits inside a commented-out block and is never requested.
- **Third-party branding removed.** The page now carries the Veloura Invite
  name, domain (`velourainvite.com`) and social-preview metadata; the original
  vendor's names, links and analytics were stripped from the markup, the
  config and the stylesheet. The captured copy of the vendor's site chrome that
  was stored as `H-Kare/assets/img/mouse-icon-red.html` (it was referenced only
  by a CSS rule that could never paint an HTML file) was removed, and the
  cursor hover state now uses a local `img/mouse-icon-red.svg`.
- **Privacy.** The invitation exposes the couple's names, family details, home
  address and partially masked phone numbers. This copy was left on your
  machine and was not published anywhere.

## Deploying as a static site

Every asset is relative, so the folder can be dropped on any static host as-is.
Only the wish forms need a backend — point `POST /api/send-wishes` at your own
function, or wire it to a form service, keeping the same JSON contract:

```json
{ "status": true, "message": "Thank you, Name! Your wishes have been received." }
```
