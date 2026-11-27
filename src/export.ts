import { Zip, ZipPassThrough, strToU8 } from 'fflate'
import type { Article, ArticleRef } from './data'

export interface ArticleExport {
  file: File
  refs: ArticleRef[]
}

const extensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/avif': 'avif',
  'audio/mp4': 'm4a',
  'audio/m4a': 'm4a',
  'audio/x-m4a': 'm4a',
  'video/mp4': 'mp4',
  'audio/webm': 'webm',
  'video/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/aac': 'aac',
  'audio/mpeg': 'mp3',
  'audio/3gpp': '3gp',
}

function extension(blob: Blob): string {
  return extensions[blob.type.split(';')[0].trim().toLowerCase()] ?? 'bin'
}

function folderName(title: string, index: number): string {
  const safe = title.normalize('NFC')
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
  // Numeric prefixes distinguish equal titles and bypass Windows device names.
  const shortened = Array.from(safe).slice(0, 50).join('').replace(/[ .]+$/u, '')
  return String(index + 1).padStart(4, '0') + '_' + (shortened || 'Artikel') + '/'
}

const zipLimit = 0xffffffff
const chunkSize = 512 * 1024

async function appendBlob(zip: Zip, path: string, blob: Blob): Promise<void> {
  const entry = new ZipPassThrough(path)
  zip.add(entry)
  for (let offset = 0; offset < blob.size; offset += chunkSize) {
    const bytes = await blob.slice(offset, offset + chunkSize).arrayBuffer()
    entry.push(new Uint8Array(bytes))
  }
  entry.push(new Uint8Array(0), true)
}

export async function createExport(articles: readonly Article[]): Promise<ArticleExport> {
  if (!articles.length) throw new Error('Es sind keine Artikel zum Exportieren vorhanden.')
  const snapshot = articles.map((article) => ({
    ...article, photos: [...article.photos], recordings: article.recordings.map(clip => ({ ...clip })),
  }))
  const refs = snapshot.map(({ id, revision }) => ({ id, revision }))
  const parts: Blob[] = []
  let byteCount = 0
  let entryCount = 0
  const tooLarge = 'Dieses Archiv überschreitet die Größenbegrenzung des ZIP-Formats.'
  for (const article of snapshot) {
    entryCount += 1 + article.photos.length + article.recordings.length
    for (const photo of article.photos) byteCount += photo.size
    for (const clip of article.recordings) byteCount += clip.blob.size
  }
  if (byteCount >= zipLimit || entryCount >= 65535) throw new Error(tooLarge)

  // JPEGs and recordings are already compressed. Store small chunks so even
  // large collections do not require a second contiguous media buffer.
  let archiveSize = 0
  const zip = new Zip((error, chunk) => {
    if (error) throw error
    archiveSize += chunk.length
    if (archiveSize >= zipLimit) throw new Error(tooLarge)
    if (chunk.length) parts.push(new Blob([chunk as BlobPart]))
  })
  for (const [index, article] of snapshot.entries()) {
    const folder = folderName(article.title, index)
    const fotos: string[] = []
    for (const [photoIndex, photo] of article.photos.entries()) {
      const fileName = 'foto-' + String(photoIndex + 1).padStart(2, '0') + '.' + extension(photo)
      await appendBlob(zip, folder + fileName, photo)
      fotos.push(fileName)
    }
    const sprachaufnahmen: string[] = []
    for (const [clipIndex, clip] of article.recordings.entries()) {
      const fileName = 'sprachaufnahme-' + String(clipIndex + 1).padStart(2, '0') + '.' + extension(clip.blob)
      await appendBlob(zip, folder + fileName, clip.blob)
      sprachaufnahmen.push(fileName)
    }
    const manifest = {
      id: article.id,
      arbeitstitel: article.title,
      notizen: article.notes,
      erstellungsdatum: article.createdAt,
      fotos,
      sprachaufnahmen,
      // Preserve the single-file reference for readers of the original format.
      sprachaufnahme: sprachaufnahmen[0] ?? null,
    }
    const metadata = new ZipPassThrough(folder + 'artikel.json')
    zip.add(metadata)
    metadata.push(strToU8(JSON.stringify(manifest, null, 2)), true)
  }
  zip.end()
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const file = new File(parts, 'Anzeigenerfassung-' + stamp + '.zip', { type: 'application/zip' })
  return { file, refs }
}
