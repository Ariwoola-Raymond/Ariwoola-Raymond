// The Systems View theme: accessibility in light and dark, nine screen widths, its controls, and JavaScript off.
// Usage: node sv_checks.js
const { BASE, launch, newPage, reporter, axeViolations } = require('./helpers');

const URL = BASE + '/systems-view/';

(async () => {
  const browser = await launch();
  const t = reporter('sv_checks');

  // Accessibility in both modes, on a desktop and on a phone.
  for (const [label, viewport, mode] of [['desktop, light', { width: 1440, height: 900 }, 'light'], ['desktop, dark', { width: 1440, height: 900 }, 'dark'], ['phone, light', { width: 390, height: 844 }, 'light'], ['phone, dark', { width: 390, height: 844 }, 'dark']]) {
    const { context, page } = await newPage(browser, { viewport, reducedMotion: 'reduce' });
    await page.addInitScript((m) => { try { localStorage.setItem('ra-theme-systems', m); } catch (e) { /* no storage */ } }, mode);
    await page.goto(URL, { waitUntil: 'networkidle' }); await page.waitForTimeout(500);
    const violations = await axeViolations(page);
    t.check(!violations.length, `${label}: ${violations.length} accessibility violation(s)`, violations.join('\n       '));
    await context.close();
  }

  // Widths: the page never scrolls sideways and nothing in the main content pokes out of the screen.
  for (const w of [320, 360, 414, 600, 768, 900, 1024, 1280, 1920]) {
    const { context, page } = await newPage(browser, { viewport: { width: w, height: 900 } });
    await page.goto(URL, { waitUntil: 'load' }); await page.waitForTimeout(900);
    const r = await page.evaluate(() => {
      const de = document.documentElement, vw = de.clientWidth;
      const bad = [...document.querySelectorAll('main *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > vw + 1 || b.left < -1) && !e.closest('svg, dialog'); }).slice(0, 3).map((e) => e.className || e.tagName);
      return { overflow: de.scrollWidth - vw, bad };
    });
    t.check(r.overflow === 0 && !r.bad.length, `${String(w).padStart(4)}px wide: no sideways scroll`, r);
    await context.close();
  }

  // Controls.
  let { context, page } = await newPage(browser, { viewport: { width: 1440, height: 900 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  await page.click('#modeBtn'); await page.waitForTimeout(300);
  const mode = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, stored: localStorage.getItem('ra-theme-systems'), pressed: document.getElementById('modeBtn').getAttribute('aria-pressed'), meta: document.querySelector('meta[name=theme-color]').content }));
  t.check(mode.theme === 'dark' && mode.stored === 'dark' && mode.pressed === 'true' && mode.meta === '#0b1019', 'the switch turns dark mode on and saves it', mode);
  await page.click('.map a[href="#skills"]'); await page.waitForTimeout(1400);
  const jump = await page.evaluate(() => ({ hash: location.hash, top: Math.round(document.getElementById('skills').getBoundingClientRect().top), path: document.getElementById('pathNow').textContent }));
  t.check(jump.hash === '#skills' && jump.top >= -5 && jump.top <= 120 && jump.path === 'capabilities', 'a node on the map jumps to its section and the path readout follows', jump);
  await page.evaluate(() => document.querySelector('[data-open-projects]').scrollIntoView({ block: 'center' })); await page.waitForTimeout(700);
  await page.click('[data-open-projects]'); await page.waitForTimeout(400);
  const launcher = await page.evaluate(() => document.querySelector('.pl-modal').classList.contains('is-open'));
  t.check(launcher, '"Browse more side projects" opens the projects launcher');
  await page.keyboard.press('Escape');
  const live = await page.evaluate(() => [...document.querySelectorAll('.stop--live .node__title')].map((e) => e.textContent));
  t.check(live.length === 1, 'exactly one role is marked as the live one', live);
  t.check(!errors.length, 'no page errors', errors);
  await context.close();

  // No JavaScript.
  ({ context, page } = await newPage(browser, { viewport: { width: 1280, height: 800 }, javaScriptEnabled: false }));
  await page.goto(URL, { waitUntil: 'load' }); await page.waitForTimeout(500);
  const nojs = await page.evaluate(() => ({ hidden: [...document.querySelectorAll('main *')].filter((e) => getComputedStyle(e).opacity === '0').length, roles: document.querySelectorAll('.stop').length, words: document.body.innerText.split(/\s+/).length }));
  t.check(nojs.hidden === 0 && nojs.roles === 6 && nojs.words > 1200, 'without JavaScript nothing is hidden', nojs);
  await context.close();

  t.done();
  await browser.close();
})();
