/* ==========================================================================
   Shared motion constants
   --------------------------------------------------------------------------
   Mirror the CSS tokens in style.css (:root) for JS-driven transitions
   (gallery view tweens, mini-bay WAAPI ghosts / FLIPs, route cleanup).
   See docs/motion.md before adding a new duration or easing curve.
   ========================================================================== */

export const MOTION = Object.freeze({
  press: 120,
  fast: 160,
  standard: 220,
  emphasis: 260,
  indicator: 420,
  routeOut: 170,
  routeIn: 260,
  stagger: 30,
  staggerList: 55,
  easeFast: 'ease-out',
  easeStandard: 'cubic-bezier(0.22, 0.8, 0.2, 1)',
  easeEmphasis: 'cubic-bezier(0.4, 0, 0.2, 1)'
});
