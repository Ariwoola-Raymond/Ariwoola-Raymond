// The quick-jump palette ("/" or Ctrl+K) on every theme: opens, filters, jumps and takes the keyboard along,
// changes colours, switches theme, and its single-key shortcut can be turned off.
// Usage: node palette_test.js
const { BASE, OUT, PAGES, launch, newPage, arrived, bring, reporter, axeViolations } = require('./helpers');

// The home page and /executive-brief/ are the same template, so one of them is enough here.
const pages = PAGES.filter(([name]) => name !== 'executive-brief');

(async () => {
  const browser = await launch();
  const t = reporter('palette_test');
  for (const [name, path] of pages) {
    const { context, page } = await newPage(browser, { viewport: { width: 1440, height: 900 } });
    const errors = []; page.on('pageerror', (e) => errors.push(e.message.slice(0, 120)));
    await page.goto(BASE + path, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
    const R = {}; const isOpen = () => page.evaluate(() => { const d = document.querySelector('dialog.cp'); return !!(d && d.open); });

    // The script shows the footer button once it has started, which on a busy computer can be a moment after the page has loaded.
    await page.waitForFunction(() => { const w = document.querySelector('.ts-jump'); return !!w && !w.hidden; }, null, { timeout: 8000 }).catch(() => {});
    R.trigger = await page.evaluate(() => { const w = document.querySelector('.ts-jump'); return !!w && !w.hidden && w.getClientRects().length > 0; });
    await page.keyboard.press('/'); await page.waitForTimeout(250);
    R.slashOpens = await isOpen();
    R.inputFocused = await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('cp__input'));
    R.groups = await page.evaluate(() => [...document.querySelectorAll('.cp__group')].map((g) => g.getAttribute('aria-label') + ':' + g.querySelectorAll('[role=option]').length));
    R.goto = await page.evaluate(() => [...document.querySelectorAll('.cp__group[aria-label="Go to"] .cp__label')].map((e) => e.textContent));
    R.colours = await page.evaluate(() => [...document.querySelectorAll('.cp__group[aria-label="Colours"] .cp__opt')].map((e) => e.textContent.replace(/Current$/, ' (current)')));
    await page.screenshot({ path: `${OUT}/${name}-palette.png` });
    R.axe = await axeViolations(page, 'dialog.cp');

    await page.keyboard.type('contact'); await page.waitForTimeout(150);
    R.filterTop = await page.evaluate(() => (document.querySelector('.cp__opt[aria-selected="true"] .cp__label') || {}).textContent);
    await page.keyboard.press('Enter'); await arrived(page, '#contact', { max: 400 });
    R.jump = await page.evaluate(() => ({ open: document.querySelector('dialog.cp').open, hash: location.hash, top: Math.round(document.getElementById('contact').getBoundingClientRect().top), focus: document.activeElement.id }));

    // The same jump with the list opened from its button in the footer, by keyboard. The keyboard has to go
    // with the page, and not be handed back to the button the list was opened from.
    await bring(page, '[data-open-palette]');
    await page.focus('[data-open-palette]'); await page.keyboard.press('Enter'); await page.waitForTimeout(250);
    await page.keyboard.type('contact'); await page.waitForTimeout(150);
    await page.keyboard.press('Enter'); await arrived(page, '#contact', { max: 400 }); await page.waitForTimeout(250);
    R.keyJump = await page.evaluate(() => ({ open: document.querySelector('dialog.cp').open, hash: location.hash, focus: document.activeElement.id }));
    // "Top of page", opened the same way: the next press of Tab must start from the top, not from the footer.
    await bring(page, '[data-open-palette]');
    await page.focus('[data-open-palette]'); await page.keyboard.press('Enter'); await page.waitForTimeout(250);
    await page.keyboard.type('top of page'); await page.waitForTimeout(150);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.scrollY === 0, null, { timeout: 12000 }).catch(() => {});
    await page.waitForTimeout(250);
    R.top = await page.evaluate(() => { const first = document.querySelector('body > header, body > nav'); return { y: Math.round(window.scrollY), atTop: !!first && first.contains(document.activeElement) }; });
    await page.keyboard.press('Tab'); await page.waitForTimeout(250);
    R.topNext = await page.evaluate(() => { const a = document.activeElement; const r = a.getBoundingClientRect(); return { y: Math.round(window.scrollY), inWindow: r.bottom > 0 && r.top < window.innerHeight, what: a.tagName.toLowerCase() + '.' + (String(a.className).split(' ')[0] || a.id) }; });

    await page.keyboard.press('Control+k'); await page.waitForTimeout(200); R.ctrlK = await isOpen();
    await page.keyboard.press('Escape'); await page.waitForTimeout(200); R.escCloses = !(await isOpen());
    await page.keyboard.press('ArrowDown');   // must not throw or reopen
    await bring(page, '[data-open-palette]'); await page.waitForTimeout(150);
    await page.click('[data-open-palette]'); await page.waitForTimeout(200); R.buttonOpens = await isOpen();
    // Colour command: pick the first colour that is not the current one.
    const before = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    await page.keyboard.type('colour'); await page.waitForTimeout(150);
    const pick = await page.evaluate(() => { const o = [...document.querySelectorAll('.cp__opt')].find((e) => !/Current$/.test(e.textContent) && !/shortcut/.test(e.textContent)); if (!o) return null; const label = o.querySelector('.cp__label').textContent; o.click(); return label; });
    await page.waitForTimeout(400);
    R.colour = { picked: pick, before, after: await page.evaluate(() => document.documentElement.getAttribute('data-theme')) };
    // The off switch for the single-key "/" shortcut.
    await page.keyboard.press('Control+k'); await page.waitForTimeout(200);
    await page.keyboard.type('shortcut'); await page.waitForTimeout(150); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
    R.offStatus = await page.evaluate(() => document.querySelector('.cp__status').textContent);
    R.stillOpenAfterToggle = await isOpen();
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    await page.keyboard.press('/'); await page.waitForTimeout(200); R.slashIgnoredWhenOff = !(await isOpen());
    R.hintHidden = await page.evaluate(() => document.querySelector('[data-slash-hint]').hidden);
    await page.keyboard.press('Control+k'); await page.waitForTimeout(200); R.ctrlKStillWorks = await isOpen();
    await page.keyboard.type('shortcut'); await page.keyboard.press('Enter'); await page.waitForTimeout(150); await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    await page.keyboard.press('/'); await page.waitForTimeout(200); R.slashBackOn = await isOpen();
    // Theme command (this one leaves the page).
    const target = name === 'systems-view' ? 'Minimal Elegant' : 'Systems View';
    await page.keyboard.type(target); await page.waitForTimeout(150);
    await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.keyboard.press('Enter')]);
    R.themeUrl = new URL(page.url()).pathname;

    const expectUrl = name === 'systems-view' ? '/minimal-elegant/' : '/systems-view/';
    const problems = [];
    if (!R.trigger) problems.push('footer button not visible');
    if (!R.slashOpens || !R.inputFocused) problems.push('"/" did not open with focus in the box');
    if (R.goto.length < 8) problems.push('too few sections: ' + R.goto.length);
    if (R.axe.length) problems.push('axe: ' + R.axe.join(' | '));
    if (!/contact/i.test(R.filterTop || '')) problems.push('filter top result: ' + R.filterTop);
    // The contact section is the last on some pages, so the page may not be able to scroll it right up to the header.
    if (R.jump.open || R.jump.hash !== '#contact' || R.jump.top > 400 || R.jump.top < -5 || R.jump.focus !== 'contact') problems.push('jump ' + JSON.stringify(R.jump));
    if (R.keyJump.open || R.keyJump.hash !== '#contact' || R.keyJump.focus !== 'contact') problems.push('opened from the footer button, a jump left the keyboard behind ' + JSON.stringify(R.keyJump));
    if (R.top.y !== 0 || !R.top.atTop || R.topNext.y !== 0 || !R.topNext.inWindow) problems.push('"Top of page" left the keyboard behind ' + JSON.stringify([R.top, R.topNext]));
    if (!R.ctrlK || !R.escCloses || !R.buttonOpens) problems.push('ctrlK/esc/button ' + [R.ctrlK, R.escCloses, R.buttonOpens]);
    if (!R.colour.picked || R.colour.before === R.colour.after) problems.push('colour ' + JSON.stringify(R.colour));
    if (!/off/.test(R.offStatus) || !R.stillOpenAfterToggle || !R.slashIgnoredWhenOff || !R.hintHidden || !R.ctrlKStillWorks || !R.slashBackOn) problems.push('off switch ' + JSON.stringify([R.offStatus, R.stillOpenAfterToggle, R.slashIgnoredWhenOff, R.hintHidden, R.ctrlKStillWorks, R.slashBackOn]));
    if (R.themeUrl !== expectUrl) problems.push('theme switch went to ' + R.themeUrl);
    if (errors.length) problems.push('JS errors ' + JSON.stringify(errors));
    t.check(!problems.length, `${name.padEnd(19)} ${R.groups.join('  ')}`, problems.join('\n       '));
    console.log(`       go to: ${R.goto.join(' · ')}`);
    console.log(`       colours: ${R.colours.join(' · ')}   picked "${R.colour.picked}" (${R.colour.before} -> ${R.colour.after})`);
    await context.close();
  }

  // Executive Brief: "/" must stay quiet while its own section index is open.
  let { context, page } = await newPage(browser, { viewport: { width: 1440, height: 900 } });
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.click('#indexBtn'); await page.waitForTimeout(400);
  await page.keyboard.press('/'); await page.waitForTimeout(250);
  const clash = await page.evaluate(() => ({ palette: !!(document.querySelector('dialog.cp') && document.querySelector('dialog.cp').open), index: document.getElementById('indexDialog').open }));
  t.check(!clash.palette && clash.index, '"/" is ignored while the section index is open', clash);
  await context.close();

  // Phone: opens from the footer button and fits the screen.
  ({ context, page } = await newPage(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }));
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await bring(page, '[data-open-palette]'); await page.waitForTimeout(350);
  await page.tap('[data-open-palette]'); await page.waitForTimeout(400);
  const mob = await page.evaluate(() => { const d = document.querySelector('dialog.cp'); const r = d.getBoundingClientRect(); return { open: d.open, w: Math.round(r.width), left: Math.round(r.left), overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
  await page.screenshot({ path: `${OUT}/home-palette-mobile.png` });
  t.check(mob.open && mob.left >= 0 && mob.overflow === 0, 'phone: opens from the footer button and fits the screen', mob);
  await context.close();

  t.done('palette passes on all six themes');
  await browser.close();
})();
