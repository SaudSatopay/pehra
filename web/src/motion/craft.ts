/* The site's motion, loaded only by the site's own pages and never by a farmer's page.
   GSAP draws the chalk pictures as they come into view and ties the score's knots one by one;
   Lenis gives the long page an even, unhurried scroll. Nothing here runs when the reader has
   asked for less motion. */

export type Undo = () => void

function wantsMotion(): boolean {
  if (import.meta.env.MODE === 'test') return false
  if (typeof window === 'undefined' || typeof matchMedia !== 'function') return false
  return !matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Sets the page's motion going under `root`; the returned function takes it all back. */
export async function craft(root: HTMLElement): Promise<Undo> {
  if (!wantsMotion()) return () => {}
  const [{ gsap }, { ScrollTrigger }, { DrawSVGPlugin }, { default: Lenis }] = await Promise.all([
    import('gsap'),
    import('gsap/ScrollTrigger'),
    import('gsap/DrawSVGPlugin'),
    import('lenis'),
    import('lenis/dist/lenis.css'),
  ])
  gsap.registerPlugin(ScrollTrigger, DrawSVGPlugin)

  const lenis = new Lenis({ autoRaf: true, lerp: 0.12 })
  lenis.on('scroll', ScrollTrigger.update)

  const scope = gsap.context(() => {
    // Each chalk drawing is drawn, line by line, when its step scrolls into view.
    for (const step of root.querySelectorAll<HTMLElement>('[data-chalk]')) {
      const lines = step.querySelectorAll('svg path:not([stroke-dasharray]):not(.mandana__dot), svg circle:not(.mandana__fill)')
      if (lines.length === 0) continue
      gsap.from(lines, {
        drawSVG: 0, duration: 1.3, ease: 'power2.inOut', stagger: 0.09,
        scrollTrigger: { trigger: step, start: 'top 82%', once: true },
      })
    }
    // The score's knots are tied one after another, Pehra's row first.
    const knots = root.querySelectorAll('[data-knots] > span')
    if (knots.length > 0) {
      gsap.from(knots, {
        scale: 0, rotate: -90, duration: 0.42, ease: 'back.out(2.2)', stagger: 0.045,
        scrollTrigger: { trigger: root.querySelector('[data-knots]'), start: 'top 85%', once: true },
      })
    }
    // The printed border runs out along the wall like cloth off a roll.
    for (const band of root.querySelectorAll<HTMLElement>('[data-unroll]')) {
      gsap.from(band, {
        clipPath: 'inset(0 100% 0 0)', duration: 1.6, ease: 'power3.out',
        scrollTrigger: { trigger: band, start: 'top 88%', once: true },
      })
    }
  }, root)

  return () => {
    scope.revert()
    lenis.destroy()
  }
}
