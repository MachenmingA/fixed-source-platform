const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export const reveal = {
  mounted(el, binding) {
    if (reducedMotion()) {
      el.classList.add('is-visible')
      return
    }
    el.classList.add('reveal')
    const delay = Number(binding.value?.delay || 0)
    el.style.transitionDelay = `${delay}ms`
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          el.classList.add('is-visible')
          observer.disconnect()
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
    )
    observer.observe(el)
    el.__revealObserver = observer
  },
  unmounted(el) {
    el.__revealObserver?.disconnect()
    delete el.__revealObserver
  }
}

export const spotlight = {
  mounted(el) {
    if (reducedMotion()) return
    el.classList.add('spotlight')
    const move = (event) => {
      const rect = el.getBoundingClientRect()
      el.style.setProperty('--mx', `${event.clientX - rect.left}px`)
      el.style.setProperty('--my', `${event.clientY - rect.top}px`)
    }
    el.addEventListener('pointermove', move)
    el.__spotlightMove = move
  },
  unmounted(el) {
    if (el.__spotlightMove) el.removeEventListener('pointermove', el.__spotlightMove)
    delete el.__spotlightMove
  }
}
