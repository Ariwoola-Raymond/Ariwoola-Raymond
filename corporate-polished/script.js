/* ===================================================================
   RAYMOND ARIWOOLA — Corporate & Polished
   JavaScript: Interactivity, animations, theme switching
   =================================================================== */

(function () {
  'use strict';

  /* ----- What the visitor's browser allows ----- */
  // A visitor who has asked their system for less motion gets no counting, typing or gliding.
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var glide = reduceMotion ? 'auto' : 'smooth';
  // Some browsers refuse to keep anything for a site, and say so by throwing. The page must work all the same.
  function recall(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function keep(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* nothing is kept: fine */ } }
  // A link to a section takes the keyboard there as well as the eye, so that the next Tab carries on from the
  // section and not from the menu, and it leaves the section's address in the address bar.
  function goTo(target, id) {
    target.scrollIntoView({ behavior: glide });
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
    if (window.history && history.pushState) history.pushState(null, '', id);
  }

  /* ----- The year in the footer ----- */
  // The page is built with the year of the build written into it, and that is what a visitor without scripts
  // gets. The site is only built again when something is published, so here the year follows the calendar.
  var year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());

  /* ----- Theme Switching ----- */
  var html = document.documentElement;
  var themeToggle = document.getElementById('themeToggle');
  var themePalette = document.getElementById('themePalette');
  var swatches = document.querySelectorAll('[data-set-theme]');

  var savedTheme = recall('ra-theme-corp');
  if (!savedTheme || !document.querySelector('[data-set-theme="' + savedTheme + '"]')) savedTheme = 'navy';
  html.setAttribute('data-theme', savedTheme);
  updateActiveSwatch(savedTheme);

  themeToggle.addEventListener('click', function (e) {
    e.stopPropagation();
    themePalette.classList.toggle('open');
  });

  swatches.forEach(function (swatch) {
    swatch.addEventListener('click', function () {
      var theme = this.getAttribute('data-set-theme');
      html.setAttribute('data-theme', theme);
      keep('ra-theme-corp', theme);
      updateActiveSwatch(theme);
      themePalette.classList.remove('open');
    });
  });

  document.addEventListener('click', function (e) {
    if (!themePalette.contains(e.target) && e.target !== themeToggle) {
      themePalette.classList.remove('open');
    }
  });

  function updateActiveSwatch(theme) {
    swatches.forEach(function (s) {
      s.classList.toggle('active', s.getAttribute('data-set-theme') === theme);
    });
  }

  /* ----- Nav Scroll ----- */
  var nav = document.getElementById('nav');
  var backToTop = document.getElementById('backToTop');

  window.addEventListener('scroll', function () {
    var y = window.scrollY;
    nav.classList.toggle('nav--scrolled', y > 60);
    backToTop.classList.toggle('visible', y > 600);
  }, { passive: true });

  backToTop.addEventListener('click', function () {
    window.scrollTo({ top: 0, behavior: glide });
    // The keyboard goes up with the page. This button comes last in the page's order, so without this the
    // next press of Tab would carry on from the foot of the page, and Shift+Tab would scroll back down to it.
    if (!nav.hasAttribute('tabindex')) nav.setAttribute('tabindex', '-1');
    nav.focus({ preventScroll: true });
  });

  /* ----- Active Nav Link ----- */
  var sections = document.querySelectorAll('section[id]');
  var navLinks = document.querySelectorAll('.nav__links a');

  var sectionObs = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        var id = entry.target.getAttribute('id');
        navLinks.forEach(function (link) {
          link.classList.toggle('active', link.getAttribute('href') === '#' + id);
        });
      }
    });
  }, { threshold: 0.25, rootMargin: '-80px 0px -50% 0px' });

  sections.forEach(function (s) { sectionObs.observe(s); });

  /* ----- Mobile Menu ----- */
  var menuBtn = document.getElementById('menuBtn');
  var mobileMenu = document.getElementById('mobileMenu');
  var mobileLinks = mobileMenu.querySelectorAll('a');

  menuBtn.addEventListener('click', function () {
    menuBtn.classList.toggle('active');
    mobileMenu.classList.toggle('open');
    document.body.style.overflow = mobileMenu.classList.contains('open') ? 'hidden' : '';
  });

  mobileLinks.forEach(function (link) {
    link.addEventListener('click', function () {
      menuBtn.classList.remove('active');
      mobileMenu.classList.remove('open');
      document.body.style.overflow = '';
    });
  });

  /* ----- Scroll Reveal ----- */
  var reveals = document.querySelectorAll('.reveal, .reveal--left, .reveal--right');

  if (reduceMotion || !('IntersectionObserver' in window)) {
    reveals.forEach(function (el) { el.classList.add('revealed'); });
  } else {
    var revealObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('revealed');
          revealObs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -30px 0px' });

    reveals.forEach(function (el) { revealObs.observe(el); });
  }
  // The first script in the page hides these blocks only while it believes this one is looking after them.
  document.documentElement.setAttribute('data-started', '');

  /* ----- Counter Animation ----- */
  var counters = document.querySelectorAll('[data-count]');

  var counterObs = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        animateCounter(entry.target);
        counterObs.unobserve(entry.target);
      }
    });
  }, { threshold: 0.5 });

  // The page already shows the final figures. They only count up for a visitor who has not asked for less motion.
  if (!reduceMotion) counters.forEach(function (c) { counterObs.observe(c); });

  function animateCounter(el) {
    var target = parseInt(el.getAttribute('data-count'), 10);
    var written = el.textContent;   // the figure as the content file gives it
    var duration = 2200;
    var start = null;

    function step(ts) {
      if (!start) start = ts;
      var progress = Math.min((ts - start) / duration, 1);
      var eased = 1 - Math.pow(1 - progress, 3);
      var current = Math.floor(eased * target);
      el.textContent = (target >= 1000 ? current.toLocaleString() : current) + (el.hasAttribute('data-suffix') ? el.getAttribute('data-suffix') : '+');
      if (progress < 1) requestAnimationFrame(step);
      else el.textContent = written;
    }

    requestAnimationFrame(step);
  }

  /* ----- Smooth Scroll ----- */
  document.querySelectorAll('a[href^="#"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var id = this.getAttribute('href');
      if (id === '#') return;
      // A link that opens or closes a panel belongs to the script that owns the panel, such as the reading list.
      if (this.closest('dialog') || this.hasAttribute('data-reading-open')) return;
      var target = document.querySelector(id);
      if (target && target.tagName !== 'DIALOG') {
        e.preventDefault();
        goTo(target, id);
      }
    });
  });

})();
