// The Reading section on every theme: the shelf, its covers and the full-collection dialog.
//
// Covers come from Open Library in the visitor's browser, laid over a cover drawn in CSS. The tests never call
// Open Library (see helpers.js), so run this twice to see both sides:
//   node reading_test.js                   every cover loads (a magenta stand-in)
//   COVERS=missing node reading_test.js    every cover fails, so the drawn covers must show
//
// The dialog only exists when the list is longer than the shelf. run-all.js builds a long test list for that
// and passes its address in BASE_MANY; without it, those checks are skipped and the run says so.
const fs = require('fs');
const path = require('path');
const { BASE, BASE_MANY, COVERS, OUT, ROOT, PAGES, COVER_COLOUR, launch, newPage, coverRequests, pixelAt, sameColour, reporter, axeViolations, bring } = require('./helpers');
const { readingPlan } = require('./fixture');

const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const plan = readingPlan(read(path.join(ROOT, 'content', 'site.json')));
const manyFile = process.env.CONTENT_MANY || path.join(OUT, 'reading-many.json');
const planMany = BASE_MANY && fs.existsSync(manyFile) ? readingPlan(read(manyFile)) : null;

const LARGE = /^https:\/\/covers\.openlibrary\.org\/b\/id\/\d+-L\.jpg\?default=false$/;
const SMALL = /^https:\/\/covers\.openlibrary\.org\/b\/id\/\d+-M\.jpg\?default=false$/;
const DESKTOP = { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' };
// When covers load, each is asked for once. When they fail, the browser may ask again, so only a minimum holds.
const asked = (count, expected) => (COVERS === 'ok' ? count === expected : count >= expected);

/* What the shelf on this page shows, read back from the page. */
const shelfOnPage = (page) => page.evaluate(() => {
  const section = document.getElementById('reading');
  const shelf = document.querySelector('[data-reading-shelf]');
  if (!section || !shelf) return null;
  const follows = (a, b) => !!(a && b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING));
  return {
    nav: section.getAttribute('data-nav'),
    afterPeople: follows(document.getElementById('people-experience'), section),
    beforeEducation: follows(section, document.getElementById('education')),
    books: [...shelf.children].map((li) => {
      const heading = li.querySelector('h3');
      const link = heading && heading.querySelector('a');
      return {
        title: heading ? heading.textContent.trim() : '',
        text: li.textContent,
        href: link ? link.getAttribute('href') : null,
        drawnTitle: (li.querySelector('.bk__title') || {}).textContent || '',
        coverHidden: (li.querySelector('.bk') || document.body).getAttribute('aria-hidden'),
        picture: !!li.querySelector('.bk__img'),
      };
    }),
    openers: document.querySelectorAll('[data-reading-open]').length,
    dialogs: document.querySelectorAll('#reading-all').length,
    credit: (section.querySelector('.rd-credit a') || {}).href || null,
    // How far anything in the section sticks out of the screen sideways. (Measured on the section alone:
    // two older themes slide their About block in from the side, which widens the page until it has been seen.)
    overflow: Math.max(0, ...[...section.querySelectorAll('*')].map((e) => { const r = e.getBoundingClientRect(); return r.width ? Math.max(Math.round(r.right - document.documentElement.clientWidth), Math.round(-r.left)) : 0; })),
  };
});

/* Compares the shelf with the plan and returns what is wrong (nothing, when all is right). */
function shelfProblems(s, p) {
  if (!s) return ['no Reading section or shelf on the page'];
  const problems = [];
  if (!s.nav) problems.push('the section has no data-nav label');
  if (!s.afterPeople || !s.beforeEducation) problems.push('not between People experience and Education');
  if (s.books.map((b) => b.title).join(' | ') !== p.shelf.map((b) => b.title).join(' | ')) problems.push('shelf shows: ' + s.books.map((b) => b.title).join(' | '));
  s.books.forEach((b, i) => {
    const want = p.shelf[i];
    if (!want) return;
    if (!b.text.includes(want.author)) problems.push(`${want.title}: author missing`);
    if (want.line && !b.text.includes(want.line)) problems.push(`${want.title}: note missing`);
    const wantLink = want.isbn ? `https://openlibrary.org/isbn/${want.isbn}` : want.ol ? `https://openlibrary.org/works/${want.ol}` : null;
    if ((b.href || null) !== wantLink) problems.push(`${want.title}: link is ${b.href}`);
    if (b.drawnTitle !== want.title || b.coverHidden !== 'true') problems.push(`${want.title}: drawn cover is wrong`);
    if (b.picture !== !!want.cover) problems.push(`${want.title}: picture layer ${b.picture ? 'present' : 'absent'}`);
  });
  if (s.openers !== (p.more ? 1 : 0) || s.dialogs !== (p.more ? 1 : 0)) problems.push(`full-collection link ${s.openers}, dialog ${s.dialogs}, expected ${p.more ? 1 : 0} of each`);
  if (!!s.credit !== p.allCovers > 0) problems.push('Open Library credit line ' + (s.credit ? 'present' : 'absent'));
  if (s.overflow > 0) problems.push('sideways overflow ' + s.overflow + 'px');
  return problems;
}

