# Raymond Ariwoola

Personal portfolio at [raymondariwoola.com](https://raymondariwoola.com).

## How the site is put together

The facts every theme shares live in one file, `content/site.json`: name and headline, roles, skills, education,
projects, testimonials, the reading list and contact details. Each theme folder holds a page template (`index.html`), a stylesheet
and a script. The build fills every template from the content file and writes the finished site into `dist/`.

A theme's own storytelling stays in its template. In `executive-brief/index.html` that is the hero statement,
the results wall, the six "What I solve" tabs and the approach section. The results wall repeats some figures
from the content file, so change a figure in both places.

| To do this | Do this |
| --- | --- |
| Change shared facts (new job, new project, new skill) | Edit `content/site.json` |
| Preview the site | `node build.mjs --serve` then open <http://127.0.0.1:8765> |
| Add or retire a theme, or pick the home page theme | Edit `site.themes` and `site.defaultTheme` in `content/site.json` |
| Update the CV PDF | `node build.mjs --resume`, then run the Chrome command it prints |
| Rename or remove the CV download button | Edit or delete `contact.cv` in `content/site.json` |
| Check the site still works | `cd tests`, `npm install` (first time only), `npm test`. Details in `tests/README.md` |
| Add, remove or feature a book | Edit `reading.books` in `content/site.json`. See "The reading list" below |
| Try out content without touching the real file or `dist/` | `node build.mjs --content my-test.json --out ../site-preview --serve` |
| Publish | Push to `main`. GitHub Actions runs the build and publishes `dist/` |

Notes:

- Opening a theme's `index.html` straight from disk shows the raw template. Always preview through the build.
- `dist/` is build output and is not committed.
- Inside a template, `{{name}}` prints a value, `{{#each list}}…{{/each}}` repeats a block,
  `{{#if x}}…{{/if}}` shows a block conditionally and `{{> name}}` inserts a snippet from `content/partials/`.
- The build needs Node 18 or newer and has no other dependencies.
- `--out` only accepts a folder outside the project that is new, empty or was made by an earlier `--out` build,
  so a build can never write over other work. The build never deletes anything.

## Copies of the profile for AI assistants

Each build also writes the profile in three forms a machine can read, from the same `content/site.json`:

| File | What it is |
| --- | --- |
| `/llms.txt` | A short guide for AI assistants, in the llmstxt.org layout: who this is, a few notes, and links to the two files below. The notes come from `llms` in the content file. |
| `/index.md` | The whole profile as Markdown. |
| `/profile.json` | The same facts as JSON Resume. `tests/validate_profile.js` checks it against the official schema. |

Every page links to them from its `<head>`. None of the three carries an email address or a phone number, and the
tests fail if one appears.

## Quick jump

Pressing `/` or Ctrl+K on any page, or using the "Quick jump" button in the footer, opens a list of everything
the page offers: its sections, the other themes, the colour options and the files above. `assets/command-palette.js`
reads that list from the page itself, so a new section or theme appears in it without any other change. A section
shows up under the name in its `data-nav` attribute. A visitor can switch the `/` key off from inside the list.

## The security policy

Every built page carries a Content Security Policy: a list, in a `<meta>` tag at the top of the page, of the
places the browser may load things from. Anything else is refused, so a script that was not written into the
page cannot run. `securityPolicy()` in `build.mjs` writes it.

- Allowed today: the site's own files, Google Fonts, book covers from Open Library (which passes them on from
  the Internet Archive) and the Cloudflare analytics script.
- To load something from a new place, such as another font or an embed, add its address to the matching line
  in `securityPolicy()`. Until you do, the browser will block it and `tests/site_test.js` will say so.
- A page's own inline `<script>` is allowed by a fingerprint the build works out, so editing one needs no
  other change. An inline handler such as `onclick="..."` will not run: attach handlers in a script file.

## The page for a missing address

`content/not-found.html` is the page a visitor sees for an address that does not exist, such as a link to
a design that was retired. The build writes it to `dist/404.html`, which GitHub Pages serves for every
missing address; the local preview does the same. Its links are absolute because it can appear at any
depth, and it lists the current themes from `content/site.json`.

## Windows contrast themes

Some visitors turn on a contrast theme in Windows, which replaces every colour on a page with a small set of
their own. Each stylesheet ends with a block of rules for that case, under `@media (forced-colors: active)`:

- The controls that change the site's colours are left out, and Quick jump stops offering them, because they
  would change nothing the visitor could see.
- Anything drawn with a background colour, such as a bar, a line or a plus sign, is given one of the system's
  colours or drawn as a border. Background colours are the first thing a contrast theme removes.
- Whatever is marked as chosen by a tint, such as the selected tab or the active row in Quick jump, takes the
  system's selection colours.
