// The home page under three conditions: JavaScript off, reduced motion, and nine screen widths.
// Usage: node modes.js
const { BASE, OUT, launch, newPage, reporter } = require('./helpers');

const URL = BASE + '/';

(async () => {
  const browser = await launch();
  const t = reporter('modes');

  // 1) No JavaScript: everything must still be readable.
  let { context, page } = await newPage(browser, { viewport: { width: 1280, height: 800 }, javaScriptEnabled: false });
  await page.goto(URL, { waitUntil: 'load' }); await page.waitForTimeout(800);
  const nojs = await page.evaluate(() => ({
    hidden: [...document.querySelectorAll('main *')].filter((e) => getComputedStyle(e).opacity === '0').length,
    panels: [...document.querySelectorAll('.sit__panel')].filter((p) => p.getClientRects().length).length,
    bands: document.querySelectorAll('main [data-nav]').length,
    words: document.body.innerText.split(/\s+/).length,
  }));
  t.check(nojs.hidden === 0 && nojs.panels === 6 && nojs.bands >= 10 && nojs.words > 1500, 'without JavaScript nothing is hidden and all six situation panels show', nojs);
  await page.screenshot({ path: `${OUT}/home-nojs-full.png`, fullPage: true });
  await context.close();

  // 2) Reduced motion: nothing waits for an entrance effect, the counters show their final figures.
  ({ context, page } = await newPage(browser, { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }));
  await page.goto(URL, { waitUntil: 'networkidle' }); await page.waitForTimeout(500);
  const reduced = await page.evaluate(() => ({
    waiting: document.querySelectorAll('[data-reveal]').length,
    opacityZero: [...document.querySelectorAll('main *')].filter((e) => getComputedStyle(e).opacity === '0').length,
    firstCount: document.querySelector('.count').textContent,
    scroll: getComputedStyle(document.documentElement).scrollBehavior,
  }));
  t.check(reduced.waiting === 0 && reduced.opacityZero === 0 && reduced.firstCount === '10,000' && reduced.scroll === 'auto', 'with reduced motion everything is visible at once', reduced);
  await context.close();

  // 3) Widths: the page never scrolls sideways, and the situation tabs change from a column to a row at 860px.
  for (const w of [320, 360, 414, 600, 768, 820, 1024, 1280, 1920]) {
    ({ context, page } = await newPage(browser, { viewport: { width: w, height: 900 } }));
    await page.goto(URL, { waitUntil: 'load' }); await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const de = document.documentElement;
      return { overflow: de.scrollWidth - de.clientWidth, orient: document.querySelector('.sit__list').getAttribute('aria-orientation') };
    });
    t.check(r.overflow === 0 && r.orient === (w <= 860 ? 'horizontal' : 'vertical'), `${String(w).padStart(4)}px wide: no sideways scroll, tabs ${r.orient}`, r);
    if (w === 820 || w === 1920) await page.screenshot({ path: `${OUT}/home-w${w}.png` });
    await context.close();
  }

  t.done();
  await browser.close();
})();
