// The home page with JavaScript off, with reduced motion and at eleven screen widths. Then every theme in a Windows
// contrast theme, and every theme when scripts are off, stop early or may keep nothing, and with less motion.
// Last, the year in every footer, with the page's calendar moved to next January.
// Usage: node modes.js
const { BASE, OUT, ENGINE, launch, launchWithOwnContrastTheme, newPage, typefacesIn, wordsUnderButtons, reporter } = require('./helpers');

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

  // 3) Widths: the page never scrolls sideways, the situation tabs change from a column to a row at 860px, and no
  //    words sit under the side-projects button on the first screen. Between about 900 and 1160 pixels the strip of
  //    sections at the foot of the first screen is too long to fit, which is where it used to run under the button.
  for (const w of [320, 360, 414, 600, 768, 820, 960, 1024, 1100, 1280, 1920]) {
    ({ context, page } = await newPage(browser, { viewport: { width: w, height: 900 } }));
    await page.goto(URL, { waitUntil: 'load' }); await page.waitForTimeout(500);
    await typefacesIn(page);
    const r = await page.evaluate(() => {
      const de = document.documentElement;
      return { overflow: de.scrollWidth - de.clientWidth, orient: document.querySelector('.sit__list').getAttribute('aria-orientation') };
    });
    r.covered = await page.evaluate(wordsUnderButtons);
    t.check(r.overflow === 0 && r.orient === (w <= 860 ? 'horizontal' : 'vertical') && r.covered.length === 0, `${String(w).padStart(4)}px wide: no sideways scroll, tabs ${r.orient}, no words under a floating button`, r);
    if (w === 820 || w === 1920) await page.screenshot({ path: `${OUT}/home-w${w}.png` });
    await context.close();
  }

  // 4) A Windows contrast theme, dark and light, in every theme. It replaces the page's colours with the visitor's
  //    own. So decoration that depends on the site's colours must be gone, the controls that change colours must
  //    be left out, drawn parts must take the theme's colours, and whatever is marked as chosen by a tint must
  //    be marked with the system's selection colour instead. A button or a text box must keep the system's own
  //    background, because its words are in a colour chosen to be read on that and not on the page.
  //    Safari has no contrast themes: its engine can be told to say one is on, but it never recolours the page.
  // Runs in the page: the buttons and text boxes on screen whose background is see-through.
  const seeThrough = () => [...document.querySelectorAll('button, input, textarea, select')].filter((el) => {
    if (!el.getClientRects().length || getComputedStyle(el).visibility === 'hidden') return false;
    const parts = (getComputedStyle(el).backgroundColor.match(/[\d.]+/g) || []).map(Number);
    return parts.length > 3 && parts[3] <= 0.05;
  }).map((el) => el.tagName.toLowerCase() + '.' + (String(el.className).split(' ')[0] || el.id));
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
          buttonText: system('ButtonText'),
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
      const bare = await page.evaluate(seeThrough);
      await page.screenshot({ path: `${OUT}/${name}-contrast-${scheme}.png` });
      await page.keyboard.press('/'); await page.waitForTimeout(350);
      const bareInJump = await page.evaluate(seeThrough);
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
      must(bare.length === 0 && bareInJump.length === 0, 'see-through buttons or text boxes: ' + [...new Set([...bare, ...bareInJump])].join(', '));
      must(jump.open && jump.colourCommands === 0, 'Quick jump opens and offers no colour commands');
      must(jump.chosenRow === facts.themeChosen, 'the active Quick jump row has the selection colour');
      if (name === 'home') {
        must(facts.numeral === 'none', 'no outline numerals');
        must(facts.indexLines === facts.buttonText, "the lines on the index button have the button's text colour");
        must(facts.chosenTab === facts.themeChosen, 'the chosen tab has the selection colour');
        must(facts.roleToggle === 'solid', 'the plus and minus on each role are drawn');
      }
      if (name === 'systems-view') must(facts.mapLine === facts.themeText, 'the lines of the map have the text colour');
      const extra = name === 'home' ? ' and the chosen tab' : name === 'systems-view' ? ' and the map' : '';
      t.check(notMet.length === 0, `${name}, ${scheme} contrast theme: no colour controls, nothing drawn is lost, Quick jump${extra} ${extra ? 'use' : 'uses'} the system's colours`, { notMet, facts, jump });
    }

    // The same on a narrow window, which is also what a visitor gets after zooming far in. The four older themes
    // then fold their links behind a menu button, whose three bars are drawn with a background colour.
    for (const [name, path] of contrastPages.slice(2)) {
      if (ENGINE === 'webkit') continue;
      ({ context, page } = await newPage(browser, { viewport: { width: 390, height: 800 }, forcedColors: 'active', colorScheme: scheme, reducedMotion: 'reduce' }));
      await page.goto(BASE + path, { waitUntil: 'load' }); await page.waitForTimeout(600);
      const menu = await page.evaluate(() => {
        const p = document.body.appendChild(document.createElement('span')); p.style.cssText = 'forced-color-adjust:none;color:ButtonText'; const buttonText = getComputedStyle(p).color; p.remove();
        const button = document.getElementById('menuBtn'), bar = button && button.querySelector('span');
        return { shown: !!button && button.getClientRects().length > 0, bar: bar ? getComputedStyle(bar).backgroundColor : 'no bars', buttonText };
      });
      const bare = await page.evaluate(seeThrough);
      await context.close();
      t.check(menu.shown && menu.bar === menu.buttonText && bare.length === 0, `${name}, ${scheme} contrast theme, narrow window: the menu button is drawn and no button is see-through`, { menu, bare });
    }
  }

  // 5) A contrast theme of our own, which only Firefox can be given: yellow buttons with black words, on a black
  //    page with white words. Every button must have the button's background, every word in it must be readable
  //    on what is really behind it, and nothing may be dimmed. See OWN_CONTRAST_THEME in helpers.js for why the
  //    built-in themes of step 4 cannot show this.
  if (ENGINE !== 'firefox') {
    t.check(true, 'a contrast theme with button colours of its own: only Firefox can be given one, so not checked in this browser');
  } else {
    // Runs in the page: what is wrong with the buttons and text boxes on screen, as short lines.
    const unreadable = () => {
      const system = (keyword) => { const p = document.body.appendChild(document.createElement('span')); p.style.cssText = 'forced-color-adjust:none;color:' + keyword; const v = getComputedStyle(p).color; p.remove(); return v; };
      const colours = { face: system('ButtonFace'), chosen: system('Highlight'), field: system('Field'), page: system('Canvas') };
      const light = (c) => { const m = (c.match(/[\d.]+/g) || []).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
      const ratio = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
      const label = (el) => el.tagName.toLowerCase() + '.' + (String(el.className.baseVal !== undefined ? el.className.baseVal : el.className).trim().split(/\s+/)[0] || el.id || '-');
      const found = new Set();
      if (colours.face === colours.page) found.add('this browser gave buttons the colour of the page, so the theme of our own is not in force');
      for (const el of document.querySelectorAll('button, input, textarea, select')) {
        if (!el.getClientRects().length) continue;
        const style = getComputedStyle(el);
        if (style.visibility === 'hidden' || parseFloat(style.opacity) < 0.05) continue;
        const wanted = el.tagName === 'BUTTON' ? [colours.face, colours.chosen] : [colours.field];
        if (!wanted.includes(style.backgroundColor)) found.add(`${label(el)} has the background ${style.backgroundColor}`);
        if (parseFloat(style.opacity) < 0.99) found.add(`${label(el)} is dimmed to ${style.opacity}`);
        for (const part of [el, ...el.querySelectorAll('*')]) {
          const drawn = part instanceof SVGElement;
          if (!part.getClientRects().length || !(drawn || [...part.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))) continue;
          const partStyle = getComputedStyle(part);
          const colour = drawn ? (partStyle.stroke !== 'none' ? partStyle.stroke : partStyle.fill) : partStyle.color;
          if (!colour || colour === 'none') continue;
          let behind = null;
          for (let e = drawn ? part.parentElement : part; e && !behind; e = e.parentElement) { const b = getComputedStyle(e).backgroundColor; const a = (b.match(/[\d.]+/g) || []).map(Number); if (a.length < 4 || a[3] > 0.5) behind = b; }
          const r = ratio(colour, behind || colours.page);
          if (r < 4.5) found.add(`${label(el)}: ${label(part)} is ${colour} on ${behind || colours.page}, ${r.toFixed(1)} to 1`);
        }
      }
      return [...found];
    };
    const strict = await launchWithOwnContrastTheme();
    for (const width of [1280, 390]) {
      for (const [name, path] of contrastPages) {
        ({ context, page } = await newPage(strict, { viewport: { width, height: 800 }, reducedMotion: 'reduce' }));
        await page.goto(BASE + path, { waitUntil: 'load' }); await page.waitForTimeout(600);
        const problems = [];
        const look = async (state) => { for (const line of await page.evaluate(unreadable)) problems.push(`${state}: ${line}`); };
        const during = async (state, open, close) => { try { await open(); } catch (e) { return; } await page.waitForTimeout(600); await look(state); if (close) { await close(); await page.waitForTimeout(300); } };
        await look('at rest');
        await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight * 0.4, behavior: 'instant' })); await page.waitForTimeout(700);
        await look('scrolled down');
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' })); await page.waitForTimeout(300);
        if (await page.locator('#indexBtn').count()) await during('with the index open', () => page.click('#indexBtn', { timeout: 2000 }), () => page.keyboard.press('Escape'));
        if (width === 390 && await page.locator('#menuBtn').count()) await during('with the menu open', () => page.click('#menuBtn', { timeout: 2000 }), () => page.click('#menuBtn', { timeout: 2000 }));
        await during('with Quick jump open', () => page.keyboard.press('/'), () => page.keyboard.press('Escape'));
        await during('with the side projects open', () => page.click('.pl-fab', { timeout: 2000 }), () => page.keyboard.press('Escape'));
        await context.close();
        t.check(problems.length === 0, `${name}, ${width}px wide, a contrast theme with yellow buttons: every button and text box is readable`, [...new Set(problems)].slice(0, 12));
      }
    }
    await strict.close();
  }

  // 6) Every theme when scripts do not run, stop early or may keep nothing, and for a visitor who has asked for
  //    less motion. Parts of each page start out invisible and are faded in by a script, so in each of these
  //    cases the question is the same: are any words left that a visitor cannot see?
  // Runs in the page: how many words are invisible although they are part of the page, with two examples.
  const unseenWords = () => {
    let unseen = 0, all = 0; const examples = [];
    for (const el of document.querySelectorAll('main *, section *, header *, footer *')) {
      const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim();
      if (own.length < 3 || el.closest('dialog, [hidden], template, noscript, script, style')) continue;
      let seen = 1;
      for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
        const c = getComputedStyle(e);
        if (c.display === 'none') { seen = -1; break; }   // left out on purpose, such as a menu that is closed
        seen *= parseFloat(c.opacity);
        if (c.visibility === 'hidden') seen = 0;
      }
      if (seen < 0) continue;
      const words = own.split(/\s+/).length;
      all += words;
      if (seen < 0.1) { unseen += words; if (examples.length < 2) examples.push(own.slice(0, 40)); }
    }
    return { unseen, all, examples };
  };
  const walkDown = async (pg) => {
    const height = await pg.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < height; y += 400) { await pg.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' }), y); await pg.waitForTimeout(80); }
    // A block that was on screen for a single frame may not have been noticed. Visit whatever is still waiting.
    const waiting = await pg.evaluate(() => document.querySelectorAll('.reveal:not(.revealed), .reveal--left:not(.revealed), .reveal--right:not(.revealed), .reveal--scale:not(.revealed), [data-reveal]:not(.is-in)').length);
    for (let i = 0; i < waiting; i += 1) {
      await pg.evaluate(() => { const el = document.querySelector('.reveal:not(.revealed), .reveal--left:not(.revealed), .reveal--right:not(.revealed), .reveal--scale:not(.revealed), [data-reveal]:not(.is-in)'); if (el) el.scrollIntoView({ block: 'center', behavior: 'instant' }); });
      await pg.waitForTimeout(160);
    }
    await pg.waitForTimeout(1100);
  };
  // Waits until every animation that ends has ended. It asks from here, over and over, because with scripts
  // off a promise inside the page is never settled in Firefox.
  const entrancesOver = async (pg) => {
    for (let i = 0; i < 50; i += 1) {
      const running = await pg.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.getComputedTiming().iterations !== Infinity).length);
      if (!running) return;
      await pg.waitForTimeout(100);
    }
  };
  const olderThemes = contrastPages.slice(2).map(([name]) => name);
  for (const [name, path] of contrastPages) {
    const own = (name === 'home' ? '/executive-brief' : '/' + name) + '/script.js';

    // Scripts off: nothing can be faded in, so nothing may start out hidden. Parts that the stylesheet alone
    // brings in, such as the strip at the foot of the home page's first screen, are given time to arrive.
    ({ context, page } = await newPage(browser, { viewport: { width: 1280, height: 800 }, javaScriptEnabled: false }));
    await page.goto(BASE + path, { waitUntil: 'load' }); await page.waitForTimeout(500);
    await entrancesOver(page);
    const off = await page.evaluate(unseenWords);
    await context.close();

    // The browser refuses to keep anything for the site, which it reports by throwing an error.
    ({ context, page } = await newPage(browser, { viewport: { width: 1280, height: 800 } }));
    const thrown = []; page.on('pageerror', (e) => thrown.push(e.message.slice(0, 80)));
    await page.addInitScript(() => {
      const refuse = () => { throw new DOMException('The operation is insecure.', 'SecurityError'); };
      Object.defineProperty(window, 'localStorage', { get: refuse });
      Object.defineProperty(window, 'sessionStorage', { get: refuse });
    });
    await page.goto(BASE + path, { waitUntil: 'load' }); await page.waitForTimeout(500);
    await walkDown(page);
    const refused = await page.evaluate(unseenWords);
    await context.close();

    // The theme's own script never arrives.
    ({ context, page } = await newPage(browser, { viewport: { width: 1280, height: 800 } }));
    await page.route((url) => url.pathname.endsWith(own), (route) => route.abort());
    await page.goto(BASE + path, { waitUntil: 'load' }); await page.waitForTimeout(700);
    await entrancesOver(page);
    const missing = await page.evaluate(unseenWords);
    await context.close();

    t.check(off.unseen === 0 && refused.unseen === 0 && thrown.length === 0 && missing.unseen === 0,
      `${name}: no words stay invisible with scripts off, with storage refused or when the theme's script does not arrive`,
      { scriptsOff: off, storageRefused: refused, errors: thrown, scriptMissing: missing });

    // Less motion: everything is there at once, nothing moves, and the figures are not counted up.
    ({ context, page } = await newPage(browser, { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }));
    await page.goto(BASE + path, { waitUntil: 'load' }); await page.waitForTimeout(700);
    const calm = await page.evaluate(unseenWords);
    const moving = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName || a.transitionProperty || 'animation').slice(0, 5));
    const typedBefore = await page.evaluate(() => ['typingText', 'heroName'].map((id) => (document.getElementById(id) || {}).textContent || '').join('|'));
    const figures = await page.evaluate(() => [...document.querySelectorAll('[data-count]')].map((e) => e.textContent.trim()).join('|'));
    await page.waitForTimeout(1500);
    const typedAfter = await page.evaluate(() => ['typingText', 'heroName'].map((id) => (document.getElementById(id) || {}).textContent || '').join('|'));
    const smooth = await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior);
    await context.close();
    const figuresRight = !olderThemes.includes(name) || figures === '10+|10,000+|100+|240';
    // Creative types its title and Tech Forward its name. With less motion both must simply be there, and stay.
    const typedRight = typedBefore === typedAfter && (!['creative-dynamic', 'tech-forward'].includes(name) || typedBefore.replace(/\|/g, '').length > 8);
    t.check(calm.unseen === 0 && moving.length === 0 && typedRight && figuresRight && smooth !== 'smooth',
      `${name}, less motion asked for: every word is there at once, nothing moves, types or counts up, and links jump`,
      { unseen: calm, moving, typedBefore, typedAfter, figures, scrollBehaviour: smooth });

    // A link in the menu takes the keyboard to its section and leaves the section's address behind.
    if (olderThemes.includes(name)) {
      ({ context, page } = await newPage(browser, { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }));
      await page.goto(BASE + path, { waitUntil: 'load' }); await page.waitForTimeout(500);
      await page.click('.nav__links a[href="#experience"]'); await page.waitForTimeout(500);
      const went = await page.evaluate(() => ({ focus: document.activeElement.id, hash: location.hash, top: Math.round(document.getElementById('experience').getBoundingClientRect().top) }));
      await context.close();
      t.check(went.focus === 'experience' && went.hash === '#experience' && went.top >= -5 && went.top <= 140, `${name}: a link in the menu takes the keyboard to its section and leaves its address`, went);
    }
  }

  // 7) The year in the footer. Each page is built with the year written into it, and the site is only built
  //    again when something is published. So the page's script has to follow the visitor's calendar, or every
  //    January the footer would show last year until the next change to the site.
  const thisYear = new Date().getFullYear();
  const yearShown = () => { const m = ([...document.querySelectorAll('footer')].map((f) => f.textContent).join(' ') || document.body.textContent).match(/©\s*(\d{4})/); return m ? Number(m[1]) : null; };
  for (const [name, path] of contrastPages) {
    // The page's calendar is moved to the second of January next year.
    ({ context, page } = await newPage(browser, { viewport: { width: 1280, height: 800 } }));
    await page.addInitScript((next) => {
      const Real = Date;
      const ahead = new Real(next, 0, 2, 10).getTime() - Real.now();
      class Moved extends Real {
        constructor(...args) { if (args.length) super(...args); else super(Real.now() + ahead); }
        static now() { return Real.now() + ahead; }
      }
      window.Date = Moved;
    }, thisYear + 1);
    await page.goto(BASE + path, { waitUntil: 'load' }); await page.waitForTimeout(400);
    const nextJanuary = await page.evaluate(yearShown);
    await context.close();
    // Without scripts nothing can correct it, so the year of the build has to be there to begin with.
    ({ context, page } = await newPage(browser, { viewport: { width: 1280, height: 800 }, javaScriptEnabled: false }));
    await page.goto(BASE + path, { waitUntil: 'load' });
    const withoutScripts = await page.evaluate(yearShown);
    await context.close();
    t.check(nextJanuary === thisYear + 1 && (withoutScripts === thisYear || withoutScripts === thisYear - 1),
      `${name}: the year in the footer follows the visitor's calendar, and without scripts it is the year of the build`, { nextJanuary, withoutScripts });
  }

  t.done();
  await browser.close();
})();
