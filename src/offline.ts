export async function registerOffline(): Promise<boolean> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return false
  const worker = new URL(import.meta.env.BASE_URL + 'sw.js', document.baseURI)
  try {
    const registration = await navigator.serviceWorker.register(worker.href, { updateViaCache: 'none' })
    if (registration.active) return true
    const firstInstall = registration.installing ?? registration.waiting
    if (!firstInstall) return false
    return await new Promise<boolean>((resolve) => {
      const check = () => {
        if (firstInstall.state !== 'activated' && firstInstall.state !== 'redundant') return
        firstInstall.removeEventListener('statechange', check)
        resolve(firstInstall.state === 'activated')
      }
      firstInstall.addEventListener('statechange', check)
      check()
    })
  } catch {
    return false
  }
}
