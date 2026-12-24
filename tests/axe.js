// Accessibility scan (axe-core, WCAG 2.1 A and AA) of the home page in each colour palette, plus a check of its structure.
// Usage: node axe.js
const { BASE, launch, newPage, reporter, axeViolations } = require('./helpers');

const RUNS = [
  ['desktop, petrol', { width: 1440, height: 900 }, 'petrol', false],
  ['phone, graphite', { width: 390, height: 844 }, 'graphite', false],
  ['desktop, midnight', { width: 1440, height: 900 }, 'midnight', false],
  ['desktop, midnight, section index open', { width: 1440, height: 900 }, 'midnight', true],
  ['desktop, black and white', { width: 1440, height: 900 }, 'mono', false],
  ['phone, black and white', { width: 390, height: 844 }, 'mono', false],
];

(async () => {
  const browser = await launch();
  const t = reporter('axe');
  for (const [label, viewport, palette, openIndex] of RUNS) {
    const { context, page } = await newPage(browser, { viewport, reducedMotion: 'reduce' });
    await page.addInitScript((p) => { try { localStorage.setItem('ra-theme-brief', p); } catch (e) { /* no storage */ } }, palette);
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    if (openIndex) { await page.click('#indexBtn'); await page.waitForTimeout(400); }
    const violations = await axeViolations(page);
    t.check(!violations.length, `${label}: ${violations.length} accessibility violation(s)`, violations.join('\n       '));
    await context.close();
  }

  // Structure: unique ids, references that resolve, one h1.
  const { context, page } = await newPage(browser);
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  const s = await page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
    const refs = [...document.querySelectorAll('[aria-controls],[aria-labelledby]')].flatMap((e) => [e.getAttribute('aria-controls'), e.getAttribute('aria-labelledby')]).filter(Boolean).flatMap((v) => v.split(' '));
    const hrefs = [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href').slice(1)).filter(Boolean);
    return {
      duplicateIds: ids.filter((v, i) => ids.indexOf(v) !== i),
      brokenAria: refs.filter((r) => !document.getElementById(r)),
      brokenAnchors: [...new Set(hrefs.filter((h) => !document.getElementById(h)))],
      h1: document.querySelectorAll('h1').length,
    };
  });
  t.check(!s.duplicateIds.length && !s.brokenAria.length && !s.brokenAnchors.length && s.h1 === 1, 'structure: ids are unique, every reference and in-page link resolves, one h1', s);
  await context.close();

  t.done();
  await browser.close();
})();
