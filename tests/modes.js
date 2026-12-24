// The home page with JavaScript off, with reduced motion and at nine screen widths, then every theme in a Windows
// contrast theme.
// Usage: node modes.js
const { BASE, OUT, ENGINE, launch, newPage, reporter } = require('./helpers');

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

  // 4) A Windows contrast theme, dark and light, in every theme. It replaces the page's colours with the visitor's
  //    own. So decoration that depends on the site's colours must be gone, the controls that change colours must
  //    be left out, drawn parts must take the theme's colours, and whatever is marked as chosen by a tint must
  //    be marked with the system's selection colour instead.
  //    Safari has no contrast themes: its engine can be told to say one is on, but it never recolours the page.
  const contrastPages = [
    ['home', '/'], ['systems-view', '/systems-view/'], ['corporate-polished', '/corporate-polished/'],
    ['creative-dynamic', '/creative-dynamic/'], ['minimal-elegant', '/minimal-elegant/'], ['tech-forward', '/tech-forward/'],
  ];
  for (const scheme of ['dark', 'light']) {
    for (const [name, path] of contrastPages) {
      if (ENGINE === 'webkit') { t.check(true, `${name}, ${scheme} contrast theme: Safari has no contrast themes, so not checked`); continue; }
      ({ context, page } = await newPage(browser, { viewport: { width: 1280, height: 800 }, forcedColors: 'active', colorScheme: scheme, reducedMotion: 'reduce' }));
      await page.goto(BASE + path, { waitUntil: 'load' }); await page.waitForTimeout(600);
      const facts = await page.evaluate(() => {
        const system = (keyword) => { const p = document.body.appendChild(document.createElement('span')); p.style.cssText = 'forced-color-adjust:none;color:' + keyword; const v = getComputedStyle(p).color; p.remove(); return v; };
        const style = (selector, pseudo) => { const e = document.querySelector(selector); return e ? getComputedStyle(e, pseudo) : {}; };
        const shown = (e) => (e ? getComputedStyle(e).display !== 'none' : null);   // null: this page has no such part
        const swatches = document.querySelector('.idx .swatches');
        return {
          on: matchMedia('(forced-colors: active)').matches,
          text: getComputedStyle(document.body).color,
          themeText: system('CanvasText'),
          themeChosen: system('Highlight'),
          colourControls: {
            'palette button': shown(document.getElementById('paletteBtn')),
            'palette in the index': shown(swatches && swatches.closest('.idx__block')),
            'light and dark switch': shown(document.getElementById('modeBtn')),
            'colour picker button': shown(document.getElementById('themeToggle')),
            'colour picker': shown(document.getElementById('themePalette') || document.getElementById('palette')),
          },
          coverEdge: style('#reading .bk').outlineStyle,
          numeral: style('.band[data-num]', '::before').content,
          indexLines: style('.idx-btn__bars i').backgroundColor,
          chosenTab: style('.sit__tab[aria-selected="true"]').backgroundColor,
          roleToggle: style('.role__tog', '::before').borderTopStyle,
          mapLine: style('.map__spokes path').stroke,
        };
      });
      await page.screenshot({ path: `${OUT}/${name}-contrast-${scheme}.png` });
      await page.keyboard.press('/'); await page.waitForTimeout(350);
      const jump = await page.evaluate(() => {
        const dialog = document.querySelector('dialog.cp'), row = document.querySelector('.cp__opt[aria-selected="true"]');
        return { open: !!(dialog && dialog.open), colourCommands: document.querySelectorAll('.cp__group[aria-label="Colours"] .cp__opt').length, chosenRow: row ? getComputedStyle(row).backgroundColor : 'no row is marked' };
      });
      await context.close();

      const notMet = [];
      const must = (ok, what) => { if (!ok) notMet.push(what); };
      const controls = Object.entries(facts.colourControls).filter(([, state]) => state !== null);
      must(facts.on && facts.text === facts.themeText, 'the browser applies the contrast theme');
      must(controls.length > 0, 'the page has a colour control to leave out');
      must(controls.every(([, state]) => state === false), 'still shown: ' + controls.filter(([, state]) => state).map(([part]) => part).join(', '));
      must(facts.coverEdge === 'solid', 'a drawn book cover has an edge');
      must(jump.open && jump.colourCommands === 0, 'Quick jump opens and offers no colour commands');
      must(jump.chosenRow === facts.themeChosen, 'the active Quick jump row has the selection colour');
      if (name === 'home') {
        must(facts.numeral === 'none', 'no outline numerals');
        must(facts.indexLines === facts.themeText, 'the lines on the index button have the text colour');
        must(facts.chosenTab === facts.themeChosen, 'the chosen tab has the selection colour');
        must(facts.roleToggle === 'solid', 'the plus and minus on each role are drawn');
      }
      if (name === 'systems-view') must(facts.mapLine === facts.themeText, 'the lines of the map have the text colour');
      const extra = name === 'home' ? ' and the chosen tab' : name === 'systems-view' ? ' and the map' : '';
      t.check(notMet.length === 0, `${name}, ${scheme} contrast theme: no colour controls, nothing drawn is lost, Quick jump${extra} ${extra ? 'use' : 'uses'} the system's colours`, { notMet, facts, jump });
    }
  }

  t.done();
  await browser.close();
})();
