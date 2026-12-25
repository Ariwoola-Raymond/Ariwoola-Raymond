/* ============================================================
   Command palette — a shared "quick jump" for every theme
   Pair with /assets/command-palette.css

   Opens with "/" or Ctrl/Cmd + K, or from any element marked
   data-open-palette. Nothing is hard-wired to a theme: the list
   is read from the page each time the palette opens.

     Go to     every <section id>. Label: its data-nav, else the
               page's own nav link, else the section heading.
     Theme     the links in the footer theme row (.ts a)
     Colours   elements with data-set-theme or data-command
               (left out while a Windows contrast theme is on)
     More      side projects, LinkedIn and the profile files

   The single-key "/" shortcut can be switched off from the
   palette itself; Ctrl/Cmd + K and the button keep working.
   ============================================================ */
(() => {
  'use strict';
  if (window.__commandPaletteLoaded) return;
  window.__commandPaletteLoaded = true;

  const SLASH_OFF_KEY = 'ra-palette-slash-off';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || '');

  const store = {
    get(key) { try { return localStorage.getItem(key); } catch (e) { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* storage unavailable */ } },
  };
  let slashOff = store.get(SLASH_OFF_KEY) === '1';

  let dialog = null;
  let input = null;
  let list = null;
  let empty = null;
  let status = null;
  let lastFocus = null;
  let shown = [];
  let active = -1;

  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const sentence = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

  /* ----- What the palette can do, read from the page ----- */
  function sectionLabel(sec) {
    const own = clean(sec.getAttribute('data-nav'));
    if (own) return own;
    const links = document.querySelectorAll('nav a[href="#' + CSS.escape(sec.id) + '"]');
    for (const a of links) {
      if (a.closest('.ts')) continue;
      const t = clean(a.textContent);
      if (t && t.length <= 28) return sentence(t);
    }
    const labelledBy = sec.getAttribute('aria-labelledby');
    const heading = (labelledBy && document.getElementById(labelledBy)) || sec.querySelector('h2, h3');
    const text = heading ? clean(heading.textContent) : '';
    if (text) return text.length > 44 ? text.slice(0, 43).trimEnd() + '…' : text;
    return sentence(sec.id.replace(/[-_]+/g, ' '));
  }

  function goTo(sec) {
    if (!sec.hasAttribute('tabindex')) sec.setAttribute('tabindex', '-1');
    sec.focus({ preventScroll: true });
    sec.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
    if (window.history && history.pushState) history.pushState(null, '', '#' + sec.id);
  }

  /* The keyboard goes up with the page, to the first landmark: the header or the menu. The next press of Tab
     then starts from the top, whatever had focus when the list was opened. */
  function goToTop() {
    window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    const first = document.querySelector('body > header, body > nav');
    if (!first) return;
    if (!first.hasAttribute('tabindex')) first.setAttribute('tabindex', '-1');
    first.focus({ preventScroll: true });
  }

  function commands() {
    const out = [];

    out.push({ group: 'Go to', label: 'Top of page', keywords: 'start home beginning', run() { goToTop(); } });
    const seen = new Set();
    document.querySelectorAll('section[id]').forEach((sec) => {
      if (seen.has(sec.id) || sec.closest('dialog') || !sec.getClientRects().length) return;
      seen.add(sec.id);
      if (/^(top|hero|home)$/i.test(sec.id)) return;
      out.push({ group: 'Go to', label: sectionLabel(sec), keywords: sec.id.replace(/[-_]+/g, ' '), run() { goTo(sec); } });
    });

    document.querySelectorAll('.ts a[href]').forEach((a) => {
      if (a.getAttribute('aria-current') === 'page') return;
      out.push({ group: 'Theme', label: clean(a.textContent), keywords: 'theme design look switch', run() { window.location.href = a.href; } });
    });

    // A Windows contrast theme replaces the page's colours, so a command that changes them would do nothing
    // the visitor could see. The list is rebuilt each time the palette opens, so this follows the system.
    const ownColours = !(window.matchMedia && window.matchMedia('(forced-colors: active)').matches);
    const colours = new Set();
    const currentColour = document.documentElement.getAttribute('data-theme');
    (ownColours ? document.querySelectorAll('[data-set-theme]') : []).forEach((el) => {
      const value = el.getAttribute('data-set-theme');
      if (colours.has(value)) return;
      colours.add(value);
      const name = clean(el.textContent) || clean(el.getAttribute('title')) ||
        clean((el.getAttribute('aria-label') || '').replace(/\s*theme$/i, '')) || sentence(value);
      out.push({
        group: 'Colours', label: name, keywords: 'colour color palette mode ' + value,
        note: value === currentColour ? 'Current' : '', run() { el.click(); },
      });
    });
    (ownColours ? document.querySelectorAll('[data-command]') : []).forEach((el) => {
      out.push({ group: 'Colours', label: clean(el.getAttribute('data-command')), keywords: 'colour color mode dark light', run() { el.click(); } });
    });

    const launcher = document.querySelector('.pl-fab');
    if (launcher) out.push({ group: 'More', label: 'Side projects', keywords: 'games builds launcher apps', run() { launcher.click(); } });
    const linkedin = document.querySelector('a[href*="linkedin.com/in/"]');
    if (linkedin) out.push({ group: 'More', label: 'Message me on LinkedIn', keywords: 'contact connect reach email', run() { window.open(linkedin.href, '_blank', 'noopener'); } });
    const cv = document.querySelector('a[data-cv-link]');
    if (cv) out.push({ group: 'More', label: 'Download CV (PDF)', keywords: 'resume curriculum vitae download pdf', run() { cv.click(); } });
    out.push({ group: 'More', label: 'This profile for AI assistants (llms.txt)', keywords: 'llm geo machine readable agents', run() { window.location.href = '/llms.txt'; } });
    out.push({ group: 'More', label: 'This profile in Markdown', keywords: 'md text plain', run() { window.location.href = '/index.md'; } });
    out.push({ group: 'More', label: 'This profile as data (JSON Resume)', keywords: 'json structured resume cv', run() { window.location.href = '/profile.json'; } });
    out.push({
      group: 'More', label: slashOff ? 'Turn the / shortcut back on' : 'Turn off the / shortcut',
      keywords: 'keyboard shortcut slash accessibility settings', keepOpen: true, run: toggleSlash,
    });
    return out;
  }

  /* ----- Matching ----- */
  function score(cmd, tokens) {
    if (!tokens.length) return 1;
    const label = cmd.label.toLowerCase();
    const hay = label + ' ' + cmd.group.toLowerCase() + ' ' + (cmd.keywords || '').toLowerCase();
    let total = 0;
    for (const t of tokens) {
      if (!hay.includes(t)) return 0;
      if (label.startsWith(t)) total += 4;
      else if ((' ' + label).includes(' ' + t)) total += 3;
      else if (label.includes(t)) total += 2;
      else total += 1;
    }
    return total;
  }

  /* ----- Rendering ----- */
  function render(query) {
    const tokens = clean(query).toLowerCase().split(' ').filter(Boolean);
    shown = commands().map((cmd, order) => ({ cmd, order, s: score(cmd, tokens) })).filter((x) => x.s > 0);
    if (tokens.length) shown.sort((a, b) => b.s - a.s || a.order - b.order);

    list.textContent = '';
    let groupName = null;
    let groupEl = list;
    shown.forEach((x, n) => {
      const cmd = x.cmd;
      if (!tokens.length && cmd.group !== groupName) {
        groupName = cmd.group;
        groupEl = document.createElement('div');
        groupEl.className = 'cp__group';
        groupEl.setAttribute('role', 'group');
        groupEl.setAttribute('aria-label', groupName);
        const head = document.createElement('div');
        head.className = 'cp__group-name';
        head.setAttribute('aria-hidden', 'true');
        head.textContent = groupName;
        groupEl.appendChild(head);
        list.appendChild(groupEl);
      }
      const opt = document.createElement('div');
      opt.className = 'cp__opt';
      opt.id = 'cp-opt-' + n;
      opt.setAttribute('role', 'option');
      opt.setAttribute('aria-selected', 'false');
      opt.dataset.n = String(n);
      const label = document.createElement('span');
      label.className = 'cp__label';
      label.textContent = cmd.label;
      opt.appendChild(label);
      const noteText = cmd.note || (tokens.length ? cmd.group : '');
      if (noteText) {
        const note = document.createElement('span');
        note.className = 'cp__note';
        note.textContent = noteText;
        opt.appendChild(note);
      }
      (tokens.length ? list : groupEl).appendChild(opt);
    });

    empty.hidden = shown.length > 0;
    list.hidden = shown.length === 0;
    setActive(0, false);
    status.textContent = shown.length === 1 ? '1 result' : shown.length + ' results';
  }

  function setActive(n, scroll) {
    const opts = list.querySelectorAll('[role="option"]');
    if (!opts.length) {
      active = -1;
      input.removeAttribute('aria-activedescendant');
      return;
    }
    active = (n + opts.length) % opts.length;
    opts.forEach((o, i) => o.setAttribute('aria-selected', String(i === active)));
    input.setAttribute('aria-activedescendant', opts[active].id);
    if (scroll) opts[active].scrollIntoView({ block: 'nearest' });
  }

  function runActive() {
    const hit = shown[active];
    if (!hit) return;
    if (hit.cmd.keepOpen) {
      hit.cmd.run();
      const note = status.textContent;
      render(input.value);
      status.textContent = note;
      return;
    }
    close();
    hit.cmd.run();
  }

  /* ----- The "/" shortcut can be turned off (single-key shortcuts must be optional) ----- */
  function syncHints() {
    document.querySelectorAll('[data-slash-hint]').forEach((el) => { el.hidden = slashOff; });
  }
  function toggleSlash() {
    slashOff = !slashOff;
    store.set(SLASH_OFF_KEY, slashOff ? '1' : '0');
    syncHints();
    status.textContent = slashOff
      ? 'The / shortcut is off. ' + (isMac ? 'Command' : 'Control') + ' K still opens this.'
      : 'The / shortcut is on.';
  }

  /* ----- Building, opening, closing ----- */
  function build() {
    dialog = document.createElement('dialog');
    dialog.className = 'cp';
    dialog.setAttribute('aria-label', 'Quick jump');
    dialog.innerHTML =
      '<div class="cp__panel">' +
        '<div class="cp__field">' +
          '<svg class="cp__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><line x1="16.5" y1="16.5" x2="21" y2="21"></line></svg>' +
          '<input class="cp__input" type="text" role="combobox" aria-expanded="true" aria-controls="cp-list" aria-autocomplete="list" aria-label="Jump to a section, or switch theme or colour" placeholder="Jump to a section, switch theme…" autocomplete="off" autocapitalize="off" spellcheck="false">' +
          '<button class="cp__close" type="button">Close <kbd>Esc</kbd></button>' +
        '</div>' +
        '<div class="cp__list" id="cp-list" role="listbox" aria-label="Commands"></div>' +
        '<p class="cp__empty" hidden>Nothing matches. Try “career”, “AI” or a theme name.</p>' +
        '<div class="cp__foot" aria-hidden="true">' +
          '<span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> choose</span>' +
          '<span><kbd>' + (isMac ? '⌘' : 'Ctrl') + '</kbd><kbd>K</kbd> open</span>' +
        '</div>' +
        '<div class="cp__status" role="status" aria-live="polite"></div>' +
      '</div>';
    document.body.appendChild(dialog);

    input = dialog.querySelector('.cp__input');
    list = dialog.querySelector('.cp__list');
    empty = dialog.querySelector('.cp__empty');
    status = dialog.querySelector('.cp__status');

    input.addEventListener('input', () => render(input.value));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1, true); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1, true); }
      else if (e.key === 'Home' && shown.length) { e.preventDefault(); setActive(0, true); }
      else if (e.key === 'End' && shown.length) { e.preventDefault(); setActive(shown.length - 1, true); }
      else if (e.key === 'Enter') { e.preventDefault(); runActive(); }
    });
    list.addEventListener('mousemove', (e) => {
      const opt = e.target.closest ? e.target.closest('[role="option"]') : null;
      if (opt && Number(opt.dataset.n) !== active) setActive(Number(opt.dataset.n), false);
    });
    list.addEventListener('click', (e) => {
      const opt = e.target.closest ? e.target.closest('[role="option"]') : null;
      if (!opt) return;
      setActive(Number(opt.dataset.n), false);
      runActive();
    });
    dialog.querySelector('.cp__close').addEventListener('click', close);
    dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });
    dialog.addEventListener('close', () => {
      // Focus goes back to where it was, unless the chosen command has already taken it somewhere: a jump to
      // a section takes the keyboard along, and handing it back here would leave it behind.
      const now = document.activeElement;
      const taken = !!now && now !== document.body && now !== lastFocus && !dialog.contains(now);
      if (!taken && lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus({ preventScroll: true });
      lastFocus = null;
    });
  }

  function open() {
    if (!dialog) build();
    if (dialog.open) return;
    lastFocus = document.activeElement;
    input.value = '';
    render('');
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    input.focus();
  }

  function close() {
    if (!dialog || !dialog.open) return;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  /* ----- Keyboard and buttons ----- */
  const isTyping = (el) => !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
  const otherModalOpen = () => !!document.querySelector('dialog[open]:not(.cp), .pl-modal.is-open');

  document.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K')) {
      if (otherModalOpen()) return;
      e.preventDefault();
      if (dialog && dialog.open) close(); else open();
      return;
    }
    if (e.key === '/' && !mod && !e.altKey && !slashOff && !isTyping(e.target) && !otherModalOpen()) {
      e.preventDefault();
      open();
    }
  });

  function wireTriggers() {
    document.querySelectorAll('[data-open-palette]').forEach((btn) => {
      const wrap = btn.closest('[data-palette-trigger]') || btn;
      wrap.hidden = false;
      btn.addEventListener('click', open);
    });
    syncHints();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireTriggers);
  else wireTriggers();
})();
