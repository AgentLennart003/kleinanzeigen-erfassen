import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

async function outputFiles(directory: string, prefix = ''): Promise<string[]> {
  const files: string[] = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relativePath = prefix + entry.name
    if (entry.isDirectory()) {
      files.push(...await outputFiles(join(directory, entry.name), relativePath + '/'))
    } else if (entry.isFile() && relativePath !== 'sw.js' && !entry.name.startsWith('.')) {
      files.push(relativePath)
    }
  }
  return files
}

function offlineShell(): Plugin {
  let projectRoot: string
  return {
    name: 'offline-app-shell',
    apply: 'build',
    configResolved(config) {
      projectRoot = config.root
    },
    async writeBundle(options) {
      if (!options.dir) throw new Error('Das PWA-Ausgabeverzeichnis fehlt.')
      const output = resolve(projectRoot, options.dir)
      const files = (await outputFiles(output)).sort()
      const worker = await readFile(join(projectRoot, 'pwa', 'sw.js'), 'utf8')
      const hash = createHash('sha256').update(worker)
      for (const file of files) {
        hash.update(file).update('\0').update(await readFile(join(output, file))).update('\0')
      }
      const version = hash.digest('hex').slice(0, 20)
      const source = worker.replace('__PRECACHE__', JSON.stringify(files))
        .replace('__VERSION__', JSON.stringify(version))
      await writeFile(join(output, 'sw.js'), source)
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), offlineShell()],
  build: { target: 'safari15.4' },
})
