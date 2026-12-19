/* The site's motion, loaded only by the site's own pages and never by a farmer's page.
   One opening: the headline's lines rise into place as the page arrives. After that, motion only
   where it carries something: the night film follows the scroll (src/film), and each drawing of
   how the watch works is drawn line by line as it comes into view. Lenis gives the long page an
   even, unhurried scroll. Nothing here runs when the reader has asked for less motion. */

export type Undo = () => void

function wantsMotion(): boolean {
  if (import.meta.env.MODE === 'test') return false
  if (typeof window === 'undefined' || typeof matchMedia !== 'function') return false
  return !matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Sets the page's motion going under `root`; the returned function takes it all back. */
export async function craft(root: HTMLElement): Promise<Undo> {
  if (!wantsMotion()) return () => {}
  const [{ gsap }, { ScrollTrigger }, { DrawSVGPlugin }, { SplitText }, { default: Lenis }] = await Promise.all([
    import('gsap'),
    import('gsap/ScrollTrigger'),
    import('gsap/DrawSVGPlugin'),
    import('gsap/SplitText'),
    import('lenis'),
    import('lenis/dist/lenis.css'),
  ])
  gsap.registerPlugin(ScrollTrigger, DrawSVGPlugin, SplitText)

  const lenis = new Lenis({ autoRaf: true, lerp: 0.11 })
  lenis.on('scroll', ScrollTrigger.update)

  const splits: { revert(): void }[] = []
  const scope = gsap.context(() => {
    // The opening: the headline rises line by line from behind its own baseline, then the
    // words beneath it and the button settle in. Only while the page is still at its top.
    const title = root.querySelector<HTMLElement>('[data-split]')
    if (title && window.scrollY < 40) {
      const opening = title.parentElement
      const rest = opening ? [...opening.children].filter((el) => el !== title) : []
      gsap.set(rest, { opacity: 0, y: 10 })
      document.fonts.ready.then(() => {
        const split = SplitText.create(title, {
          type: 'lines',
          mask: 'lines',
          linesClass: 'split-line',
          onSplit: (self) =>
            gsap.from(self.lines, { yPercent: 105, duration: 1.15, ease: 'expo.out', stagger: 0.09, delay: 0.1 }),
        })
        splits.push(split)
        gsap.to(rest, { opacity: 1, y: 0, duration: 0.9, ease: 'power3.out', stagger: 0.08, delay: 0.55 })
      })
    }

    // Each drawing of how the watch works is drawn, line by line, when its step scrolls into view.
    for (const step of root.querySelectorAll<HTMLElement>('[data-chalk]')) {
      const lines = step.querySelectorAll('svg path:not([stroke-dasharray]):not(.mandana__dot), svg circle:not(.mandana__fill)')
      if (lines.length === 0) continue
      gsap.from(lines, {
        drawSVG: 0, duration: 1.4, ease: 'power2.inOut', stagger: 0.08,
        scrollTrigger: { trigger: step, start: 'top 85%', once: true },
      })
    }
  }, root)

  return () => {
    for (const split of splits) split.revert()
    scope.revert()
    lenis.destroy()
  }
}
