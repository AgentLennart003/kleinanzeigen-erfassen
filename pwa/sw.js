// The production build supplies this release's complete list of static files.
const assets = __PRECACHE__
const version = __VERSION__
const scope = self.registration.scope
const cachePrefix = 'anzeigenerfassung|' + scope + '|'
const cacheName = cachePrefix + version
const shell = new URL('index.html', scope).href
const urls = new Set(assets.map((path) => new URL(path, scope).href))

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) =>
    cache.addAll([...urls].map((url) => new Request(url, { cache: 'reload' }))),
  ))
  // The next release takes over after the previous release's windows are closed.
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const obsolete = (await caches.keys()).filter((key) =>
      key.startsWith(cachePrefix) && key !== cacheName,
    )
    await Promise.all(obsolete.map((key) => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  const location = url.origin + url.pathname
  const atAppEntry = request.mode === 'navigate' && (location === scope || location === shell)
  const key = atAppEntry ? shell : url.href
  if (!urls.has(key)) return

  event.respondWith((async () => {
    const cache = await caches.open(cacheName)
    return (await cache.match(key)) || fetch(request)
  })())
})
