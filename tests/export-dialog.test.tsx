// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ExportDialog from '../src/ExportDialog'
import { deleteExportedArticles, listArticles } from '../src/data'
import { createExport } from '../src/export'

vi.mock('../src/data', () => ({ deleteExportedArticles: vi.fn(), listArticles: vi.fn() }))
vi.mock('../src/export', () => ({ createExport: vi.fn() }))

const refs = [{ id: 'artikel-a', revision: 2 }]
const file = new File(['ZIP'], 'Sammlung.zip', { type: 'application/zip' })
let host: HTMLDivElement
let root: Root
let share: ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:export', revokeObjectURL: vi.fn() })
  share = vi.fn()
  vi.stubGlobal('navigator', { canShare: () => true, share })
  Object.assign(HTMLDialogElement.prototype, { showModal: vi.fn(), close: vi.fn() })
  vi.mocked(listArticles).mockResolvedValue([])
  vi.mocked(createExport).mockResolvedValue({ file, refs })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

async function open() {
  const onClose = vi.fn()
  const onCleaned = vi.fn()
  await act(async () => root.render(<ExportDialog onClose={onClose} onCleaned={onCleaned} />))
  return { onCleaned, onClose }
}
function button(label: string) {
  const match = [...host.querySelectorAll('button')].find(item => item.textContent?.trim() === label)
  if (!match) throw new Error('Schaltfläche fehlt: ' + label)
  return match
}
async function download() {
  const anchor = host.querySelector('a[download]')!
  anchor.addEventListener('click', event => event.preventDefault(), { once: true })
  await act(async () => (anchor as HTMLAnchorElement).click())
}

it('bietet den ZIP-Download auch bei verfügbarer Dateifreigabe als erste Aktion an', async () => {
  await open()
  const actions = host.querySelector('.dialog-actions')!
  expect(actions.firstElementChild?.getAttribute('download')).toBe(file.name)
  expect(actions.firstElementChild?.classList.contains('primary')).toBe(true)
  expect(button('ZIP teilen').classList.contains('secondary')).toBe(true)
})

it('öffnet nach abgebrochenem Teilen keine Löschbestätigung', async () => {
  share.mockRejectedValue(new DOMException('Abgebrochen', 'AbortError'))
  await open()
  await act(async () => button('ZIP teilen').click())
  expect(share).toHaveBeenCalledWith({ files: [file] })
  expect(host.querySelector('[type=checkbox]')).toBeNull()
  expect(host.querySelector('a[download]')?.getAttribute('download')).toBe(file.name)
  expect(deleteExportedArticles).not.toHaveBeenCalled()
})

it('behält alle Artikel, wenn der Nutzer nach dem Download schließt', async () => {
  vi.stubGlobal('navigator', {})
  const { onClose } = await open()
  await download()
  expect(button('Exportierte Artikel löschen').disabled).toBe(true)
  await act(async () => button('Artikel behalten').click())
  expect(onClose).toHaveBeenCalledOnce()
  expect(deleteExportedArticles).not.toHaveBeenCalled()
})

it('löscht ausschließlich die exportierten Versionen nach expliziter Bestätigung', async () => {
  share.mockResolvedValue(undefined)
  vi.mocked(deleteExportedArticles).mockResolvedValue(1)
  const { onCleaned } = await open()
  await act(async () => button('ZIP teilen').click())
  const remove = button('Exportierte Artikel löschen')
  expect(remove.disabled).toBe(true)
  await act(async () => host.querySelector<HTMLInputElement>('[type=checkbox]')!.click())
  expect(deleteExportedArticles).not.toHaveBeenCalled()
  await act(async () => remove.click())
  expect(deleteExportedArticles).toHaveBeenCalledWith(refs)
  expect(onCleaned).toHaveBeenCalledWith(1, 1)
})
