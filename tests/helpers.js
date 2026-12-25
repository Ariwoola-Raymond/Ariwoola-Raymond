/* =====================================================================
   Shared set-up for the site's browser tests.

   Every test opens its pages through newPage(), so two rules hold in
   every run:
     - the analytics beacon is never sent;
     - book covers are never fetched from Open Library. Each cover
       request is answered here instead: with a small magenta picture
       (COVERS=ok, the default) or with "404 not found", which is what
       Open Library sends for a cover it does not have (COVERS=missing).

   Settings (environment variables):
     BASE             where the built site is served   default http://127.0.0.1:8765
     BASE_MANY        where the long-list test build is served (run-all.js sets it)
     COVERS           ok or missing                    default ok
     OUT              folder for screenshots           default tests/output
     BROWSER_CHANNEL  installed browser to drive       default chrome (msedge also works)
     BROWSER_ENGINE   chromium, firefox or webkit      default chromium. webkit is the engine
                      behind Safari. firefox and webkit use Playwright's own builds, which
                      must already be installed for the Playwright version in use.
     PLAYWRIGHT_PKG   folder of another playwright-core package to use instead of the one
                      installed here, for when its firefox and webkit builds are the ones
                      on this machine.
   ===================================================================== */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const playwright = require(process.env.PLAYWRIGHT_PKG || 'playwright-core');
const ENGINE = ['firefox', 'webkit'].includes(process.env.BROWSER_ENGINE) ? process.env.BROWSER_ENGINE : 'chromium';

const BASE = (process.env.BASE || 'http://127.0.0.1:8765').replace(/\/+$/, '');
const BASE_MANY = (process.env.BASE_MANY || '').replace(/\/+$/, '');
const COVERS = process.env.COVERS === 'missing' ? 'missing' : 'ok';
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

const launch = () => (ENGINE === 'chromium'
  ? playwright.chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
  : playwright[ENGINE].launch({ headless: true }));

/* Firefox, started with a contrast theme of our own making: a black page with white words, and yellow buttons
   with black words. The contrast themes that Chrome and Firefox imitate by themselves give buttons the page's
   own colours, so they cannot show a button that kept the page's text colour on its own background, or its
   own text colour on the page's. Used only when BROWSER_ENGINE is firefox. */
const OWN_CONTRAST_THEME = {
  'browser.display.document_color_use': 2,
  'browser.display.use_system_colors': false,
  'ui.use_standins_for_native_colors': false,
  'browser.display.background_color': '#000000', 'browser.display.background_color.dark': '#000000',
  'browser.display.foreground_color': '#ffffff', 'browser.display.foreground_color.dark': '#ffffff',
  'browser.anchor_color': '#66ccff', 'browser.anchor_color.dark': '#66ccff',
  'browser.visited_color': '#66ccff', 'browser.visited_color.dark': '#66ccff',
  'browser.active_color': '#66ccff', 'browser.active_color.dark': '#66ccff',
  'ui.buttonface': '#ffd400', 'ui.buttontext': '#000000',
  'ui.highlight': '#ff66cc', 'ui.highlighttext': '#000000',
};
const launchWithOwnContrastTheme = () => playwright.firefox.launch({ headless: true, firefoxUserPrefs: OWN_CONTRAST_THEME });

/* ----- A tiny PNG of one flat colour, made here so no picture file is kept in the repo ----- */
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
}
function flatPng([r, g, b], width = 4, height = 6) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);   // 8 bits a channel, RGB, no interlace
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: width }, () => [r, g, b]).flat())]);
  const pixels = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', header), pngChunk('IDAT', zlib.deflateSync(pixels)), pngChunk('IEND', Buffer.alloc(0))]);
}

// The stand-in cover: a colour no theme uses, so a test can tell a loaded cover from a drawn one.
const COVER_COLOUR = [255, 0, 255];
const COVER_PNG = flatPng(COVER_COLOUR);
const COVER_HOST = /^https:\/\/covers\.openlibrary\.org\//;

/* Requests a test must never let through. Cover requests are recorded on the page: see coverRequests(). */
async function guard(page) {
  const seen = [];
  page.__covers = seen;
  // Anything the page's Content Security Policy refuses is recorded, so a test can report it.
  await page.addInitScript(() => {
    window.__blockedByPolicy = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      window.__blockedByPolicy.push(`${e.effectiveDirective || e.violatedDirective}: ${e.blockedURI || 'inline'}`);
    });
  });
  await page.route(/cloudflareinsights\.com/, (route) => route.abort());
  await page.route(COVER_HOST, (route) => {
    seen.push(route.request().url());
    return COVERS === 'missing'
      ? route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' })
      : route.fulfill({ status: 200, contentType: 'image/png', body: COVER_PNG });
  });
}
/* The cover addresses this page has asked for so far. */
const coverRequests = (page) => page.__covers.slice();

/* A new browser context with one guarded page in it. */
async function newPage(browser, options = {}) {
  // Firefox has no phone emulation switch; it still gets the phone-sized window and touch.
  if (ENGINE === 'firefox' && 'isMobile' in options) { options = { ...options }; delete options.isMobile; }
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await guard(page);
  return { context, page };
}

/* Waits for a jump down the page to arrive: the element sits just under the top of the window and the page has
   stopped moving. A smooth scroll down a long page takes more than a second, and how long depends on the
   browser, its version and how busy the computer is, so no fixed wait is safe, and a page that stands still
   for a moment may simply not have started yet. This gives up quietly at the limit, and the check that
   follows then fails as it should. "max" is how far below the top of the window still counts as arrived. */
