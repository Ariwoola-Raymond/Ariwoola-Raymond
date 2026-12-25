/* ===================================================================
   RAYMOND ARIWOOLA — Tech-Forward · Script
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

  /* ---- Theme ---------------------------------------------------- */
  var html = document.documentElement;
  var themeToggle = document.getElementById('themeToggle');
  var palette = document.getElementById('palette');
  var swatches = document.querySelectorAll('[data-set-theme]');

  var saved = recall('ra-theme-tech');
  if (!saved || !document.querySelector('[data-set-theme="' + saved + '"]')) saved = 'dark';
  html.setAttribute('data-theme', saved);
  markActive(saved);

  themeToggle.addEventListener('click', function (e) {
    e.stopPropagation();
    palette.classList.toggle('open');
  });

  swatches.forEach(function (s) {
    s.addEventListener('click', function () {
      var t = this.getAttribute('data-set-theme');
      html.setAttribute('data-theme', t);
      keep('ra-theme-tech', t);
      markActive(t);
      palette.classList.remove('open');
    });
  });

  document.addEventListener('click', function (e) {
    if (!palette.contains(e.target) && e.target !== themeToggle) {
      palette.classList.remove('open');
    }
  });

  function markActive(t) {
    swatches.forEach(function (s) {
      s.classList.toggle('active', s.getAttribute('data-set-theme') === t);
    });
  }

  /* ---- Nav scroll ----------------------------------------------- */
  var nav = document.getElementById('nav');
  var btt = document.getElementById('btt');

  window.addEventListener('scroll', function () {
    var y = window.scrollY;
    nav.classList.toggle('nav--scrolled', y > 60);
    btt.classList.toggle('visible', y > 600);
  }, { passive: true });

  btt.addEventListener('click', function () {
    window.scrollTo({ top: 0, behavior: glide });
    // The keyboard goes up with the page. This button comes last in the page's order, so without this the
    // next press of Tab would carry on from the foot of the page, and Shift+Tab would scroll back down to it.
    if (!nav.hasAttribute('tabindex')) nav.setAttribute('tabindex', '-1');
    nav.focus({ preventScroll: true });
  });

  /* ---- Active nav link ------------------------------------------ */
  var sections = document.querySelectorAll('section[id]');
  var navLinks = document.querySelectorAll('.nav__links a');

  var sectionObs = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        var id = entry.target.getAttribute('id');
        navLinks.forEach(function (l) {
          l.classList.toggle('active', l.getAttribute('href') === '#' + id);
        });
      }
    });
  }, { threshold: 0.25, rootMargin: '-80px 0px -50% 0px' });

  sections.forEach(function (s) { sectionObs.observe(s); });

  /* ---- Mobile menu ---------------------------------------------- */
  var menuBtn = document.getElementById('menuBtn');
  var mob = document.getElementById('mobileMenu');

  menuBtn.addEventListener('click', function () {
    menuBtn.classList.toggle('active');
    mob.classList.toggle('open');
    document.body.style.overflow = mob.classList.contains('open') ? 'hidden' : '';
  });

  mob.querySelectorAll('a').forEach(function (a) {
    a.addEventListener('click', function () {
      menuBtn.classList.remove('active');
      mob.classList.remove('open');
      document.body.style.overflow = '';
    });
  });

  /* ---- Scroll reveal -------------------------------------------- */
  var reveals = document.querySelectorAll('.reveal');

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
    }, { threshold: 0.08, rootMargin: '0px 0px -20px 0px' });

    reveals.forEach(function (el) { revealObs.observe(el); });
  }
  // The first script in the page hides these blocks only while it believes this one is looking after them.
  document.documentElement.setAttribute('data-started', '');

  /* ---- Counter animation ---------------------------------------- */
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
    var duration = 2000;
    var start = null;

    function step(ts) {
      if (!start) start = ts;
      var progress = Math.min((ts - start) / duration, 1);
      var ease = 1 - Math.pow(1 - progress, 3);
      var val = Math.floor(ease * target);
      el.textContent = (target >= 1000 ? val.toLocaleString() : val) + (el.hasAttribute('data-suffix') ? el.getAttribute('data-suffix') : '+');
      if (progress < 1) requestAnimationFrame(step);
      else el.textContent = written;
    }

    requestAnimationFrame(step);
  }

  /* ---- Typing effect for hero name ------------------------------ */
  var heroName = document.getElementById('heroName');
  // The page already shows the name. It is only typed out for a visitor who has not asked for less motion.
  if (heroName && !reduceMotion) {
    var fullText = heroName.textContent;
    heroName.textContent = '';
    heroName.style.visibility = 'visible';
    var charIdx = 0;

    function typeChar() {
      if (charIdx < fullText.length) {
        heroName.textContent += fullText.charAt(charIdx);
        charIdx++;
        setTimeout(typeChar, 70 + Math.random() * 40);
      }
    }

    // Start typing after a small delay
    setTimeout(typeChar, 600);
  }

  /* ---- Smooth scroll -------------------------------------------- */
  document.querySelectorAll('a[href^="#"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var href = this.getAttribute('href');
      if (href === '#') return;
      // A link that opens or closes a panel belongs to the script that owns the panel, such as the reading list.
      if (this.closest('dialog') || this.hasAttribute('data-reading-open')) return;
      var target = document.querySelector(href);
      if (target && target.tagName !== 'DIALOG') {
        e.preventDefault();
        goTo(target, href);
      }
    });
  });

})();
