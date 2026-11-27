// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { formatDuration, readAudioDuration } from '../src/audioDuration'

let player: HTMLAudioElement
const decodeAudioData = vi.fn()

beforeEach(() => {
  vi.resetAllMocks()
  player = document.createElement('audio')
  vi.stubGlobal('Audio', class { constructor() { return player } })
  vi.stubGlobal('URL', { createObjectURL: vi.fn(() => 'blob:aufnahme'), revokeObjectURL: vi.fn() })
  vi.stubGlobal('OfflineAudioContext', class { decodeAudioData = decodeAudioData })
})
afterEach(() => vi.unstubAllGlobals())

function start(seconds: number) {
  const blob = new Blob(['Ton'])
  Object.defineProperty(blob, 'arrayBuffer', { value: async () => new ArrayBuffer(3) })
  Object.defineProperty(player, 'duration', { value: seconds })
  const controller = new AbortController()
  return { work: readAudioDuration(blob, controller.signal), controller }
}

it('liest bekannte Dauern aus den Metadaten und gibt die Objekt-URL frei', async () => {
  const { work } = start(61.9)
  player.dispatchEvent(new Event('loadedmetadata'))
  expect(await work).toBe(61.9)
  expect(formatDuration(61.9)).toBe('1:02')
  expect(decodeAudioData).not.toHaveBeenCalled()
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:aufnahme')
})

it('ermittelt die Dauer von WebM-Dateien mit unendlicher Containerdauer durch Decodieren', async () => {
  decodeAudioData.mockResolvedValue({ duration: 17.3 })
  const { work } = start(Infinity)
  player.dispatchEvent(new Event('loadedmetadata'))
  expect(await work).toBe(17.3)
  expect(decodeAudioData).toHaveBeenCalledOnce()
})

it('meldet bei beschädigten Altdaten eine unbekannte Dauer', async () => {
  decodeAudioData.mockRejectedValue(new Error('Ungültiges Audioformat'))
  const { work } = start(NaN)
  player.dispatchEvent(new Event('error'))
  expect(await work).toBeNull()
})

it('bricht die Metadatenermittlung beim Schließen des Editors ab', async () => {
  const { work, controller } = start(Infinity)
  controller.abort()
  expect(await work).toBeNull()
  expect(decodeAudioData).not.toHaveBeenCalled()
  expect(URL.revokeObjectURL).toHaveBeenCalledOnce()
})
