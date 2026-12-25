/* ===================================================================
   RAYMOND ARIWOOLA — Systems View
   JavaScript: light/dark switch, "you are here" path, reveals
   =================================================================== */

(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var hasIO = 'IntersectionObserver' in window;

  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }

  /* ----- Light / dark ----- */
  var MODE_KEY = 'ra-theme-systems';
  var THEME_COLOR = { light: '#f3f5f2', dark: '#0b1019' };
  var modeBtn = doc.getElementById('modeBtn');
  var themeMeta = doc.querySelector('meta[name="theme-color"]');

  function setMode(mode, persist) {
    if (mode !== 'light' && mode !== 'dark') mode = 'light';
    root.setAttribute('data-theme', mode);
    if (themeMeta) themeMeta.setAttribute('content', THEME_COLOR[mode]);
    if (modeBtn) {
      modeBtn.setAttribute('aria-pressed', String(mode === 'dark'));
      modeBtn.setAttribute('aria-label', mode === 'dark' ? 'Switch to light' : 'Switch to dark');
    }
    if (persist) {
      try { localStorage.setItem(MODE_KEY, mode); } catch (e) { /* storage unavailable */ }
    }
  }

  setMode(root.getAttribute('data-theme'), false);
  if (modeBtn) {
    modeBtn.addEventListener('click', function () {
      setMode(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true);
    });
  }

  /* ----- The year in the footer ----- */
  // The page is built with the year of the build written into it, and that is what a visitor without scripts
  // gets. The site is only built again when something is published, so here the year follows the calendar.
  var year = doc.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());

  function init() {
    /* ----- "You are here": the path in the top bar and the matching node on the map ----- */
    var pathNow = doc.getElementById('pathNow');
    var mapLinks = $$('[data-map]');
    var sections = $$('main [data-path]');
    var pce = doc.getElementById('people-experience');
    if (pce) { pce.setAttribute('data-path', 'people'); sections = $$('main [data-path]'); }

    function setCurrent(section) {
      if (pathNow) pathNow.textContent = section.getAttribute('data-path');
      mapLinks.forEach(function (a) {
        if (a.getAttribute('data-map') === section.id) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
    }

    if (hasIO) {
      var spy = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) { if (entry.isIntersecting) setCurrent(entry.target); });
      }, { rootMargin: '-40% 0px -58% 0px' });
      sections.forEach(function (s) { spy.observe(s); });
    }

    /* ----- Scroll reveal -----
       data-reveal is removed once an element has arrived, so hover
       transitions are not held back by the entrance stagger. */
    if (pce) {
      $$('.pce-header, .pce-card, .pce-foundation', pce).forEach(function (el) { el.setAttribute('data-reveal', ''); });
    }
    var reveals = $$('[data-reveal]');
    if (hasIO && !reduceMotion.matches) {
      var revealObs = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var el = entry.target;
          el.classList.add('is-in');
          revealObs.unobserve(el);
          window.setTimeout(function () { el.removeAttribute('data-reveal'); }, 1300);
        });
      }, { threshold: 0.1, rootMargin: '0px 0px -5% 0px' });
      reveals.forEach(function (el) { revealObs.observe(el); });
    } else {
      reveals.forEach(function (el) { el.classList.add('is-in'); el.removeAttribute('data-reveal'); });
    }

    /* ----- "Browse more side projects" opens the shared launcher ----- */
    $$('[data-open-projects]').forEach(function (btn) {
      if (!doc.querySelector('.pl-fab')) return;
      btn.hidden = false;
      btn.addEventListener('click', function () {
        var fab = doc.querySelector('.pl-fab');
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
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
}());