/* The colour in the middle of the nth cover on the shelf, and whether its drawn title is on screen. */
async function coverLook(page, index) {
  const box = await page.evaluate((i) => {
    const cover = document.querySelectorAll('[data-reading-shelf] > li .bk')[i];
    cover.scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = cover.getBoundingClientRect();
    const title = cover.querySelector('.bk__title').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, titleShown: title.width > 0 && title.height > 0 };
  }, index);
  await page.waitForTimeout(250);
  return { colour: await pixelAt(page, box.x, box.y), titleShown: box.titleShown };
}

async function bringShelfIntoView(page) {
  await page.evaluate(() => document.querySelector('[data-reading-shelf]').scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForTimeout(900);
}

(async () => {
  const browser = await launch();
  const t = reporter(`reading_test (covers ${COVERS})`);
  console.log(`Covers in this run: ${COVERS === 'ok' ? 'every cover loads' : 'every cover fails (404)'}. The site lists ${plan.books.length} books, ${plan.shelf.length} on the shelf.\n`);

  /* ---------- A. The real content, on every page ---------- */
  const firstWithCover = plan.shelf.findIndex((b) => b.cover);
  for (const [name, route] of PAGES) {
    for (const [size, options] of [['desktop', DESKTOP], ['phone', PHONE]]) {
      const { context, page } = await newPage(browser, options);
      const errors = []; page.on('pageerror', (e) => errors.push(e.message.slice(0, 120)));
      await page.goto(BASE + route, { waitUntil: 'load' });
      await page.waitForTimeout(900);
      const early = coverRequests(page).length;
      await bringShelfIntoView(page);
      const requests = coverRequests(page);
      const problems = shelfProblems(await shelfOnPage(page), plan);
      if (early !== 0) problems.push(`${early} cover request(s) before the shelf came near the screen`);
      if (!asked(requests.length, plan.shelfCovers) || !requests.every((u) => LARGE.test(u))) problems.push(`cover requests: ${requests.length}, expected ${plan.shelfCovers} large covers by number`);
      if (firstWithCover !== -1) {
        const look = await coverLook(page, firstWithCover);
        const loaded = sameColour(look.colour, COVER_COLOUR);
        if (COVERS === 'ok' && !loaded) problems.push('the cover picture is not showing: middle of the cover is rgb(' + look.colour.join(',') + ')');
        if (COVERS === 'missing' && (loaded || !look.titleShown)) problems.push('the drawn cover is not showing after the picture failed');
      }
      if (errors.length) problems.push('JS errors ' + JSON.stringify(errors));
      t.check(!problems.length, `${name.padEnd(19)} ${size.padEnd(7)} shelf of ${plan.shelf.length}, covers asked for only once the shelf is near, ${COVERS === 'ok' ? 'pictures show' : 'drawn covers show'}`, problems.join('\n       '));
      if (size === 'desktop') await page.locator('#reading').screenshot({ path: `${OUT}/${name}-reading-${COVERS}.png` });
      await context.close();
    }
  }

  // Accessibility of the section in the four older themes (the home page and Systems View get whole-page scans elsewhere).
  for (const name of ['corporate-polished', 'minimal-elegant', 'creative-dynamic', 'tech-forward']) {
    const { context, page } = await newPage(browser, DESKTOP);
    await page.goto(`${BASE}/${name}/`, { waitUntil: 'load' });
    await bringShelfIntoView(page);
    const violations = await axeViolations(page, '#reading');
    t.check(!violations.length, `${name.padEnd(19)} Reading section: ${violations.length} accessibility violation(s)`, violations.join('\n       '));
    await context.close();
  }

  // Without JavaScript the covers are asked for straight away and the section still reads in full.
  for (const route of ['/', '/systems-view/', '/tech-forward/']) {
    const { context, page } = await newPage(browser, { ...DESKTOP, javaScriptEnabled: false });
    await page.goto(BASE + route, { waitUntil: 'load' });
    await page.waitForTimeout(900);
    const requests = coverRequests(page);
    const problems = shelfProblems(await shelfOnPage(page), plan);
    if (!asked(requests.length, plan.shelfCovers)) problems.push(`cover requests without JavaScript: ${requests.length}, expected ${plan.shelfCovers}`);
    const hidden = await page.evaluate(() => [...document.querySelectorAll('#reading *')].filter((e) => getComputedStyle(e).opacity === '0').length);
    if (hidden) problems.push(hidden + ' hidden element(s) in the section');
    t.check(!problems.length, `${route.padEnd(19)} without JavaScript: the shelf reads in full and its covers are asked for`, problems.join('\n       '));
    await context.close();
  }

  /* ---------- B. A long list: featured books, the dialog, topics ---------- */
  if (!planMany) {
    console.log('\nskip The full-collection dialog was not tested: it needs the long test list that run-all.js builds (BASE_MANY).');
    t.done();
    await browser.close();
    return;
  }
  console.log(`\nLong test list: ${planMany.books.length} books, ${planMany.shelf.length} featured, ${planMany.topics.length} topic groups, ${planMany.allCovers} with a cover number.\n`);
  const noCover = planMany.shelf.findIndex((b) => !b.cover);

  for (const route of ['/', '/systems-view/', '/corporate-polished/']) {
    const { context, page } = await newPage(browser, DESKTOP);
    const errors = []; page.on('pageerror', (e) => errors.push(e.message.slice(0, 120)));
    await page.goto(BASE_MANY + route, { waitUntil: 'load' });
    await bringShelfIntoView(page);
    const label = (route === '/' ? 'home' : route.replace(/\//g, '')).padEnd(19);

    // The shelf holds the featured books, in list order, whatever their place in the full list.
    const problems = shelfProblems(await shelfOnPage(page), planMany);
    if (noCover !== -1) {
      const look = await coverLook(page, noCover);
      if (sameColour(look.colour, COVER_COLOUR) || !look.titleShown) problems.push('a book with no cover number does not show its drawn cover');
    }
    t.check(!problems.length, `${label} shelf shows the ${planMany.shelf.length} featured books and a drawn cover where there is no number`, problems.join('\n       '));

    // The link opens the whole list as a dialog; its covers are only asked for then.
    const smallBefore = coverRequests(page).filter((u) => SMALL.test(u)).length;
    const linkText = (await page.locator('[data-reading-open]').innerText()).replace(/\s+/g, ' ').trim();
    await bring(page, '[data-reading-open]');
    await page.click('[data-reading-open]');
    await page.waitForTimeout(700);
    const open = await page.evaluate(() => {
      const d = document.getElementById('reading-all');
      const groups = [...d.querySelectorAll('.rd-all__group')].map((g) => {
        const h = g.querySelector('.rd-all__topic');
        return { topic: h ? h.firstChild.textContent.trim() : '', count: h ? Number(h.querySelector('span').textContent) : null, titles: [...g.querySelectorAll('.rd-row__title')].map((e) => e.textContent.trim()) };
      });
      return { open: d.open, modal: d.matches(':modal'), focusInside: d.contains(document.activeElement), focusOnClose: document.activeElement.hasAttribute('data-reading-close'), hash: location.hash, groups, labelled: !!document.getElementById(d.getAttribute('aria-labelledby')) };
    });
    const smallAfter = coverRequests(page).filter((u) => SMALL.test(u)).length;
    const want = planMany.topics.map((topic) => ({ topic, titles: planMany.books.filter((b) => (b.topic || 'More') === topic).map((b) => b.title) }));
    const dialogProblems = [];
    if (!linkText.includes(String(planMany.books.length))) dialogProblems.push('link does not give the number of books: ' + linkText);
    if (!open.open || !open.modal || !open.focusInside || !open.focusOnClose || !open.labelled) dialogProblems.push('not opened as a labelled modal dialog with focus on Close: ' + JSON.stringify({ ...open, groups: undefined }));
    if (open.hash) dialogProblems.push('opening changed the address to ' + open.hash);
    if (smallBefore !== 0) dialogProblems.push(`${smallBefore} of the dialog's covers were asked for before it opened`);
    if (!asked(smallAfter, planMany.allCovers)) dialogProblems.push(`dialog cover requests: ${smallAfter}, expected ${planMany.allCovers}`);
    if (JSON.stringify(open.groups.map((g) => ({ topic: g.topic, titles: g.titles }))) !== JSON.stringify(want)) dialogProblems.push('topic groups differ: ' + open.groups.map((g) => `${g.topic} (${g.titles.length})`).join(', '));
    if (open.groups.some((g) => g.count !== g.titles.length)) dialogProblems.push('a topic count is wrong');
    t.check(!dialogProblems.length, `${label} the link opens all ${planMany.books.length} books as a dialog, grouped by topic in first-seen order, covers asked for on opening`, dialogProblems.join('\n       '));
    await page.screenshot({ path: `${OUT}/${label.trim()}-collection-${COVERS}.png` });

    const violations = await axeViolations(page, '#reading-all');
    t.check(!violations.length, `${label} open dialog: ${violations.length} accessibility violation(s)`, violations.join('\n       '));

    // Other shortcuts stay quiet underneath; Esc, the Close button and a click outside all close it.
    await page.keyboard.press('/'); await page.keyboard.press('Shift+P'); await page.waitForTimeout(300);
    const under = await page.evaluate(() => ({ palette: !!(document.querySelector('dialog.cp') && document.querySelector('dialog.cp').open), launcher: !!(document.querySelector('.pl-modal') && document.querySelector('.pl-modal').classList.contains('is-open')), still: document.getElementById('reading-all').open }));
    await page.evaluate(() => { document.querySelector('.rd-all__body').scrollTop = 600; });
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    const afterEsc = await page.evaluate(() => ({ open: document.getElementById('reading-all').open, focusOnLink: document.activeElement.hasAttribute('data-reading-open') }));
    await page.keyboard.press('Space'); await page.waitForTimeout(400);
    const reopened = await page.evaluate(() => ({ open: document.getElementById('reading-all').open, top: document.querySelector('.rd-all__body').scrollTop }));
    await page.click('[data-reading-close]'); await page.waitForTimeout(300);
    const afterClose = await page.evaluate(() => document.getElementById('reading-all').open);
    await page.keyboard.press('Enter'); await page.waitForTimeout(400);
    await page.mouse.click(6, 6); await page.waitForTimeout(300);
    const afterOutside = await page.evaluate(() => document.getElementById('reading-all').open);
    const closing = { under, afterEsc, reopened, afterClose, afterOutside };
    t.check(!under.palette && !under.launcher && under.still && !afterEsc.open && afterEsc.focusOnLink && reopened.open && reopened.top === 0 && !afterClose && !afterOutside && !errors.length,
      `${label} "/" and Shift+P stay quiet under it; Esc, Close and a click outside close it; focus returns to the link`, { ...closing, errors });
    await context.close();
  }

  // Phone: the dialog fits the screen.
  {
    const { context, page } = await newPage(browser, PHONE);
    await page.goto(BASE_MANY + '/', { waitUntil: 'load' });
    await bringShelfIntoView(page);
    await bring(page, '[data-reading-open]');
    await page.tap('[data-reading-open]'); await page.waitForTimeout(600);
    const fit = await page.evaluate(() => { const d = document.getElementById('reading-all'); const r = d.getBoundingClientRect(); return { open: d.open, left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom), w: window.innerWidth, h: window.innerHeight, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
    await page.screenshot({ path: `${OUT}/home-collection-phone-${COVERS}.png` });
    t.check(fit.open && fit.left >= 0 && fit.right <= fit.w && fit.bottom <= fit.h && fit.overflow === 0, 'phone: the dialog opens and fits the screen', fit);
    await context.close();
  }

  // Without JavaScript the same link opens the list in place.
  for (const route of ['/', '/tech-forward/']) {
    const { context, page } = await newPage(browser, { ...DESKTOP, javaScriptEnabled: false });
    await page.goto(BASE_MANY + route, { waitUntil: 'load' });
    const closed = await page.evaluate(() => document.getElementById('reading-all').getClientRects().length);
    // The link is followed with the keyboard here. A press with the pointer is aimed at a spot on the screen, and
    // without scripts nothing stops a late typeface from moving the link away from that spot in the meantime.
    await bring(page, '[data-reading-open]');
    await page.focus('[data-reading-open]'); await page.keyboard.press('Enter'); await page.waitForTimeout(700);
    const inPlace = await page.evaluate(() => { const d = document.getElementById('reading-all'); return { shown: d.getClientRects().length > 0, open: d.open, position: getComputedStyle(d).position, rows: d.querySelectorAll('.rd-row').length, hash: location.hash, close: d.querySelector('[data-reading-close]').getAttribute('href') }; });
    await page.focus('[data-reading-close]'); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
    const after = await page.evaluate(() => ({ shown: document.getElementById('reading-all').getClientRects().length > 0, hash: location.hash }));
    t.check(closed === 0 && inPlace.shown && !inPlace.open && inPlace.position === 'static' && inPlace.rows === planMany.books.length && inPlace.hash === '#reading-all' && inPlace.close === '#reading' && !after.shown && after.hash === '#reading',
      `${(route === '/' ? 'home' : route.replace(/\//g, '')).padEnd(19)} without JavaScript: the link opens all ${planMany.books.length} books in place, and Close folds them away`, { closed, inPlace, after });
    await context.close();
  }

  t.done();
  await browser.close();
})();
