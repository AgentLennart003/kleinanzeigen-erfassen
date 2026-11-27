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
      notes: 'Maße & Zubehör\nhttps://example.org/modell?a=1&b=2\nhttps://example.org/zubehör',
      revision: 2,
      photos: [new Blob([bytes], { type: 'image/jpeg' }), new Blob(['P'], { type: 'image/png' })],
      recordings: [
        { id: '1', blob: new Blob(['Sprache'], { type: 'audio/mp4;codecs=mp4a.40.2' }), durationSeconds: null },
        { id: '2', blob: new Blob(['Mehr'], { type: 'audio/webm;codecs=opus' }), durationSeconds: 8 },
        { id: '3', blob: new Blob(['Letzte'], { type: 'audio/mp4' }), durationSeconds: 2.3 },
      ],
    }
    const second = { ...newArticle(), title: first.title, revision: 1 }
    const { file, refs } = await createExport([first, second])
    expect(refs).toEqual([{ id: first.id, revision: 2 }, { id: second.id, revision: 1 }])
    expect(file.name).toMatch(/^Anzeigenerfassung-.*\.zip$/)
    expect(file.type).toBe('application/zip')
    const archive = unzipSync(new Uint8Array(await file.arrayBuffer()))
    const paths = Object.keys(archive)
    expect(paths).toHaveLength(7)
    const manifests = paths.filter((path) => path.endsWith('/artikel.json')).sort()
    expect(manifests).toHaveLength(2)
    const [one, two] = manifests.map((path) => JSON.parse(strFromU8(archive[path])))
    expect(one).toEqual({
      id: first.id,
      arbeitstitel: first.title,
      notizen: first.notes,
      erstellungsdatum: first.createdAt,
      fotos: ['foto-01.jpg', 'foto-02.png'],
      sprachaufnahmen: ['sprachaufnahme-01.m4a', 'sprachaufnahme-02.webm', 'sprachaufnahme-03.m4a'],
      sprachaufnahme: 'sprachaufnahme-01.m4a',
    })
    expect(two).toMatchObject({ id: second.id, notizen: '', fotos: [], sprachaufnahmen: [], sprachaufnahme: null })
    expect(paths.every((path) => path.split('/').length === 2 && !/[<>:"\\|?*]/.test(path))).toBe(true)
    const folder = manifests[0].split('/')[0] + '/'
    expect(Buffer.from(archive[folder + one.fotos[0]]).equals(Buffer.from(bytes))).toBe(true)
    expect(strFromU8(archive[folder + one.fotos[1]])).toBe('P')
    expect(strFromU8(archive[folder + one.sprachaufnahme])).toBe('Sprache')
    expect(one.sprachaufnahmen.map((fileName: string) => strFromU8(archive[folder + fileName])))
      .toEqual(['Sprache', 'Mehr', 'Letzte'])
  })

  it('bindet Version, Arbeitstitel, Fotos und die Sprachaufnahmen beim Start des Exports', async () => {
    const article = {
      ...newArticle(), title: 'Vorher', revision: 1,
      photos: [new Blob(['a'], { type: 'image/jpeg' })],
      recordings: [{ id: 'clip', blob: new Blob(['ton'], { type: 'audio/mp4' }), durationSeconds: 2.5 }],
    }
    const work = createExport([article])
    article.title = 'Nachher'
    article.revision = 2
    article.photos.push(new Blob(['b'], { type: 'image/jpeg' }))
    article.recordings[0].blob = new Blob(['ersetzt'], { type: 'audio/mp4' })
    article.recordings.length = 0
    const { file, refs } = await work
    const archive = unzipSync(new Uint8Array(await file.arrayBuffer()))
    expect(refs[0].revision).toBe(1)
    expect(Object.keys(archive)).toHaveLength(3)
    expect(strFromU8(archive['0001_Vorher/sprachaufnahme-01.m4a'])).toBe('ton')
    expect(JSON.parse(strFromU8(archive['0001_Vorher/artikel.json'])).arbeitstitel).toBe('Vorher')
  })

  it('erkennt leere Sammlungen', async () => {
    await expect(createExport([])).rejects.toThrow('keine Artikel')
  })
})