async function arrived(page, selector, { max = 120, limit = 12000 } = {}) {
  const started = Date.now();
  let last = null;
  let still = 0;
  while (Date.now() - started < limit) {
    const at = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      return el ? { top: Math.round(el.getBoundingClientRect().top), y: Math.round(window.scrollY) } : null;
    }, selector);
    still = at && at.y === last ? still + 1 : 0;
    if (at && at.top >= -5 && at.top <= max && still >= 3) return;
    last = at ? at.y : null;
    await page.waitForTimeout(100);
  }
}

/* Waits until no typeface is still on its way. It asks again and again from here, and never waits on a promise
   inside the page: with scripts switched off, Firefox never settles one, and the test would hang for good. */
async function typefacesIn(page, limit = 6000) {
  const started = Date.now();
  while (Date.now() - started < limit) {
    if (await page.evaluate(() => !document.fonts || document.fonts.status === 'loaded')) return;
    await page.waitForTimeout(100);
  }
}

/* Puts an element in the middle of the window at once, before a test presses it. The pages scroll smoothly,
   and a press that has to wait for a long glide to end is at the mercy of how busy the computer is. It waits
   for the page's typefaces before and after: one that arrives late moves everything below it by a few
   hundred pixels, and a browser may only fetch a typeface once the words that need it come into view. */
async function bring(page, selector) {
  const centre = () => page.evaluate((sel) => { const el = document.querySelector(sel); if (el) el.scrollIntoView({ block: 'center', behavior: 'instant' }); }, selector);
  await typefacesIn(page);
  await centre();
  await page.waitForTimeout(150);
  await typefacesIn(page);
  await centre();
  await page.waitForTimeout(100);
}

/* Runs in the page (pass it to page.evaluate): the words that sit under a small button floating over the page,
   such as the side-projects button, as short lines. It looks at the lines of text themselves, not at the
   boxes around them, and at whatever is on screen at the moment. */
const wordsUnderButtons = () => {
  const floating = [...document.querySelectorAll('body *')].filter((e) => {
    const c = getComputedStyle(e), r = e.getBoundingClientRect();
    return c.position === 'fixed' && c.visibility !== 'hidden' && parseFloat(c.opacity) > 0.05 && r.width > 0 && r.width < 120 && r.height < 120 && r.top > window.innerHeight / 2;
  });
  const found = new Set();
  for (const button of floating) {
    const b = button.getBoundingClientRect();
    for (const el of document.querySelectorAll('body *')) {
      if (button.contains(el) || el.contains(button)) continue;
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1)) continue;
      const c = getComputedStyle(el);
      if (c.visibility === 'hidden' || parseFloat(c.opacity) < 0.05) continue;
      // What a scrolling box cuts off cannot be seen, so only the part of each line inside every such box counts.
      const windows = [];
      for (let box = el.parentElement; box && box !== document.documentElement; box = box.parentElement) {
        const o = getComputedStyle(box);
        if (o.overflowX !== 'visible' || o.overflowY !== 'visible') windows.push(box.getBoundingClientRect());
      }
      const range = document.createRange(); range.selectNodeContents(el);
      for (const line of range.getClientRects()) {
        let left = line.left, right = line.right, top = line.top, bottom = line.bottom;
        for (const w of windows) { left = Math.max(left, w.left); right = Math.min(right, w.right); top = Math.max(top, w.top); bottom = Math.min(bottom, w.bottom); }
        const across = Math.min(right, b.right) - Math.max(left, b.left), down = Math.min(bottom, b.bottom) - Math.max(top, b.top);
        if (right - left > 2 && across > 2 && down > 2) { found.add(`"${el.textContent.trim().slice(0, 24)}" under ${String(button.className).split(' ')[0] || button.id}`); break; }
      }
    }
  }
  return [...found];
};

/* The colour of one pixel on screen, as [r, g, b]. x and y are measured from the top left of the window. */
async function pixelAt(page, x, y) {
  const png = await page.screenshot({ clip: { x: Math.round(x), y: Math.round(y), width: 1, height: 1 } });
  let at = 8;
  let colourType = 2;
  const data = [];
  while (at < png.length) {
    const length = png.readUInt32BE(at);
    const type = png.toString('latin1', at + 4, at + 8);
    if (type === 'IHDR') colourType = png[at + 8 + 9];
    if (type === 'IDAT') data.push(png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  if (colourType !== 2 && colourType !== 6) throw new Error('pixelAt: unexpected screenshot format ' + colourType);
  const raw = zlib.inflateSync(Buffer.concat(data));   // one filter byte, then the pixel
  return [raw[1], raw[2], raw[3]];
}
// Browsers differ by a few levels in how they paint the same picture, and a fade may be a frame from done,
// so "the same colour" allows a little slack. The stand-in cover is pure magenta, far from any drawn cover.
const sameColour = (a, b, slack = 12) => Math.abs(a[0] - b[0]) <= slack && Math.abs(a[1] - b[1]) <= slack && Math.abs(a[2] - b[2]) <= slack;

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

module.exports = {
  BASE, BASE_MANY, COVERS, ENGINE, OUT, ROOT, PAGES, AXE_TAGS, COVER_COLOUR, COVER_HOST,
  launch, launchWithOwnContrastTheme, guard, newPage, arrived, bring, typefacesIn, wordsUnderButtons, coverRequests, pixelAt, sameColour, reporter, axeViolations,
};
