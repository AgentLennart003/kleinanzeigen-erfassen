// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import App from '../src/App'
import { getArticle, listArticleSummaries } from '../src/data'

vi.mock('../src/data', async importOriginal => ({
  ...await importOriginal<typeof import('../src/data')>(),
  listArticleSummaries: vi.fn(), getArticle: vi.fn(),
}))
vi.mock('../src/offline', () => ({ registerOffline: vi.fn(async () => true) }))

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  Object.assign(HTMLDialogElement.prototype, { showModal: vi.fn(), close: vi.fn() })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})
it('zeigt Erstellen, Artikelzahl, Export und reine Arbeitstitel in der gewünschten Reihenfolge', async () => {
  vi.mocked(listArticleSummaries).mockResolvedValue([{ id: 'a', title: 'Regal' }, { id: 'b', title: 'Lampe' }])
  await act(async () => root.render(<App/>))
  const texts = [...host.querySelector('main')!.children].map(element => element.textContent)
  expect(texts).toEqual(['Anzeige erstellen', '2 erfasste Artikel', 'Anzeigen exportieren', 'RegalLampe'])
  expect(getArticle).not.toHaveBeenCalled()
  const items = host.querySelectorAll<HTMLButtonElement>('li button')
  expect([...items].map(item => item.textContent)).toEqual(['Regal', 'Lampe'])
  await act(async () => items[1].click())
  expect(getArticle).toHaveBeenCalledWith('b')
})

it('deaktiviert leeren Export und öffnet die Anleitung über das Infosymbol', async () => {
  vi.mocked(listArticleSummaries).mockResolvedValue([])
  await act(async () => root.render(<App/>))
  expect(host.querySelector<HTMLButtonElement>('.export-button')!.disabled).toBe(true)
  expect(host.querySelector('dialog')).toBeNull()
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Kurzanleitung öffnen"]')!.click())
  const guide = host.querySelector('dialog')!
  expect(guide.textContent).toContain('OneDrive')
  expect(guide.textContent).toContain('Codex')
  expect(guide.textContent).toContain('Safari')
})
