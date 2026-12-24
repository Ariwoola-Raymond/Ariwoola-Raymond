/* =====================================================================
   Shared set-up for the site's browser tests.

   Every test opens its pages through newPage(), so one rule holds in
   every run: the analytics beacon is never sent.

   Settings (environment variables):
     BASE             where the built site is served   default http://127.0.0.1:8765
     OUT              folder for screenshots           default tests/output
     BROWSER_CHANNEL  installed browser to drive       default chrome (msedge also works)
   ===================================================================== */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');

const BASE = (process.env.BASE || 'http://127.0.0.1:8765').replace(/\/+$/, '');
const OUT = path.resolve(process.env.OUT || path.join(__dirname, 'output'));
const ROOT = path.resolve(__dirname, '..');
fs.mkdirSync(OUT, { recursive: true });

// Every page the build writes: the home page plus one page per theme.
const PAGES = [
  ['home', '/'],
  ['executive-brief', '/executive-brief/'],
  ['corporate-polished', '/corporate-polished/'],
  ['minimal-elegant', '/minimal-elegant/'],
  ['creative-dynamic', '/creative-dynamic/'],
  ['tech-forward', '/tech-forward/'],
  ['systems-view', '/systems-view/'],
];

// The accessibility rules every scan runs: WCAG 2.1 A and AA, plus axe's best practices.
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'];
const axeSource = () => fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const launch = () => chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true });

/* Requests a test must never let through. */
async function guard(page) {
  await page.route(/cloudflareinsights\.com/, (route) => route.abort());
}

/* A new browser context with one guarded page in it. */
async function newPage(browser, options = {}) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await guard(page);
  return { context, page };
}

/* Collects pass/fail lines and sets the exit code, so a failing run fails the command. */
function reporter(name) {
  let failed = 0;
  return {
    check(condition, label, detail) {
      if (!condition) failed += 1;
      const extra = !condition && detail !== undefined ? `\n       ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : '';
      console.log(`${condition ? 'ok  ' : 'FAIL'} ${label}${extra}`);
      return !!condition;
    },
    get failed() { return failed; },
    done(passMessage) {
      console.log(failed ? `\n${name}: ${failed} check(s) FAILED` : `\n${passMessage || name + ': all checks pass'}`);
      if (failed) process.exitCode = 1;
      return failed;
    },
  };
}

/* Runs axe on the page (or on one element) and returns the violations as short lines. */
async function axeViolations(page, selector) {
  await page.evaluate(axeSource());
  const result = await page.evaluate(async ({ selector: sel, tags }) => {
    const target = sel ? document.querySelector(sel) : document;
    return await axe.run(target, { runOnly: { type: 'tag', values: tags } });
  }, { selector: selector || null, tags: AXE_TAGS });
  return result.violations.map((v) => {
    const first = v.nodes[0];
    const why = ((first.any[0] || first.all[0] || first.none[0] || {}).message || '').slice(0, 140);
    return `[${v.impact}] ${v.id} (${v.nodes.length}): ${first.target.join(' ')} | ${why}`;
  });
}

module.exports = { BASE, OUT, ROOT, PAGES, AXE_TAGS, launch, guard, newPage, reporter, axeViolations };
