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
summary. It ends with `all 8 test files pass`, or names the files that failed. A full run takes about four
minutes.

| To do this | Run this (inside `tests/`) |
| --- | --- |
| Run only some tests | `node run-all.js site_test axe` |
| Test a preview that is already running | `BASE=http://127.0.0.1:8765 npm test` (in PowerShell: `$env:BASE = 'http://127.0.0.1:8765'; npm test`) |
| Use Edge instead of Chrome | set `BROWSER_CHANNEL=msedge` the same way |

Screenshots taken during a run go to `tests/output/`, which git ignores.

## What each test covers

| File | What it checks |
| --- | --- |
| `validate_profile.js` | `profile.json` against the JSON Resume schema, the layout of `llms.txt`, and that no email or phone number appears in either or in `index.md` |
| `contrast.js` | Colour contrast of the four Executive Brief palettes, worked out from the stylesheet |
| `site_test.js` | All seven pages at two sizes: no script errors, no failed requests, no sideways scrolling, six roles with the current one first, the shared sections, no email or phone links |
| `interact.js` | The home page in use: section index, situation tabs, colour palettes, contact button, projects launcher |
| `modes.js` | The home page with JavaScript off, with reduced motion, and at nine screen widths |
| `axe.js` | Accessibility scan (axe-core, WCAG 2.1 A and AA) of the home page in each palette |
| `sv_checks.js` | The Systems View theme: accessibility in light and dark, nine widths, its controls, JavaScript off |
| `palette_test.js` | The quick-jump palette on every theme |

## Rules the tests keep

- The analytics beacon is blocked in every run, so tests never count as visits. `helpers.js` does this for
  every page a test opens: open pages through its `newPage()`.
- Tests only read the site. They write nothing outside `tests/output/` and delete nothing.

## When the site changes

- A band added to or removed from the home page: update the `SECTIONS` list at the top of `interact.js`.
- A theme added or retired: update `PAGES` in `helpers.js`.
- A new Executive Brief colour pair: add it to the list in `contrast.js`.
