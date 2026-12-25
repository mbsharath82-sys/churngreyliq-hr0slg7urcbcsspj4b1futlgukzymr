# Churnaut marketing site

One page, no build step, no dependencies. Open `index.html`, or upload the folder to any static host.

## The idea

**Through the link.** One liquid-glass chain link carries a token capsule through the whole page. It becomes the cursor, the URL, the CRM card, the scanner that swaps the page, the Slack alert, each channel, the Scout gauge and the closing chain. The hole in the link shows the version of the site meant for the recipient. The "Stranger / Maya" switch pours that version over the whole page.

## Files

| Path | What it holds |
| --- | --- |
| `index.html` | All copy and markup |
| `css/site.css` | Layout, phone and tablet layouts, still version |
| `js/core.js` | Maths, springs, WebGL2 wrapper |
| `js/shaders.js` | All shaders |
| `js/shapes.js` | Curves the glass tube follows, drawn page and card art |
| `js/glass.js` | Liquid glass for nav, buttons, panels and fields |
| `js/ui.js` | Menu, booking dialog, prospect fields, view switch, FAQ, Scout demo |
| `js/stage.js` | Scenes, scroll timeline, transitions, adaptive resolution |
| `img/` | Stills rendered from the live scenes, used by the still version |
| `fonts/` | Anybody and Host Grotesk, self-hosted, SIL Open Font License |

## Editing copy

- Edit text in `index.html`. Display headings carry their line breaks in `data-a` (`|` is a break), `data-b` is the recipient's version, and `data-am` / `data-bm` are the phone versions. Keep the plain text inside the tag in step with `data-a`.
- `{n}` and `{c}` are replaced with the prospect's name and company.
- Scene length and order live in the `SC` table at the top of `js/stage.js`.

## Prefilled prospect

`index.html?to=Priya&co=Acme` fills the example prospect. Values are stripped of markup and stay in the browser. This is a demo of the idea, not the product's token system.

## Still version

The page drops to a normal scrolling layout with stills when the visitor prefers reduced motion, chooses "Turn motion off", has no WebGL2, or loses the graphics context. With JavaScript off, the copy, pricing and FAQ answers are all still there.

## Before launch

- The booking form drafts an email to contact@churnaut.com. Connect it to a scheduler or CRM form in `js/ui.js`.
- The script tag in the setup section is a sample. Replace it with the real snippet.
- Maya, Northwind, Sam and the token are example data. The Scout score is a local demo.