- Buttons and text boxes keep the system's own background. Each theme's reset removes it, and without it
  their words would sit on the page's colour, which a visitor's theme did not choose them to be read on.
  Small parts drawn inside a button, such as the three bars of a menu button, take the button's text colour.

A new part that shows its shape or its state through a background colour alone needs a rule there too.
`tests/modes.js` checks every theme in a dark and a light contrast theme, at a computer's width and at a
narrow one, which is also what a visitor gets after zooming far in.

## Buttons that float over the page

The side-projects button sits in the bottom right corner of every theme (`assets/projects-launcher.css`).
The four older themes also have a back-to-top button, which goes directly above it. Anything else that
floats must keep clear of both: `tests/site_test.js` fails when two floating buttons sit on one another.
Words must keep clear of them too. `tests/site_test.js` looks for words under a floating button on the
first screen of every page, on a computer and on a phone, and `tests/modes.js` does the same for the home page
at eleven window widths.

## When a script does not run

A page has to be readable when its script does not run: scripts switched off, a script file that never
arrives, or a browser that refuses to keep anything for the site. Three rules keep it so, in every theme:

- A block that fades in as it is scrolled to is hidden only while `<html>` carries the class `js`. The first
  script in each page's `<head>` adds that class, so with scripts off nothing is hidden to begin with.
- The same script takes the class away again if the theme's own script has not started by the time the page
  is ready. The theme's script says it has started by setting `data-started` on `<html>`.
- A control that only a script can work, such as a colour picker or the phone menu's button, is left out
  while the class is absent (`html:not(.js)`).

A visitor who has asked their device for less motion gets every word at once: nothing fades in, types itself
or counts up, and links jump instead of gliding. Each stylesheet has a `prefers-reduced-motion` block, and
each script asks the same question before it starts anything that moves.

The year in each footer works the same way round. The build writes the year into the page, which is what a
visitor without scripts gets, and the page's script then sets it from the visitor's calendar. The site is only
built again when something is published, so without that second step every footer would show last year from
the first of January until the next change.

`tests/modes.js` checks all of this on every theme. A new block that starts out invisible needs the same
three rules, or it can stay invisible for good.

## The keyboard

Every theme can be used with the keyboard alone:

- "Skip to content" is the first stop of the Tab key and leads to `<main id="main">`.
- Whatever moves the page takes the keyboard with it. A link in a menu, a choice in Quick jump and the
  back-to-top button all put focus where the page went, so the next press of Tab carries on from there.
- Whatever is closed or not yet shown is hidden with `visibility: hidden`, not only made transparent. The
  phone menu, the colour pickers and the back-to-top button were once only transparent, and the Tab key
  stopped at things nobody could see.

`tests/keyboard.js` walks every stop of the Tab key on every theme, forwards and backwards, and fails on a
stop that cannot be seen or has nothing drawn around it. A new part that hides itself, or that moves the
page, needs the same care.

## The reading list

`reading.books` in `content/site.json` is the whole collection, in the order the full list shows it.
Each book can have:

| Field | What it does |
| --- | --- |
| `title`, `author` | Needed for every book. |
| `line` | The note beside the book: what it argues and where it shows up in the work. Leave it out and the book shows without a note. |
| `topic` | Groups the book in the full collection. Topics appear in the order they first appear in the list; books with no topic go last, under "More". |
| `featured` | `true` puts the book on the shelf in the page. The shelf holds eight. With no book marked, it takes the first eight. |
| `cover` | The book's cover number on Open Library, for example `7889800`. Leave it out and the book gets a cover drawn in the theme's colours. |
| `ol` | The book's work key on Open Library, for example `OL1968368W`. Turns the title into a link to the book's page there. It names the book itself, not one edition. |
| `isbn` | Links the title to one edition on Open Library instead. Used only when a particular edition matters; it wins over `ol`. |

How it behaves:

- When the list is longer than the shelf, a "View the full collection" link appears under the shelf. It opens every
  book in a dialog, grouped by topic. With JavaScript off, the same link opens the list in place.
- Cover pictures are not stored in this repo. The visitor's browser loads them from `covers.openlibrary.org`, the
  shelf's only when it comes near the screen and the full collection's only when it is opened. Every book also has
  a cover drawn in CSS underneath, so a missing or slow picture never leaves a gap.
- To find a cover number, open `https://openlibrary.org/isbn/<the ISBN>.json` and take a number listed under
  `covers`. Then look at `https://covers.openlibrary.org/b/id/<number>-L.jpg` before using it: some editions
  carry a small or poor scan, and another edition of the same book often has a better one.
- Open Library says a courtesy link back is appreciated from sites that show its covers. The line under the
  shelf is that link.
- To drop the section from every theme, empty the `books` list.
- The home page numbers its bands. With the Reading band it has eleven; `tests/interact.js` lists them.
