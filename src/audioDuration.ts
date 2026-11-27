function usableDuration(seconds: number) {
  return Number.isFinite(seconds) && seconds > 0
}

export function formatDuration(seconds: number) {
  const rounded = seconds > 0 ? Math.max(1, Math.round(seconds)) : 0
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')}`
}

// The first app version stored the audio file without a duration. Read its
// metadata first; some MediaRecorder containers only expose a duration when decoded.
export async function readAudioDuration(blob: Blob, signal: AbortSignal): Promise<number | null> {
  if (signal.aborted) return null
  const audio = new Audio()
  const url = URL.createObjectURL(blob)
  let duration: number | null
  try {
    duration = await new Promise<number | null>(resolve => {
      const finish = () => {
        clearTimeout(timer)
        audio.onloadedmetadata = null
        audio.onerror = null
        signal.removeEventListener('abort', finish)
        resolve(usableDuration(audio.duration) ? audio.duration : null)
      }
      const timer = window.setTimeout(finish, 2500)
      signal.addEventListener('abort', finish, { once: true })
      audio.onloadedmetadata = finish
      audio.onerror = finish
      audio.preload = 'metadata'
      audio.src = url
    })
  } finally {
    audio.removeAttribute('src')
    URL.revokeObjectURL(url)
  }
  if (signal.aborted) return null
  if (duration !== null) return duration
  if (typeof OfflineAudioContext === 'undefined') return null
  try {
    const bytes = await blob.arrayBuffer()
    if (signal.aborted) return null
    const decoded = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(bytes)
    return usableDuration(decoded.duration) ? decoded.duration : null
  } catch {
    return null
  }
}
