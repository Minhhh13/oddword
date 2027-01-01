// Release feedback should survive a synchronous redraw and never hold up a tap.
;(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  document.addEventListener(
    'click',
    (event) => {
      if (still.matches || !event.detail || document.hidden) return
      const button = event.target.closest('button:enabled,a[href],summary')
      if (!button || button.matches('.seat,[data-a=toss],[data-a=spot],[data-a=quirk]')) return
      const frame = button.getBoundingClientRect()
      if (button.closest('dialog')) {
        const item = button.querySelector('.avatar,svg')
        item?.animate([{ scale: '0.84' }, { scale: '1.06', offset: 0.62 }, { scale: '1' }], {
          duration: 220,
          easing: 'ease-out',
        })
        return
      }
      const ring = document.createElement('span')
      const inside =
        event.clientX >= frame.left &&
        event.clientX <= frame.right &&
        event.clientY >= frame.top &&
        event.clientY <= frame.bottom
      const x = inside ? event.clientX : frame.left + frame.width / 2
      const y = inside ? event.clientY : frame.top + frame.height / 2
      ring.className = 'pgTap'
      ring.setAttribute('aria-hidden', 'true')
      ring.style.cssText = `left:${x}px;top:${y}px;color:${getComputedStyle(button).color}`
      document.body.append(ring)
      ring.addEventListener('animationend', () => ring.remove(), { once: true })
      setTimeout(() => ring.remove(), 400)
    },
    true,
  )
})()
