/* ============================================================
   Reading list — shared by every theme
   Pair with /assets/reading.css

   1. The shelf's book covers come from Open Library. They are
      only fetched once the shelf is near the screen: until then
      the stylesheet holds them back and the drawn covers show.
   2. "View the full collection" opens the whole list as a dialog.

   The page works without this script: the drawn covers stay,
   and the same link opens the list in place (see .rd-all:target
   in the stylesheet).
   ============================================================ */
(() => {
  'use strict';
  if (window.__readingLoaded) return;
  window.__readingLoaded = true;

  /* ----- 1. Covers wait until the shelf is near the screen ----- */
  function watchShelves() {
    const shelves = document.querySelectorAll('[data-reading-shelf]');
    if (!shelves.length) return;
    const show = (shelf) => shelf.classList.add('is-near');
    if (!('IntersectionObserver' in window)) { shelves.forEach(show); return; }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        show(entry.target);
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '900px 0px' });
    shelves.forEach((shelf) => observer.observe(shelf));
  }

  /* ----- 2. The full collection as a dialog ----- */
  function wireCollection() {
    const dialog = document.getElementById('reading-all');
    if (!dialog || typeof dialog.showModal !== 'function') return;   // the in-place fallback keeps working
    const body = dialog.querySelector('.rd-all__body');
    let opener = null;

    // A link that acts as a button once this script is in charge.
    const asButton = (el, onPress) => {
      el.setAttribute('role', 'button');
      el.addEventListener('click', (e) => { e.preventDefault(); onPress(el); });
      el.addEventListener('keydown', (e) => {
        if (e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); onPress(el); }
      });
    };

    const open = (from) => {
      if (dialog.open) return;
      opener = from || null;
      dialog.showModal();
      if (body) body.scrollTop = 0;
    };
    const close = () => { if (dialog.open) dialog.close(); };

    document.documentElement.classList.add('rd-js');
    document.querySelectorAll('[data-reading-open]').forEach((el) => {
      el.setAttribute('aria-haspopup', 'dialog');
      asButton(el, open);
    });
    dialog.querySelectorAll('[data-reading-close]').forEach((el) => asButton(el, close));

    // A click on the dimmed area around the panel closes it.
    dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });
    dialog.addEventListener('close', () => {
      if (opener && typeof opener.focus === 'function') opener.focus({ preventScroll: true });
      opener = null;
    });
    // Keep the projects launcher shortcut (Shift + P) from opening underneath.
    dialog.addEventListener('keydown', (e) => {
      if (e.shiftKey && (e.key === 'P' || e.key === 'p')) e.stopPropagation();
    });

    // A page opened straight at #reading-all shows the list as the dialog too.
    if (window.location.hash === '#reading-all') open(document.querySelector('[data-reading-open]'));
  }

  function init() {
    watchShelves();
    wireCollection();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
