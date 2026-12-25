// Every theme, used with the keyboard alone: the page's landmarks, the skip link, and a walk through every stop
// of the Tab key, forwards and backwards. A stop fails if a sighted keyboard user could not follow it: focus on
// something invisible or off screen, or focus with nothing drawn to show it. Where a theme has a back-to-top
// button, it is pressed too: the keyboard has to go up with the page.
//
// Safari stops only at buttons and fields until "Press Tab to highlight each item on a webpage" is switched on
// in its settings, and the build of its engine that Playwright provides has no such switch. There the skip link
// is given focus directly, and the walk covers the stops Safari makes as it comes.
// Usage: node keyboard.js
const { BASE, ENGINE, launch, newPage, reporter } = require('./helpers');

const THEMES = [
  ['home', '/'], ['systems-view', '/systems-view/'], ['corporate-polished', '/corporate-polished/'],
  ['creative-dynamic', '/creative-dynamic/'], ['minimal-elegant', '/minimal-elegant/'], ['tech-forward', '/tech-forward/'],
];
const TAB_STOPS_AT_LINKS = ENGINE !== 'webkit';
// A page with a menu, an index and a footer has well over twenty stops. Fewer means the walk did not work.
const FEWEST_STOPS = TAB_STOPS_AT_LINKS ? 20 : 3;

// Runs in the page: what a sighted keyboard user would make of the element that has focus.
const stopNow = () => {
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) return null;
  const box = el.getBoundingClientRect();
  let opacity = 1, shown = true;
  for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
    const c = getComputedStyle(e);
    opacity *= parseFloat(c.opacity);
    if (c.visibility === 'hidden' || c.display === 'none') shown = false;
  }
  const style = getComputedStyle(el);
  // Each element is numbered the first time it has focus. Two links with the same words are still two stops,
  // and the walk is over when focus comes back to a number it has already had.
  if (!el.__stop) { window.__stops = (window.__stops || 0) + 1; el.__stop = window.__stops; }
  return {
    key: el.__stop,
    label: `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0] || el.id || '-'} "${(el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 26)}"`,
    invisible: !shown || opacity < 0.1 || box.width === 0 || box.height === 0,
    offScreen: box.bottom <= 0 || box.top >= window.innerHeight || box.right <= 0 || box.left >= window.innerWidth,
    marked: (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 1) || style.boxShadow !== 'none',
  };
};

