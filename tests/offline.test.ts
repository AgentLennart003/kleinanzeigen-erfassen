import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, it, vi } from 'vitest'

const source = readFileSync(new URL('../pwa/sw.js', import.meta.url), 'utf8')
const scope = 'https://beispiel.github.io/anzeigen/'
const paths = ['index.html', 'assets/app.js', 'manifest.webmanifest', 'icons/icon-192.png']

function worker() {
  const cacheName = 'anzeigenerfassung|' + scope + '|aktuell'
  const oldCache = 'anzeigenerfassung|' + scope + '|alt'
  const otherProject = 'anzeigenerfassung|https://beispiel.github.io/reisen/|alt'
  const cache = { addAll: vi.fn(), match: vi.fn(async (key: string) => key) }
  const caches = {
    open: vi.fn(async () => cache),
    keys: vi.fn(async () => [cacheName, oldCache, otherProject]),
    delete: vi.fn(),
  }
  type TestEvent = {
    request?: { url: string; mode: string; method: string }
    respondWith?: (response: Promise<string>) => void
    waitUntil?: (completion: Promise<void>) => void
  }
  const events = new Map<string, (event: TestEvent) => void>()
  const clients = { claim: vi.fn() }
  const fetch = vi.fn()
  runInNewContext(source, {
    __PRECACHE__: paths, __VERSION__: 'aktuell', URL, Request, caches, fetch,
    self: { registration: { scope }, clients, addEventListener: events.set.bind(events) },
  })
  function dispatch(name: string, event: TestEvent) {
    events.get(name)!(event)
  }
  function request(url: string, mode: string, method = 'GET') {
    let response: Promise<string> | undefined
    dispatch('fetch', { request: { url, mode, method }, respondWith: (value) => { response = value } })
    return response
  }
  return { dispatch, request, cache, caches, oldCache, clients, fetch }
}

it('installiert alle statischen Dateien relativ zum Pages-Unterverzeichnis', async () => {
  const { dispatch, cache } = worker()
  await new Promise<void>((resolve) => dispatch('install', { waitUntil: resolve }))
  const requests: Request[] = cache.addAll.mock.calls[0][0]
  expect(requests.map(({ url }) => url)).toEqual(paths.map((path) => scope + path))
  expect(requests.every((request) => request.cache === 'reload')).toBe(true)
})

it('startet offline aus dem eigenen Cache und greift nur auf App-Dateien zu', async () => {
  const { request, fetch } = worker()
  expect(await request(scope + '?start=1', 'navigate')).toBe(scope + 'index.html')
  expect(await request(scope + 'assets/app.js', 'cors')).toBe(scope + 'assets/app.js')
  expect(request(scope + 'artikel.json', 'cors')).toBeUndefined()
  expect(request(scope + 'index.html', 'cors', 'POST')).toBeUndefined()
  expect(request('https://example.com/anzeige', 'cors')).toBeUndefined()
  expect(fetch).not.toHaveBeenCalled()
})

it('entfernt beim Update ausschließlich alte Cache-Versionen dieser Installation', async () => {
  const { dispatch, caches, oldCache, clients } = worker()
  await new Promise<void>((resolve) => dispatch('activate', { waitUntil: resolve }))
  expect(caches.delete.mock.calls).toEqual([[oldCache]])
  expect(clients.claim).toHaveBeenCalledOnce()
})
