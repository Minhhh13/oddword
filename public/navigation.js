// Keep tap feedback local to the pressed button. The button surface is animated in CSS.
document.addEventListener('click', (event) => {
  if (!event.detail || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const button = event.target.closest('dialog button:enabled')
  const icon = button?.querySelector('.avatar,svg')
  if (!icon || icon.getAnimations().length) return
  icon.animate([{ scale: '0.92' }, { scale: '1' }], { duration: 160, easing: 'ease-out' })
})
