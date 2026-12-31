import jsQR from './qr-decoder.js'

// Process only a bounded number of pixels, even for large phone photos.
function decoder(limit) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d', { willReadFrequently: true, alpha: false })
  return (source, width, height) => {
    if (!width || !height) return
    const scale = Math.min(1, limit / Math.max(width, height))
    const w = Math.max(1, Math.round(width * scale))
    const h = Math.max(1, Math.round(height * scale))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    context.drawImage(source, 0, 0, w, h)
    return jsQR(context.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' })?.data
  }
}

async function scanFile(file, onText, signal) {
  // A data URL keeps photos local and supports Safari versions without createImageBitmap.
  const image = new Image()
  image.src = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
  if (signal.aborted) return
  await image.decode()
  if (signal.aborted) return
  const text = decoder(1600)(image, image.naturalWidth, image.naturalHeight)
  if (!text) throw new Error('noqr')
  onText(text)
}

export const scanRoomQR = async (source, onText, signal) => {
  if (signal.aborted) return
  if (source instanceof File) return scanFile(source, onText, signal)
  const video = source
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
  })
  const stop = () => {
    for (const track of stream.getTracks()) track.stop()
    if (video.srcObject === stream) video.srcObject = null
  }
  signal.addEventListener('abort', stop, { once: true })
  window.addEventListener('pagehide', stop, { once: true })
  try {
    // Permission may have been granted after the player closed the dialog.
    if (signal.aborted) return
    video.playsInline = true
    video.muted = true
    video.srcObject = stream
    await video.play()
    const decode = decoder(720)
    let previous
    while (!signal.aborted && stream.active) {
      if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        const text = decode(video, video.videoWidth, video.videoHeight)
        if (text && text !== previous && onText(text)) return
        previous = text
      }
      await new Promise((resolve) => setTimeout(resolve, 150))
    }
    if (!signal.aborted) throw new Error('camera')
  } finally {
    signal.removeEventListener('abort', stop)
    window.removeEventListener('pagehide', stop)
    stop()
  }
}
