// Every theme, used with the keyboard alone: the page's landmarks, the skip link, and a walk through every stop
// of the Tab key. A stop fails if a sighted keyboard user could not follow it: focus on something invisible or
// off screen, or focus with nothing drawn to show it.
// Usage: node keyboard.js
const { BASE, ENGINE, launch, newPage, reporter } = require('./helpers');

const THEMES = [
  ['home', '/'], ['systems-view', '/systems-view/'], ['corporate-polished', '/corporate-polished/'],
  ['creative-dynamic', '/creative-dynamic/'], ['minimal-elegant', '/minimal-elegant/'], ['tech-forward', '/tech-forward/'],
];
const OLDER = THEMES.slice(2).map(([name]) => name);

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
  return {
    key: [el.tagName, el.id, String(el.className).slice(0, 40), el.getAttribute('href') || '', (el.textContent || '').trim().slice(0, 24)].join('|'),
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
    }));
    await page.keyboard.press('Tab'); await page.waitForTimeout(250);
    const skip = await page.evaluate(() => { const a = document.activeElement; const r = a.getBoundingClientRect(); return { isSkip: a.matches('a.skip, a[href="#main"], a[href="#top"], a[href="#content"]'), href: a.getAttribute('href'), onScreen: r.top >= 0 && r.bottom <= innerHeight && r.width > 40, text: (a.textContent || '').trim() }; });
    await page.keyboard.press('Enter'); await page.waitForTimeout(500);
    const landed = await page.evaluate((href) => { const target = document.querySelector(href || '#main'); const a = document.activeElement; return { focusInTarget: !!target && (a === target || target.contains(a) || a === document.body), targetIsMain: !!target && (target.tagName === 'MAIN' || !!target.closest('main') || !!target.querySelector('main')) }; }, skip.href);
    await context.close();
    t.check(frame.mains === 1 && frame.firstHeadings === 1 && frame.heading.length > 5 && frame.outsideLandmarks.length === 0 && skip.isSkip && skip.onScreen && landed.focusInTarget,
      `${name.padEnd(19)} one main landmark, one first heading, and a skip link that shows itself and leads past the menu`, { frame, skip, landed });

    // --- A walk with the Tab key, on a computer and on a phone-sized window ---
    for (const width of [1280, 390]) {
      ({ context, page } = await newPage(browser, { viewport: { width, height: 800 }, reducedMotion: 'reduce' }));
      await page.goto(BASE + path, { waitUntil: 'load' }); await page.waitForTimeout(600);
      const closed = await page.evaluate(() => ['mobileMenu', 'themePalette', 'palette'].filter((id) => { const e = document.getElementById(id); return e && !e.classList.contains('open') && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none'; }));
      const seen = new Set(); const lost = []; let stops = 0;
      for (let i = 0; i < 300; i += 1) {
        await page.keyboard.press('Tab');
        await page.waitForTimeout(40);
        const stop = await page.evaluate(stopNow);
        if (!stop) continue;
        if (seen.has(stop.key)) { if (seen.size > 3) break; continue; }
        seen.add(stop.key); stops += 1;
        if (stop.invisible) lost.push(`invisible: ${stop.label}`);
        else if (stop.offScreen) lost.push(`off screen: ${stop.label}`);
        else if (!stop.marked) lost.push(`nothing drawn around: ${stop.label}`);
      }
      await context.close();
      // A page with a menu, an index and a footer has well over ten stops. Fewer means the walk did not work.
      t.check(stops >= 10 && lost.length === 0 && closed.length === 0,
        `${name.padEnd(19)} ${String(width).padStart(4)}px: all ${stops} stops of the Tab key can be seen and are marked, and closed panels are out of reach`, { stops, lost: lost.slice(0, 8), closedPanelsStillReachable: closed });
    }
  }

  // Safari itself only stops at links when "Press Tab to highlight each item" is switched on in its settings.
  if (ENGINE === 'webkit') console.log('     (Safari\'s engine is walked here with that setting on, as Playwright provides it.)');

  t.done();
  await browser.close();
})();
