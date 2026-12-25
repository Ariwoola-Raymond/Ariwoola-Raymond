// The home page (Executive Brief) in use: the section index, the situation tabs, the colour palettes and the shared buttons.
// Usage: node interact.js
const { BASE, OUT, launch, newPage, settled, reporter } = require('./helpers');

// The numbered bands on the home page, in order. Change this list when a band is added, removed or moved.
const SECTIONS = ['results', 'solve', 'ai', 'approach', 'experience', 'builds', 'about', 'people-experience', 'reading', 'education', 'contact'];

(async () => {
  const browser = await launch();
  const t = reporter('interact');
  const { page } = await newPage(browser, { viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  // A blocked beacon and a book cover that fails to load (reading_test.js covers that) are not page errors.
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text()) && !/covers\.openlibrary\.org/.test(m.location().url || '')) errors.push(m.text()); });
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  const total = String(SECTIONS.length).padStart(2, '0');
  const nearTop = (y) => y >= -5 && y <= 120;   // a section the page jumped to sits just under the fixed header

  // --- The numbered bands and the lists built from them ---
  const order = await page.evaluate(() => [...document.querySelectorAll('main [data-nav]')].map((s) => s.id));
  t.check(order.join() === SECTIONS.join(), `bands in order: ${order.join(', ')}`, 'expected ' + SECTIONS.join(', '));
  const lists = await page.evaluate(() => [...document.querySelectorAll('[data-index-list]')].map((l) => l.getAttribute('data-index-list') + ':' + l.children.length));
  t.check(lists.every((l) => l.endsWith(':' + SECTIONS.length)) && lists.length === 3, `hero strip, footer and index each list ${SECTIONS.length} bands`, lists);

  // --- Index dialog ---
  await page.click('#indexBtn');
  await page.waitForTimeout(900);
  const opened = await page.evaluate(() => ({
    open: document.getElementById('indexDialog').open,
    items: document.querySelectorAll('#indexDialog .idx__list li').length,
    expanded: document.getElementById('indexBtn').getAttribute('aria-expanded'),
    focusInside: document.getElementById('indexDialog').contains(document.activeElement),
  }));
  t.check(opened.open && opened.items === SECTIONS.length && opened.expanded === 'true' && opened.focusInside, 'index opens as a dialog, lists every band and takes focus', opened);
  await page.screenshot({ path: `${OUT}/home-index.png` });

  await page.keyboard.press('3');
  await settled(page);
  const key3 = await page.evaluate(() => ({ open: document.getElementById('indexDialog').open, hash: location.hash, top: Math.round(document.getElementById('ai').getBoundingClientRect().top), active: document.activeElement.id, readout: document.getElementById('indexNum').textContent + ' ' + document.getElementById('indexLabel').textContent }));
  t.check(!key3.open && key3.hash === '#ai' && nearTop(key3.top) && key3.active === 'ai' && key3.readout === `03/${total} AI & digital`, 'key 3 closes the index and jumps to band 03', key3);

  await page.click('#indexBtn'); await page.waitForTimeout(300);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const esc = await page.evaluate(() => ({ open: document.getElementById('indexDialog').open, focus: document.activeElement.id, expanded: document.getElementById('indexBtn').getAttribute('aria-expanded') }));
  t.check(!esc.open && esc.focus === 'indexBtn' && esc.expanded === 'false', 'Esc closes the index and hands focus back to its button', esc);

  // With ten or more bands a number can have two digits: "1" waits a moment in case another digit follows.
  const last = SECTIONS.length;
  const typedTo = async (keys, pause) => {
    await page.click('#indexBtn'); await page.waitForTimeout(300);
    for (const key of keys) { await page.keyboard.press(key); await page.waitForTimeout(120); }
    const marked = await page.evaluate(() => [...document.querySelectorAll('#indexDialog .idx__list li')].findIndex((li) => li.classList.contains('is-typed')) + 1);
    await page.waitForTimeout(pause);   // how long the page itself waits before it jumps
    await settled(page);
    return { marked, ...(await page.evaluate(() => ({ open: document.getElementById('indexDialog').open, hash: location.hash, readout: document.getElementById('indexNum').textContent }))) };
  };
  const two = await typedTo(String(last).split(''), 0);
  const ten = await typedTo(['1', '0'], 0);
  const one = await typedTo(['1'], 800);
  t.check(!two.open && two.hash === '#' + SECTIONS[last - 1] && two.readout === `${last}/${total}` && !ten.open && ten.hash === '#' + SECTIONS[9] && one.marked === 1 && !one.open && one.hash === '#' + SECTIONS[0],
    `typing ${last} jumps to band ${last}, 10 to band 10, and a lone 1 to band 01 after a short wait`, { two, ten, one });

  await page.click('#indexBtn'); await page.waitForTimeout(300);
  await page.keyboard.press('Shift+P'); await page.waitForTimeout(300);
  const under = await page.evaluate(() => document.querySelector('.pl-modal').classList.contains('is-open'));
  t.check(!under, 'Shift+P does not open the projects launcher underneath the index');
  await page.click('#indexDialog a[href="#contact"]'); await settled(page);
  const link = await page.evaluate(() => ({ open: document.getElementById('indexDialog').open, hash: location.hash, top: Math.round(document.getElementById('contact').getBoundingClientRect().top) }));
  t.check(!link.open && link.hash === '#contact' && nearTop(link.top), 'a link in the index closes it and jumps', link);

  // --- Situation tabs ---
  await page.evaluate(() => document.getElementById('solve').scrollIntoView());
  await page.waitForTimeout(600);
  const h0 = await page.evaluate(() => document.querySelector('.sit').offsetHeight);
  await page.focus('#sit-tab-1');
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(150);
  const down = await page.evaluate(() => ({ focus: document.activeElement.id, selected: [...document.querySelectorAll('.sit__tab')].filter((x) => x.getAttribute('aria-selected') === 'true').map((x) => x.id).join(), visible: [...document.querySelectorAll('.sit__panel')].filter((p) => !p.hidden).map((p) => p.id).join(), tabindex: [...document.querySelectorAll('.sit__tab')].map((x) => x.tabIndex).join(' ') }));
  t.check(down.focus === 'sit-tab-2' && down.selected === 'sit-tab-2' && down.visible === 'sit-panel-2' && down.tabindex === '-1 0 -1 -1 -1 -1', 'arrow key moves to the next tab and shows only its panel', down);
  await page.keyboard.press('End'); await page.waitForTimeout(150);
  const end = await page.evaluate(() => document.activeElement.id);
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(150);
  const wrap = await page.evaluate(() => document.activeElement.id);
  t.check(end === 'sit-tab-6' && wrap === 'sit-tab-1', 'End goes to the last tab and the arrow wraps to the first', [end, wrap]);
  await page.click('#sit-tab-4'); await page.waitForTimeout(700);
  const h1 = await page.evaluate(() => document.querySelector('.sit').offsetHeight);
  const orientation = await page.getAttribute('.sit__list', 'aria-orientation');
  t.check(h0 === h1 && orientation === 'vertical', 'switching tabs does not change the height of the block', [h0, h1, orientation]);
  await page.screenshot({ path: `${OUT}/home-tab4.png` });

  // --- Colour palettes ---
  const expected = [['midnight', '#7ab8ff', '#0a1020'], ['graphite', '#d7f25a', '#111213'], ['mono', '#ffffff', '#0a0a0a'], ['petrol', '#ff7a59', '#071d22']];
  const seen = [];
  for (let i = 0; i < 4; i++) {
    await page.click('#paletteBtn'); await page.waitForTimeout(250);
    seen.push(await page.evaluate(() => { const cs = getComputedStyle(document.documentElement); return [document.documentElement.dataset.theme, localStorage.getItem('ra-theme-brief'), cs.getPropertyValue('--accent').trim(), cs.getPropertyValue('--pl-accent').trim(), document.querySelector('meta[name=theme-color]').content]; }));
  }
  t.check(seen.every((s, i) => s[0] === expected[i][0] && s[1] === expected[i][0] && s[2] === expected[i][1] && s[3] === expected[i][1] && s[4] === expected[i][2]), 'palette button cycles midnight, graphite, black and white, petrol and saves each', seen);

  await page.evaluate(() => { document.querySelector('[data-set-theme="mono"]').click(); });
  await page.waitForTimeout(200);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(900);
  const mono = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, filter: getComputedStyle(document.querySelector('.hero__photo img')).filter, pressed: document.querySelector('[data-set-theme="mono"]').getAttribute('aria-pressed') }));
  t.check(mono.theme === 'mono' && /grayscale\(1\)/.test(mono.filter) && mono.pressed === 'true', 'black and white survives a reload, with the portrait in greyscale', mono);
  await page.screenshot({ path: `${OUT}/home-mono-hero.png` });
  await page.evaluate(() => { document.querySelector('[data-set-theme="petrol"]').click(); });

  // --- Contact and the shared buttons ---
  const contact = await page.evaluate(() => ({ cta: (document.querySelector('#contact a.btn') || {}).href || '', mail: document.querySelectorAll('a[href^="mailto:"]').length }));
  t.check(/linkedin\.com\/in\//.test(contact.cta) && contact.mail === 0, 'contact button goes to LinkedIn and the page has no mailto links', contact);
  await page.evaluate(() => document.querySelector('[data-open-projects]').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(500);
  const btnHidden = await page.evaluate(() => document.querySelector('[data-open-projects]').hidden);
  await page.click('[data-open-projects]'); await page.waitForTimeout(500);
  const launcher = await page.evaluate(() => document.querySelector('.pl-modal').classList.contains('is-open'));
  t.check(!btnHidden && launcher, '"Browse more side projects" opens the projects launcher', [btnHidden, launcher]);
  await page.screenshot({ path: `${OUT}/home-launcher.png` });
  await page.keyboard.press('Escape');

  // --- Career ledger ---
  await page.click('details.role:nth-of-type(3) summary'); await page.waitForTimeout(300);
  const details = await page.evaluate(() => [...document.querySelectorAll('details.role')].map((d) => (d.open ? 1 : 0)).join(''));
  t.check(details === '101000', 'career ledger opens a role when its row is clicked', details);

  t.check(!errors.length, 'no page errors', errors);
  t.done();
  await browser.close();
})();
