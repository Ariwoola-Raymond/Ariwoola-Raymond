/* ===================================================================
   RAYMOND ARIWOOLA — Executive Brief
   JavaScript: palette, numbered index, tabs, counters, reveals
   =================================================================== */

(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var hasIO = 'IntersectionObserver' in window;

  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /* ----- Palette ----- */
  var PALETTES = ['petrol', 'midnight', 'graphite', 'mono'];
  var PALETTE_KEY = 'ra-theme-brief';
  var THEME_COLOR = { petrol: '#071d22', midnight: '#0a1020', graphite: '#111213', mono: '#0a0a0a' };

  var paletteBtn = doc.getElementById('paletteBtn');
  var swatches = $$('[data-set-theme]');
  var themeMeta = $('meta[name="theme-color"]');

  function setPalette(name, persist) {
    if (PALETTES.indexOf(name) === -1) name = PALETTES[0];
    root.setAttribute('data-theme', name);
    if (themeMeta) themeMeta.setAttribute('content', THEME_COLOR[name]);
    swatches.forEach(function (s) {
      s.setAttribute('aria-pressed', String(s.getAttribute('data-set-theme') === name));
    });
    if (paletteBtn) {
      paletteBtn.setAttribute('aria-label', 'Change colour palette. Current: ' + (name === 'mono' ? 'black and white' : name) + '.');
    }
    if (persist) {
      try { localStorage.setItem(PALETTE_KEY, name); } catch (e) { /* storage unavailable */ }
    }
  }

  setPalette(root.getAttribute('data-theme'), false);

  if (paletteBtn) {
    paletteBtn.addEventListener('click', function () {
      var i = PALETTES.indexOf(root.getAttribute('data-theme'));
      setPalette(PALETTES[(i + 1) % PALETTES.length], true);
    });
  }
  swatches.forEach(function (s) {
    s.addEventListener('click', function () {
      setPalette(s.getAttribute('data-set-theme'), true);
    });
  });

  /* ----- Situation tabs ----- */
  $$('[data-tabs]').forEach(function (group) {
    var list = $('[role="tablist"]', group);
    var tabs = $$('[role="tab"]', list);
    var panels = tabs.map(function (t) { return doc.getElementById(t.getAttribute('aria-controls')); });
    var rowLayout = window.matchMedia('(max-width: 860px)');

    function select(index, moveFocus) {
      tabs.forEach(function (tab, i) {
        var on = i === index;
        tab.setAttribute('aria-selected', String(on));
        tab.tabIndex = on ? 0 : -1;
        panels[i].hidden = !on;
      });
      if (moveFocus) tabs[index].focus();
      if (rowLayout.matches && list.scrollTo) {
        list.scrollTo({
          left: tabs[index].offsetLeft - 16,
          behavior: reduceMotion.matches ? 'auto' : 'smooth'
        });
      }
    }

    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(i, false); });
      tab.addEventListener('keydown', function (e) {
        var next = null;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (i + 1) % tabs.length;
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next === null) return;
        e.preventDefault();
        select(next, true);
      });
    });

    function setOrientation() {
      list.setAttribute('aria-orientation', rowLayout.matches ? 'horizontal' : 'vertical');
    }
    setOrientation();
    if (rowLayout.addEventListener) rowLayout.addEventListener('change', setOrientation);

    select(0, false);
  });

  /* ----- Counters -----
     The final figure is already in the markup, so nothing is lost if this
     never runs. Counts up (or down, with data-from) once the tile is seen. */
  function runCount(el) {
    var to = parseFloat(el.getAttribute('data-to'));
    var from = parseFloat(el.getAttribute('data-from') || '0');
    var duration = 1500;
    var start = null;

    function frame(ts) {
      if (start === null) start = ts;
      var p = Math.min((ts - start) / duration, 1);
      var eased = 1 - Math.pow(1 - p, 4);
      el.textContent = Math.round(from + (to - from) * eased).toLocaleString('en-US');
      if (p < 1) window.requestAnimationFrame(frame);
    }
    window.requestAnimationFrame(frame);
  }

  if (hasIO && !reduceMotion.matches) {
    var countObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        runCount(entry.target);
        countObs.unobserve(entry.target);
      });
    }, { threshold: 0.6 });
    $$('.count').forEach(function (el) { countObs.observe(el); });
  }

  /* ----- Career ledger: expand everything for print ----- */
  var roles = $$('details.role');
  var wasOpen = [];
  window.addEventListener('beforeprint', function () {
    wasOpen = roles.map(function (d) { return d.open; });
    roles.forEach(function (d) { d.open = true; });
  });
  window.addEventListener('afterprint', function () {
    roles.forEach(function (d, i) { d.open = !!wasOpen[i]; });
  });

  /* ----- Footer year ----- */
  var year = doc.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());

  /* ===================================================================
     Everything below waits for DOMContentLoaded so the shared
     People Experience section (injected by /assets) is in the page
     and takes its place in the numbering.
     =================================================================== */
  function init() {
    var header = doc.getElementById('hdr');
    var progress = doc.getElementById('progress');
    var indexBtn = doc.getElementById('indexBtn');
    var indexNum = doc.getElementById('indexNum');
    var indexLabel = doc.getElementById('indexLabel');
    var dialog = doc.getElementById('indexDialog');
    var indexClose = doc.getElementById('indexClose');
    var idxMax = doc.getElementById('idxMax');

    /* ----- Adopt the shared section ----- */
    var pce = doc.getElementById('people-experience');
    if (pce) {
      pce.setAttribute('data-nav', 'People experience');
      pce.setAttribute('data-blurb', 'Turning people strategy into experiences that stick');
      $$('.pce-header, .pce-card, .pce-foundation', pce).forEach(function (el, i) {
        el.setAttribute('data-reveal', '');
        if (el.classList.contains('pce-card')) el.style.setProperty('--i', String((i - 1) % 2));
      });
    }

    /* ----- Number the sections in document order ----- */
    var sections = $$('main [data-nav]');
    var total = pad(sections.length);

    sections.forEach(function (section, i) {
      var num = pad(i + 1);
      section.setAttribute('data-num', num);
      $$('[data-sec-num]', section).forEach(function (el) { el.textContent = num; });
      var kicker = $('.pce-kicker', section);
      if (kicker) kicker.setAttribute('data-num', num);
    });
    if (idxMax) idxMax.textContent = String(sections.length);

    /* ----- Build every index list from that one source ----- */
    function makeItem(section, i, withBlurb) {
      var li = doc.createElement('li');
      var a = doc.createElement('a');
      var n = doc.createElement('span');
      var t = doc.createElement('span');
      li.style.setProperty('--n', String(i));
      a.href = '#' + section.id;
      n.className = 'n';
      n.textContent = pad(i + 1);
      t.className = 't';
      t.textContent = section.getAttribute('data-nav');
      a.appendChild(n);
      a.appendChild(t);
      if (withBlurb && section.getAttribute('data-blurb')) {
        var b = doc.createElement('span');
        b.className = 'b';
        b.textContent = section.getAttribute('data-blurb');
        a.appendChild(b);
      }
      li.appendChild(a);
      return li;
    }

    $$('[data-index-list]').forEach(function (list) {
      var full = list.getAttribute('data-index-list') === 'full';
      while (list.firstChild) list.removeChild(list.firstChild);
      sections.forEach(function (section, i) { list.appendChild(makeItem(section, i, full)); });
      if (full) list.style.setProperty('--rows', String(Math.ceil(sections.length / 2)));
    });

    /* ----- Move to a section (used by the index dialog) ----- */
    function goTo(section) {
      if (!section) return;
      section.setAttribute('tabindex', '-1');
      section.focus({ preventScroll: true });
      section.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
      if (window.history && history.pushState) history.pushState(null, '', '#' + section.id);
    }

    /* ----- Index dialog ----- */
    if (dialog && indexBtn) {
      var canModal = typeof dialog.showModal === 'function';

      var openIndex = function () {
        if (dialog.open) return;
        if (canModal) dialog.showModal(); else dialog.setAttribute('open', '');
        indexBtn.setAttribute('aria-expanded', 'true');
      };
      /* True while the index is closing because a section was chosen. Any other close
         hands focus back to the button: Safari does not focus a button that was
         clicked, so the browser on its own has nowhere to return focus to. */
      var jumping = false;
      var afterClose = function () {
        indexBtn.setAttribute('aria-expanded', 'false');
        if (!jumping) indexBtn.focus();
        jumping = false;
      };
      var closeIndex = function () {
        if (!dialog.open) return;
        if (canModal) dialog.close(); else { dialog.removeAttribute('open'); afterClose(); }
        indexBtn.setAttribute('aria-expanded', 'false');
      };

      /* Typing a section's number jumps to it. With ten or more sections a "1"
         may be the start of "10" or "11", so it waits a moment for a second digit. */
      var fullList = $('[data-index-list="full"]', dialog);
      var typed = '';
      var typedTimer = null;
      var markTyped = function (n) {
        if (!fullList) return;
        $$('li', fullList).forEach(function (li, i) { li.classList.toggle('is-typed', i === n - 1); });
      };
      var clearTyped = function () {
        window.clearTimeout(typedTimer);
        typedTimer = null;
        typed = '';
        markTyped(0);
      };
      var jumpTyped = function () {
        var n = parseInt(typed, 10);
        clearTyped();
        if (n >= 1 && n <= sections.length) {
          jumping = true;
          closeIndex();
          goTo(sections[n - 1]);
        }
      };

      indexBtn.addEventListener('click', openIndex);
      if (indexClose) indexClose.addEventListener('click', closeIndex);
      dialog.addEventListener('close', function () { clearTyped(); afterClose(); });

      dialog.addEventListener('click', function (e) {
        var link = e.target.closest ? e.target.closest('a[href^="#"]') : null;
        if (!link) return;
        var target = doc.getElementById(link.getAttribute('href').slice(1));
        if (!target) return;
        e.preventDefault();
        jumping = true;
        closeIndex();
        goTo(target);
      });

      dialog.addEventListener('keydown', function (e) {
        // Keep the projects launcher shortcut from opening underneath the dialog.
        if (e.shiftKey && (e.key === 'P' || e.key === 'p')) { e.stopPropagation(); return; }
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (!/^[0-9]$/.test(e.key)) return;
        e.preventDefault();
        window.clearTimeout(typedTimer);
        typed += e.key;
        var n = parseInt(typed, 10);
        var mayGrow = typed.length < String(sections.length).length && n >= 1 && n * 10 <= sections.length;
        if (mayGrow) {
          markTyped(n);
          typedTimer = window.setTimeout(jumpTyped, 700);
        } else {
          jumpTyped();
        }
      });
    }

    /* ----- Header: "you are here" readout and reading progress ----- */
    function setCurrent(section) {
      if (!indexNum || !indexLabel) return;
      if (!section) {
        indexNum.textContent = '';
        indexLabel.textContent = 'Index';
        return;
      }
      indexNum.textContent = section.getAttribute('data-num') + '/' + total;
      indexLabel.textContent = section.getAttribute('data-nav');
    }

    if (hasIO) {
      var hero = doc.getElementById('top');
      var spy = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          setCurrent(entry.target === hero ? null : entry.target);
        });
      }, { rootMargin: '-42% 0px -56% 0px' });
      if (hero) spy.observe(hero);
      sections.forEach(function (s) { spy.observe(s); });
    }

    var ticking = false;
    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        var max = doc.documentElement.scrollHeight - window.innerHeight;
        var p = max > 0 ? Math.min(Math.max(window.scrollY / max, 0), 1) : 0;
        if (progress) progress.style.transform = 'scaleX(' + p.toFixed(4) + ')';
        if (header) header.classList.toggle('is-scrolled', window.scrollY > 8);
        ticking = false;
      });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    onScroll();

    /* ----- Scroll reveal -----
       Once an element has finished arriving, data-reveal is removed so its
       own hover transitions are no longer delayed by the entrance stagger. */
    var reveals = $$('[data-reveal]');
    if (hasIO && !reduceMotion.matches) {
      var revealObs = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var el = entry.target;
          el.classList.add('is-in');
          revealObs.unobserve(el);
          window.setTimeout(function () { el.removeAttribute('data-reveal'); }, 1400);
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
      reveals.forEach(function (el) { revealObs.observe(el); });
    } else {
      reveals.forEach(function (el) { el.classList.add('is-in'); el.removeAttribute('data-reveal'); });
    }

    /* ----- "Browse the side projects" opens the shared launcher ----- */
    $$('[data-open-projects]').forEach(function (btn) {
      if (!$('.pl-fab')) return;
      btn.hidden = false;
      btn.addEventListener('click', function () {
        var fab = $('.pl-fab');
        if (fab) fab.click();
      });
    });
  }

  /* The first script in the page hides the blocks that fade in only while it believes this script is looking
     after them. Reaching this line says that it has started. If init() then fails, the page falls back to the
     way it reads without scripts, so that nothing stays hidden. */
  root.setAttribute('data-started', '');
  function start() {
    try { init(); } catch (e) { root.classList.remove('js'); throw e; }
  }
  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
}());
