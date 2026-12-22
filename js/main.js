/**
 * ZEYA SKINCARE — Core Navigation, Drawer, Smooth Scroll & Newsletter Interactions
 */
(function () {
  'use strict';

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------------------
     1. Sticky Header Scroll State
     ------------------------------------------------------------------------ */
  const header = document.querySelector('.site-header');
  if (header) {
    const updateHeader = () => {
      if (window.scrollY > 24) {
        header.classList.add('is-scrolled');
      } else {
        header.classList.remove('is-scrolled');
      }
    };
    updateHeader();
    window.addEventListener('scroll', updateHeader, { passive: true });
  }

  /* ------------------------------------------------------------------------
     2. Mobile Navigation Drawer
     ------------------------------------------------------------------------ */
  const navToggle = document.getElementById('nav-toggle');
  const mobileMenu = document.getElementById('mobile-menu');
  const mobileLinks = document.querySelectorAll('.mobile-menu__link, .mobile-menu__cta');

  function setMenuState(open) {
    if (!navToggle || !mobileMenu) return;
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    mobileMenu.classList.toggle('is-open', open);
    mobileMenu.setAttribute('aria-hidden', String(!open));
    document.body.style.overflow = open ? 'hidden' : '';

    if (open) {
      const firstLink = mobileMenu.querySelector('a, button');
      if (firstLink) {
        setTimeout(() => firstLink.focus(), 120);
      }
    }
  }

  if (navToggle && mobileMenu) {
    navToggle.addEventListener('click', () => {
      const isOpen = navToggle.getAttribute('aria-expanded') === 'true';
      setMenuState(!isOpen);
    });

    mobileLinks.forEach((link) => {
      link.addEventListener('click', () => setMenuState(false));
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && mobileMenu.classList.contains('is-open')) {
        setMenuState(false);
        navToggle.focus();
      }
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 960 && mobileMenu.classList.contains('is-open')) {
        setMenuState(false);
      }
    });
  }

  /* ------------------------------------------------------------------------
     3. Smooth Anchor Scrolling
     ------------------------------------------------------------------------ */
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (event) => {
      const targetId = anchor.getAttribute('href');
      if (!targetId || targetId === '#') return;
      const targetEl = document.querySelector(targetId);
      if (!targetEl) return;

      event.preventDefault();
      const headerOffset = header ? header.offsetHeight + 16 : 90;
      const targetTop = targetEl.getBoundingClientRect().top + window.scrollY - headerOffset;

      window.scrollTo({
        top: Math.max(0, targetTop),
        behavior: prefersReducedMotion ? 'auto' : 'smooth'
      });
    });
  });

  /* ------------------------------------------------------------------------
     4. Newsletter Forms (Home & Shared Footer)
     ------------------------------------------------------------------------ */
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  document.querySelectorAll('[data-newsletter-form]').forEach((form) => {
    const input = form.querySelector('input[type="email"]');
    const feedback = form.querySelector('.form-feedback');

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!input || !feedback) return;

      const email = input.value.trim();
      feedback.classList.remove('form-feedback--error', 'form-feedback--success', 'is-visible');

      if (!email || !emailRegex.test(email)) {
        input.setAttribute('aria-invalid', 'true');
        feedback.textContent = 'Please enter a valid email address to subscribe to our journal.';
        feedback.classList.add('form-feedback--error', 'is-visible');
        input.focus();
        return;
      }

      input.setAttribute('aria-invalid', 'false');
      feedback.textContent =
        'Email format verified for ' +
        email +
        '. Note: this static preview does not transmit subscriptions to an external mailing service.';
      feedback.classList.add('form-feedback--success', 'is-visible');
      form.reset();
    });
  });

  /* ------------------------------------------------------------------------
     5. Dynamic Copyright Year
     ------------------------------------------------------------------------ */
  const yearEls = document.querySelectorAll('[data-current-year]');
  const currentYear = String(new Date().getFullYear());
  yearEls.forEach((el) => {
    el.textContent = currentYear;
  });
})();
