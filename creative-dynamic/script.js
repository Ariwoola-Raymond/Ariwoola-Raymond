/* ===================================================================
   RAYMOND ARIWOOLA — Creative & Dynamic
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
  const html = document.documentElement;
  const themeToggle = document.getElementById('themeToggle');
  const themePalette = document.getElementById('themePalette');
  const swatches = document.querySelectorAll('[data-set-theme]');

  // Load saved theme
  var savedTheme = recall('ra-theme');
  if (!savedTheme || !document.querySelector('[data-set-theme="' + savedTheme + '"]')) savedTheme = 'dark';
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
      keep('ra-theme', theme);
      updateActiveSwatch(theme);
      themePalette.classList.remove('open');
    });
  });

  // Close palette on outside click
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

  /* ----- Navigation Scroll Effect ----- */
  var nav = document.getElementById('nav');
  var backToTop = document.getElementById('backToTop');
  var lastScroll = 0;

  window.addEventListener('scroll', function () {
    var scrollY = window.scrollY;

    // Nav background
    if (scrollY > 50) {
      nav.classList.add('nav--scrolled');
    } else {
      nav.classList.remove('nav--scrolled');
    }

    // Back to top button
    if (scrollY > 600) {
      backToTop.classList.add('visible');
    } else {
      backToTop.classList.remove('visible');
    }

    lastScroll = scrollY;
  }, { passive: true });

  backToTop.addEventListener('click', function () {
    window.scrollTo({ top: 0, behavior: glide });
    // The keyboard goes up with the page. This button comes last in the page's order, so without this the
    // next press of Tab would carry on from the foot of the page, and Shift+Tab would scroll back down to it.
    if (!nav.hasAttribute('tabindex')) nav.setAttribute('tabindex', '-1');
    nav.focus({ preventScroll: true });
  });

  /* ----- Active Nav Link Highlighting ----- */
  var sections = document.querySelectorAll('section[id]');
  var navLinks = document.querySelectorAll('.nav__links a');

  var sectionObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        var id = entry.target.getAttribute('id');
        navLinks.forEach(function (link) {
          link.classList.toggle('active', link.getAttribute('href') === '#' + id);
        });
      }
    });
  }, { threshold: 0.3, rootMargin: '-80px 0px -50% 0px' });

  sections.forEach(function (section) {
    sectionObserver.observe(section);
  });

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

  /* ----- Typing Effect -----
     The title is the one from the content file, which the page already shows. It is typed out once and then
     stands still: words that keep changing for ever give a reader no way to stop them. A reader who has asked
     for less motion simply sees it. */
  var typingEl = document.getElementById('typingText');
  var typedLine = typingEl ? typingEl.parentNode : null;
  if (typingEl && !reduceMotion) {
    var title = typingEl.textContent;
    var typed = 0;
    typingEl.textContent = '';
    (function typeNext() {
      typed += 1;
      typingEl.textContent = title.substring(0, typed);
      if (typed < title.length) setTimeout(typeNext, 55);
      else typedLine.classList.add('is-typed');
    }());
  } else if (typedLine) {
    typedLine.classList.add('is-typed');
  }

  /* ----- Scroll Reveal ----- */
  var revealElements = document.querySelectorAll('.reveal, .reveal--left, .reveal--right, .reveal--scale');

  if (reduceMotion || !('IntersectionObserver' in window)) {
    revealElements.forEach(function (el) { el.classList.add('revealed'); });
  } else {
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('revealed');
          revealObserver.unobserve(entry.target);
        }
      });
    }, {
      threshold: 0.1,
      rootMargin: '0px 0px -40px 0px'
    });

    revealElements.forEach(function (el) {
      revealObserver.observe(el);
    });
  }
  // The first script in the page hides these blocks only while it believes this one is looking after them.
  document.documentElement.setAttribute('data-started', '');

  /* ----- Counter Animation ----- */
  var counters = document.querySelectorAll('[data-count]');

  var counterObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        animateCounter(entry.target);
        counterObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.5 });

  // The page already shows the final figures. They only count up for a visitor who has not asked for less motion.
  if (!reduceMotion) {
    counters.forEach(function (counter) {
      counterObserver.observe(counter);
    });
  }

  function animateCounter(el) {
    var target = parseInt(el.getAttribute('data-count'), 10);
    var written = el.textContent;   // the figure as the content file gives it
    var duration = 2000;
    var startTime = null;

    function step(timestamp) {
      if (!startTime) startTime = timestamp;
      var progress = Math.min((timestamp - startTime) / duration, 1);
      // Ease out cubic
      var eased = 1 - Math.pow(1 - progress, 3);
      var current = Math.floor(eased * target);

      var suffix = (el.hasAttribute('data-suffix') ? el.getAttribute('data-suffix') : '+');
      if (target >= 1000) {
        el.textContent = current.toLocaleString() + suffix;
      } else {
        el.textContent = current + suffix;
      }

      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        el.textContent = written;
      }
    }

    requestAnimationFrame(step);
  }

  /* ----- Smooth scroll for nav links ----- */
  document.querySelectorAll('a[href^="#"]').forEach(function (anchor) {
    anchor.addEventListener('click', function (e) {
      var targetId = this.getAttribute('href');
      if (targetId === '#') return;
      // A link that opens or closes a panel belongs to the script that owns the panel, such as the reading list.
      if (this.closest('dialog') || this.hasAttribute('data-reading-open')) return;
      var target = document.querySelector(targetId);
      if (target && target.tagName !== 'DIALOG') {
        e.preventDefault();
        goTo(target, targetId);
      }
    });
  });

})();
