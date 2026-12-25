# Tests

Checks that the built site works: every page on a desktop and on a phone, the keyboard and the buttons,
accessibility, colour contrast, and the files written for AI assistants. Nothing in this folder is published:
the build never copies it into `dist/`.

## Set up (once)

You need Node 18 or newer and Google Chrome.

```
cd tests
npm install
```

## Run

```
npm test
```

That builds the site, serves it on a spare port for the length of the run, runs every test and prints a
summary. It ends with `all 11 test runs pass`, or names the ones that failed. A full run takes about ten
minutes.

| To do this | Run this (inside `tests/`) |
| --- | --- |
| Run only some tests | `node run-all.js site_test axe` |
| Test a preview that is already running | `BASE=http://127.0.0.1:8765 npm test` (in PowerShell: `$env:BASE = 'http://127.0.0.1:8765'; npm test`) |
| Use Edge instead of Chrome | set `BROWSER_CHANNEL=msedge` the same way |
| Test in Safari's engine or in Firefox | set `BROWSER_ENGINE=webkit` or `BROWSER_ENGINE=firefox` the same way (see below) |
| Run everything with every book cover failing to load | set `COVERS=missing` the same way |

Screenshots taken during a run go to `tests/output/`, which git ignores.

### Safari's engine and Firefox

Chrome is driven as installed. For the other two, Playwright uses its own browser builds, and they must match
the Playwright version in use. Either install them once with `npx playwright install webkit firefox`, or set
`PLAYWRIGHT_PKG` to the folder of another `playwright-core` package on this machine whose builds are already
installed. WebKit is the engine behind Safari; it is a close stand-in, not Safari itself, so check the site on
a real iPhone before relying on it.

Two things are not checked in Safari's engine, and each test says so when it runs:

- Windows contrast themes. Safari has none.
- Links, in the walk with the Tab key. Safari stops only at buttons and fields until "Press Tab to highlight
  each item on a webpage" is switched on in its settings, and Playwright's build has no such switch. The skip
  link is given focus directly there, and the walk covers the stops Safari makes as it comes.

## What each test covers

| File | What it checks |
| --- | --- |
| `validate_profile.js` | `profile.json` against the JSON Resume schema, the layout of `llms.txt`, and that no email or phone number appears in either or in `index.md` |
| `contrast.js` | Colour contrast of the four Executive Brief palettes, worked out from the stylesheet |
| `site_test.js` | All seven pages at two sizes: no script errors, no failed requests, no sideways scrolling, six roles with the current one first, the shared sections, no email or phone links, and no floating button on top of another |
| `interact.js` | The home page in use: section index, situation tabs, colour palettes, contact button, projects launcher |
| `modes.js` | The home page with JavaScript off, with reduced motion, and at eleven screen widths, with no words under a floating button. Then every theme in a Windows contrast theme, dark and light, at a computer's width and a narrow one. In Firefox it also uses a contrast theme of its own with yellow buttons, which shows faults the built-in ones hide. Then every theme with scripts off, with storage refused, with its own script missing and with less motion asked for: no word may stay invisible, and nothing may move. Last, the year in each footer, with the page's calendar moved to next January |
| `axe.js` | Accessibility scan (axe-core, WCAG 2.1 A and AA) of the home page in each palette and of the four older themes in each of their four colour schemes, on a computer and a phone; and the structure of every page |
| `sv_checks.js` | The Systems View theme: accessibility in light and dark, nine widths, its controls, JavaScript off |
| `palette_test.js` | The quick-jump palette on every theme: it opens, filters, jumps and takes the keyboard with it, changes colours and switches theme |
| `keyboard.js` | Every theme with the keyboard alone: one main landmark, one first heading, a skip link that comes first and works, and a walk through every stop of the Tab key, forwards and backwards, on a computer and a phone-sized window, with no stop that cannot be seen. Where a theme has a back-to-top button, it is pressed, and the keyboard has to go up with the page |
| `reading_test.js` | The Reading section on all seven pages at two sizes: the shelf matches the content file, covers are asked for only when the shelf is near, the drawn cover shows when a picture is missing. On a long test list: featured books, the full-collection dialog, topic groups, keyboard and JavaScript off |

`npm test` runs `reading_test.js` twice, once with every cover loading and once with every cover failing
(`reading_test_no_covers` in the summary).

## Rules the tests keep

- The analytics beacon is blocked in every run, so tests never count as visits. `helpers.js` does this for
  every page a test opens: open pages through its `newPage()`.
- Open Library is never called. `helpers.js` answers every book-cover request itself: with a magenta stand-in
  picture, or with "not found" when `COVERS=missing`.
- Tests only read the site and delete nothing. They write screenshots and a long test reading list to
  `tests/output/`. `run-all.js` also builds a copy of the site from that test list into the system temp folder
  (`site-tests-reading-many`), because the full-collection dialog needs more books than the shelf holds. The real
  content file and `dist/` are not changed by it.

## When the site changes

- A band added to or removed from the home page: update the `SECTIONS` list at the top of `interact.js`.
- Books added, removed or featured: nothing to update. The reading test works out what the shelf should show
  from `content/site.json`.
- A theme added or retired: update `PAGES` in `helpers.js`.
- A new Executive Brief colour pair: add it to the list in `contrast.js`.
- A check that measures where the page lands after a jump: wait with `arrived(page, selector)` from `helpers.js`,
  never for a fixed time. A smooth scroll down a long page takes over a second, and how long changes with the
  browser, its version and how busy the computer is. Before pressing something far down the page, put it in view
  at once with `bring(page, selector)`.
- A part that hides itself, such as a menu, a panel or a button that appears on scrolling: nothing to update.
  `keyboard.js` finds it by walking the page. It fails if the part can still take focus while it cannot be seen.
