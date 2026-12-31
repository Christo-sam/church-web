// Only public assets go to the CDN. The function serves the editor and its data.
import { createHash } from "node:crypto"
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
mkdirSync('dist', { recursive: true })
const privateFiles = new Set(['admin','netlify','dist','site-content.json','events.json','node_modules','package.json','package-lock.json'])
for (const name of readdirSync('.')) {
  if (name.startsWith('.') || privateFiles.has(name) || /\.(mjs|toml|md)$/.test(name)) continue
  cpSync(name, 'dist/'+name, {recursive:true})
}
const events = JSON.parse(readFileSync('events.json','utf8'))
writeFileSync('dist/events.json', JSON.stringify(events.filter(event => event.visible)))

// Let the editor match a selected file without downloading every existing photo.
const imageIndex = {}
for (const dir of ['.', 'photos', 'kids-teens']) {
  for (const name of readdirSync(dir)) {
    if (!/^[\w-]+\.(png|jpe?g|webp|avif)$/i.test(name)) continue
    const path = (dir === '.' ? '' : dir + '/') + name
    const hash = createHash('sha256').update(readFileSync(path)).digest('hex')
    imageIndex[hash] ??= []
    imageIndex[hash].push('/' + path)
  }
}
writeFileSync('admin/photo-index.json', JSON.stringify(imageIndex))
