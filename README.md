# Raymond Ariwoola

Personal portfolio at [raymondariwoola.com](https://raymondariwoola.com).

## How the site is put together

The facts every theme shares live in one file, `content/site.json`: name and headline, roles, skills, education,
projects, testimonials and contact details. Each theme folder holds a page template (`index.html`), a stylesheet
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
| Check the site still works | `cd tests`, `npm install` (first time only), `npm test`. Details in `tests/README.md` |
| Publish | Push to `main`. GitHub Actions runs the build and publishes `dist/` |

Notes:

- Opening a theme's `index.html` straight from disk shows the raw template. Always preview through the build.
- `dist/` is build output and is not committed.
- Inside a template, `{{name}}` prints a value, `{{#each list}}…{{/each}}` repeats a block,
  `{{#if x}}…{{/if}}` shows a block conditionally and `{{> name}}` inserts a snippet from `content/partials/`.
- The build needs Node 18 or newer and has no other dependencies.
