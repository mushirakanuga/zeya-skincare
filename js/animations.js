/**
 * ZEYA SKINCARE — GSAP & ScrollTrigger Editorial Animations
 * Respects prefers-reduced-motion accessibility settings.
 */
(function () {
  'use strict';

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion || typeof window.gsap === 'undefined') {
    return;
  }

  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;

  if (ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
  }

  /* ------------------------------------------------------------------------
     1. Hero Entrance & Floating Bottle Animation
     ------------------------------------------------------------------------ */
  const heroSection = document.querySelector('.hero');
  if (heroSection) {
    const heroItems = heroSection.querySelectorAll('.hero-reveal');
    if (heroItems.length) {
      gsap.from(heroItems, {
        y: 26,
        opacity: 0,
        duration: 0.95,
        stagger: 0.1,
        ease: 'power3.out',
        clearProps: 'transform,opacity'
      });
    }

    const bottleWrap = heroSection.querySelector('.hero__bottle-wrap');
    if (bottleWrap) {
      gsap.from(bottleWrap, {
        y: 36,
        opacity: 0,
        scale: 0.96,
        duration: 1.15,
        delay: 0.2,
        ease: 'power3.out',
        clearProps: 'opacity'
      });

      gsap.to(bottleWrap, {
        y: -14,
        rotation: 0.8,
        duration: 3.6,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut'
      });
    }

    const bottleShadow = heroSection.querySelector('.hero__bottle-shadow');
    if (bottleShadow) {
      gsap.to(bottleShadow, {
        scaleX: 0.88,
        opacity: 0.55,
        duration: 3.6,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut'
      });
    }

    const heroTags = heroSection.querySelectorAll('.hero__pill-tag');
    if (heroTags.length) {
      gsap.from(heroTags, {
        y: 16,
        opacity: 0,
        duration: 0.9,
        delay: 0.55,
        stagger: 0.18,
        ease: 'power2.out',
        clearProps: 'transform,opacity'
      });
    }
  }

  /* ------------------------------------------------------------------------
     2. Inner Page Hero Entrance
     ------------------------------------------------------------------------ */
  const pageHero = document.querySelector('.page-hero');
  if (pageHero) {
    const innerReveals = pageHero.querySelectorAll('.hero-reveal');
    if (innerReveals.length) {
      gsap.from(innerReveals, {
        y: 22,
        opacity: 0,
        duration: 0.85,
        stagger: 0.1,
        ease: 'power3.out',
        clearProps: 'transform,opacity'
      });
    }
  }

  if (!ScrollTrigger) return;

  /* ------------------------------------------------------------------------
     3. Scroll-Triggered Text & Block Reveals
     ------------------------------------------------------------------------ */
  gsap.utils.toArray('.reveal-up').forEach((el) => {
    gsap.from(el, {
      y: 28,
      opacity: 0,
      duration: 0.85,
      ease: 'power3.out',
      clearProps: 'transform,opacity',
      scrollTrigger: {
        trigger: el,
        start: 'top 90%',
        once: true
      }
    });
  });

  /* ------------------------------------------------------------------------
     4. Staggered Card Grids
     ------------------------------------------------------------------------ */
  const staggerContainers = [
    '.products-grid',
    '.ingredients-grid',
    '.science-pillars',
    '.testimonials-grid',
    '.services-grid',
    '.values-grid',
    '.team-grid'
  ];

  staggerContainers.forEach((selector) => {
    document.querySelectorAll(selector).forEach((grid) => {
      const children = Array.from(grid.children);
      if (!children.length) return;

      gsap.from(children, {
        y: 28,
        opacity: 0,
        duration: 0.8,
        stagger: 0.1,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: grid,
          start: 'top 88%',
          once: true
        }
      });
    });
  });

  /* ------------------------------------------------------------------------
     5. Subtle Image Parallax
     ------------------------------------------------------------------------ */
  gsap.utils.toArray('.parallax-media img').forEach((img) => {
    gsap.fromTo(
      img,
      { yPercent: -4 },
      {
        yPercent: 4,
        ease: 'none',
        scrollTrigger: {
          trigger: img.closest('.editorial-frame') || img,
          start: 'top bottom',
          end: 'bottom top',
          scrub: 0.8
        }
      }
    );
  });

  window.addEventListener('load', () => {
    ScrollTrigger.refresh();
  });
})();
