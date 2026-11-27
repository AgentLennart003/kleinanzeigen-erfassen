import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { newArticle } from '../src/data'
import { createExport } from '../src/export'

describe('ZIP-Export', () => {
  it('exportiert eindeutige sichere Ordner, Metadaten und die Originalbytes der Medien', async () => {
    const bytes = Uint8Array.from({ length: 512 * 1024 + 3 }, (_, index) => index % 251)
    const first = {
      ...newArticle(),
      title: '../Schränkchen: Weiß?',
      revision: 2,
      photos: [new Blob([bytes], { type: 'image/jpeg' }), new Blob(['P'], { type: 'image/png' })],
      audio: new Blob(['Sprache'], { type: 'audio/mp4;codecs=mp4a.40.2' }),
    }
    const second = { ...newArticle(), title: first.title, revision: 1 }
    const { file, refs } = await createExport([first, second])
    expect(refs).toEqual([{ id: first.id, revision: 2 }, { id: second.id, revision: 1 }])
    expect(file.name).toMatch(/^Anzeigenerfassung-.*\.zip$/)
    expect(file.type).toBe('application/zip')
    const archive = unzipSync(new Uint8Array(await file.arrayBuffer()))
    const paths = Object.keys(archive)
    expect(paths).toHaveLength(5)
    const manifests = paths.filter((path) => path.endsWith('/artikel.json')).sort()
    expect(manifests).toHaveLength(2)
    const [one, two] = manifests.map((path) => JSON.parse(strFromU8(archive[path])))
    expect(one).toEqual({
      id: first.id,
      arbeitstitel: first.title,
      erstellungsdatum: first.createdAt,
      fotos: ['foto-01.jpg', 'foto-02.png'],
      sprachaufnahme: 'sprachaufnahme.m4a',
    })
    expect(two).toMatchObject({ id: second.id, fotos: [], sprachaufnahme: null })
    expect(paths.every((path) => path.split('/').length === 2 && !/[<>:"\\|?*]/.test(path))).toBe(true)
    const folder = manifests[0].split('/')[0] + '/'
    expect(Buffer.from(archive[folder + one.fotos[0]]).equals(Buffer.from(bytes))).toBe(true)
    expect(strFromU8(archive[folder + one.fotos[1]])).toBe('P')
    expect(strFromU8(archive[folder + one.sprachaufnahme])).toBe('Sprache')
  })

  it('bindet Version, Arbeitstitel und Fotos beim Start des Exports', async () => {
    const article = {
      ...newArticle(), title: 'Vorher', revision: 1,
      photos: [new Blob(['a'], { type: 'image/jpeg' })],
    }
    const work = createExport([article])
    article.title = 'Nachher'
    article.revision = 2
    article.photos.push(new Blob(['b'], { type: 'image/jpeg' }))
    const { file, refs } = await work
    const archive = unzipSync(new Uint8Array(await file.arrayBuffer()))
    expect(refs[0].revision).toBe(1)
    expect(Object.keys(archive)).toHaveLength(2)
    expect(JSON.parse(strFromU8(archive['0001_Vorher/artikel.json'])).arbeitstitel).toBe('Vorher')
  })

  it('erkennt leere Sammlungen', async () => {
    await expect(createExport([])).rejects.toThrow('keine Artikel')
  })
})