(async () => {
  const browser = await launch();
  const t = reporter('keyboard');

  for (const [name, path] of THEMES) {
    // --- Landmarks, the first heading and the skip link ---
    let { context, page } = await newPage(browser, { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    await page.goto(BASE + path, { waitUntil: 'load' }); await page.waitForTimeout(600);
    const frame = await page.evaluate(() => ({
      mains: document.querySelectorAll('main').length,
      firstHeadings: document.querySelectorAll('h1').length,
      heading: (document.querySelector('h1') || {}).textContent ? document.querySelector('h1').textContent.replace(/\s+/g, ' ').trim() : '',
      outsideLandmarks: [...document.body.children].filter((e) => !/^(MAIN|HEADER|NAV|FOOTER|SCRIPT|DIALOG|A|NOSCRIPT|TEMPLATE)$/.test(e.tagName) && e.getClientRects().length && (e.textContent || '').trim().length > 40 && !e.matches('.mobile-menu, .pl-modal, .cp, [role="dialog"], [aria-hidden="true"]')).map((e) => e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0]),
      // The skip link has to be the first thing in the page that can take focus, or it skips nothing.
      firstInPage: (() => { const first = document.querySelector('a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])'); return !!first && first.matches('a.skip, a[href="#main"]'); })(),
    }));
    if (TAB_STOPS_AT_LINKS) await page.keyboard.press('Tab');
    else await page.evaluate(() => { const a = document.querySelector('a.skip, a[href="#main"]'); if (a) a.focus(); });
    await page.waitForTimeout(250);
    const skip = await page.evaluate(() => { const a = document.activeElement; const r = a.getBoundingClientRect(); return { isSkip: a.matches('a.skip, a[href="#main"], a[href="#top"], a[href="#content"]'), href: a.getAttribute('href'), onScreen: r.top >= 0 && r.bottom <= innerHeight && r.width > 40, text: (a.textContent || '').trim() }; });
    await page.keyboard.press('Enter'); await page.waitForTimeout(500);
    const landed = await page.evaluate((href) => { const target = document.querySelector(href || '#main'); const a = document.activeElement; return { focusInTarget: !!target && (a === target || target.contains(a) || a === document.body), targetIsMain: !!target && (target.tagName === 'MAIN' || !!target.closest('main') || !!target.querySelector('main')) }; }, skip.href);
    await context.close();
    t.check(frame.mains === 1 && frame.firstHeadings === 1 && frame.heading.length > 5 && frame.outsideLandmarks.length === 0 && frame.firstInPage && skip.isSkip && skip.onScreen && landed.focusInTarget,
      `${name.padEnd(19)} one main landmark, one first heading, and a skip link that comes first, shows itself and leads past the menu`, { frame, skip, landed });

    // --- A walk with the Tab key, there and back, on a computer and on a phone-sized window ---
    for (const width of [1280, 390]) {
      const lost = []; const counts = []; let closed = [];
      for (const [key, way] of [['Tab', 'forwards'], ['Shift+Tab', 'backwards']]) {
        // A fresh page each way: the walk back starts at the top of the page, before anything has been scrolled.
        ({ context, page } = await newPage(browser, { viewport: { width, height: 800 }, reducedMotion: 'reduce' }));
        await page.goto(BASE + path, { waitUntil: 'load' }); await page.waitForTimeout(600);
        closed = await page.evaluate(() => ['mobileMenu', 'themePalette', 'palette'].filter((id) => { const e = document.getElementById(id); return e && !e.classList.contains('open') && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none'; }));
        const seen = new Set();
        for (let i = 0; i < 400; i += 1) {
          await page.keyboard.press(key);
          await page.waitForTimeout(40);
          const stop = await page.evaluate(stopNow);
          if (!stop) continue;
          if (seen.has(stop.key)) break;
          seen.add(stop.key);
          if (stop.invisible) lost.push(`${way}, invisible: ${stop.label}`);
          else if (stop.offScreen) lost.push(`${way}, off screen: ${stop.label}`);
          else if (!stop.marked) lost.push(`${way}, nothing drawn around: ${stop.label}`);
        }
        counts.push(seen.size);
        await context.close();
      }
      t.check(Math.min(...counts) >= FEWEST_STOPS && lost.length === 0 && closed.length === 0,
        `${name.padEnd(19)} ${String(width).padStart(4)}px: every stop of the Tab key can be seen and is marked, ${counts[0]} forwards and ${counts[1]} backwards, and closed panels are out of reach`, { stops: counts, lost: lost.slice(0, 8), closedPanelsStillReachable: closed });
    }

    // --- "Back to top", pressed with the keyboard ---
    // The button comes last in the page's order. If focus stayed on it, the next press of Tab would carry on
    // from the foot of the page, and Shift+Tab would scroll straight back down. Motion is left on here, as
    // most visitors have it: the page glides up while the button fades away under the keyboard.
    ({ context, page } = await newPage(browser, { viewport: { width: 1280, height: 800 } }));
    await page.goto(BASE + path, { waitUntil: 'load' }); await page.waitForTimeout(600);
    if (await page.evaluate(() => !!document.querySelector('#backToTop, #btt'))) {
      const went = {};
      for (const key of ['Tab', 'Shift+Tab']) {
        await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
        await page.waitForFunction(() => document.querySelector('#backToTop, #btt').classList.contains('visible'), null, { timeout: 8000 }).catch(() => {});
        await page.waitForTimeout(450);   // the button fades in
        await page.focus('#backToTop, #btt');
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => window.scrollY === 0, null, { timeout: 12000 }).catch(() => {});
        await page.waitForTimeout(500);   // and fades out again
        const atTop = await page.evaluate(() => { const first = document.querySelector('body > header, body > nav'); return window.scrollY === 0 && !!first && first.contains(document.activeElement); });
        await page.keyboard.press(key); await page.waitForTimeout(300);
        const next = await page.evaluate(stopNow);
        // Going backwards from the top, focus may leave the page for the browser's own bar. That is still the top.
        went[key] = { atTop, next: next ? next.label : 'out of the page', seen: !next || (!next.invisible && !next.offScreen), pageAt: await page.evaluate(() => Math.round(window.scrollY)) };
      }
      t.check(['Tab', 'Shift+Tab'].every((key) => went[key].atTop && went[key].seen && went[key].pageAt === 0),
        `${name.padEnd(19)} "Back to top" by keyboard: the keyboard goes up with the page, and the next press either way stays at the top`, went);
    }
    await context.close();
  }

  if (!TAB_STOPS_AT_LINKS) console.log('     (Safari\'s engine: the skip link was given focus directly, and the walks cover buttons and fields only. See the top of this file.)');

  t.done();
  await browser.close();
})();
