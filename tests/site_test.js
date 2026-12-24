// Every built page, on a desktop and on a phone: loads cleanly, shows the shared content, leaks no contact details.
// Usage: node site_test.js
const fs = require('fs');
const path = require('path');
const { BASE, OUT, ROOT, PAGES, launch, newPage, reporter } = require('./helpers');
const { readingPlan } = require('./fixture');

// How many books the Reading shelf should hold, worked out from the content file.
const books = readingPlan(JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'site.json'), 'utf8'))).shelf.length;

(async () => {
  const browser = await launch();
  const t = reporter('site_test');
  for (const [name, path] of PAGES) {
    for (const [tag, w, h, mobile] of [['d', 1440, 900, false], ['m', 390, 844, true]]) {
      const { context, page } = await newPage(browser, { viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile });
      const errors = [], failed = [];
      page.on('pageerror', (e) => errors.push(e.message.slice(0, 140)));
      // A book cover that fails to load is an expected case with its own test (reading_test.js), so it is not counted here.
      page.on('response', (r) => { if (r.status() >= 400 && !/cloudflareinsights|covers\.openlibrary\.org/.test(r.url())) failed.push(r.status() + ' ' + r.url().replace(BASE, '')); });
      await page.goto(BASE + path, { waitUntil: 'load' });
      await page.waitForTimeout(1500);
      // Measured here too, before any scrolling: a block waiting to slide in from the side can widen the page until it arrives.
      const overflowAtTop = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      // Scroll the whole page so every scroll-triggered entrance has run before anything is measured.
      const total = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < total; y += Math.round(h * 0.7)) { await page.evaluate((v) => window.scrollTo(0, v), y); await page.waitForTimeout(110); }
      await page.waitForTimeout(2600);
      const info = await page.evaluate(() => {
        const de = document.documentElement, q = (s) => document.querySelector(s), qa = (s) => [...document.querySelectorAll(s)];
        const exp = q('#experience');
        const pce = q('#people-experience');
        const hiddenText = qa('main *, section *').filter((e) => e.children.length === 0 && e.textContent.trim().length > 30 && parseFloat(getComputedStyle(e).opacity) === 0 && e.getClientRects().length).length;
        return {
          overflow: de.scrollWidth - de.clientWidth,
          roles: exp ? exp.querySelectorAll('[class*="date"], [class*="year"]').length : -1,
          order: exp ? (exp.textContent.indexOf('Senior Manager') > -1 && exp.textContent.indexOf('Senior Manager') < exp.textContent.indexOf('Knowledge Office Lead')) : false,
          counters: qa('[data-count]').map((e) => e.textContent.trim()),
          stops: document.querySelectorAll('.track .stop').length,
          pce: !!pce, pceCards: pce ? pce.querySelectorAll('.pce-card').length : 0, pceCss: pce ? getComputedStyle(pce.querySelector('.pce-grid')).display : null,
          pceBeforeEducation: pce && q('#education') ? !!(pce.compareDocumentPosition(q('#education')) & Node.DOCUMENT_POSITION_FOLLOWING) : null,
          themeLinks: qa('.ts a').map((a) => a.getAttribute('href') + (a.getAttribute('aria-current') ? '*' : '')),
          tel: qa('a[href^="tel:"]').length,
          img: qa('img').map((i) => (i.currentSrc || i.src).split('/').pop() + (i.naturalWidth ? '' : '!BROKEN')),
          fab: !!q('.pl-fab'),
          mail: qa('a[href^="mailto:"]').length + (/gmail\.com/.test(document.documentElement.innerHTML) ? 1 : 0),
          ai: !!q('#ai'), aiItems: qa('#ai li').length,
          books: qa('#reading [data-reading-shelf] > li').length,
          contactHref: (q('#contact a[href*="linkedin"]') || {}).href || null,
          hiddenText,
          policy: (q('meta[http-equiv="Content-Security-Policy"]') || {}).content || '',
          blocked: (window.__blockedByPolicy || []).slice(0, 6),
        };
      });
      await page.evaluate(() => { const e = document.getElementById('experience'); window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 70); });
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${OUT}/${name}-${tag}-career.png` });

      const problems = [];
      if (errors.length) problems.push('JS errors ' + JSON.stringify(errors));
      if (failed.length) problems.push('failed requests ' + JSON.stringify(failed));
      if (info.overflow > 1) problems.push('sideways overflow ' + info.overflow + 'px');
      if (overflowAtTop > 1) problems.push('sideways overflow at the top of the page, before scrolling: ' + overflowAtTop + 'px');
      if (info.roles !== 6 && info.stops !== 6) problems.push('roles=' + info.roles);
      if (!info.order) problems.push('current role is not first');
      if (!info.pce || info.pceCards !== 4 || info.pceCss !== 'grid' || info.pceBeforeEducation !== true) problems.push('people-experience ' + JSON.stringify([info.pce, info.pceCards, info.pceCss, info.pceBeforeEducation]));
      if (info.tel) problems.push('tel links ' + info.tel);
      if (info.themeLinks.length < 5) problems.push('theme links ' + info.themeLinks.length);
      if (info.img.some((i) => /BROKEN|profile\.jpg/.test(i))) problems.push('images ' + info.img);
      if (!info.fab) problems.push('no projects launcher');
      if (info.mail) problems.push('email still present: ' + info.mail);
      if (!info.ai || info.aiItems < 11) problems.push('AI section missing or short: ' + info.aiItems);
      if (info.books !== books) problems.push(`Reading shelf shows ${info.books} book(s), expected ${books}`);
      if (!info.contactHref) problems.push('no LinkedIn contact link');
      if (info.hiddenText) problems.push('still-hidden text blocks: ' + info.hiddenText);
      if (!/script-src 'self' 'sha256-/.test(info.policy) || !/object-src 'none'/.test(info.policy)) problems.push('the page carries no Content Security Policy');
      if (info.blocked.length) problems.push('the security policy blocked something the page needs: ' + JSON.stringify(info.blocked));
      // The four older themes count their headline figures up on screen; the final values must match the content file.
      if (!['home', 'executive-brief', 'systems-view'].includes(name) && info.counters.join('|') !== '10+|10,000+|100+|240') problems.push('counters ' + info.counters.join('|'));
      t.check(!problems.length, `${name.padEnd(19)} ${tag}  themes:${info.themeLinks.join(' ')}  img:${info.img.join(',')}`, problems.join('\n       '));
      await context.close();
    }
  }
  t.done('all page views pass');
  await browser.close();
})();
