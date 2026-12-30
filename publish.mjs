// Only public assets go to the CDN. The function serves the editor and its data.
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
mkdirSync('dist', { recursive: true })
const privateFiles = new Set(['admin','netlify','dist','site-content.json','events.json','node_modules'])
for (const name of readdirSync('.')) {
  if (name.startsWith('.') || privateFiles.has(name) || /\.(mjs|toml|md)$/.test(name)) continue
  cpSync(name, 'dist/'+name, {recursive:true})
}
const events = JSON.parse(readFileSync('events.json','utf8'))
writeFileSync('dist/events.json', JSON.stringify(events.filter(event => event.visible)))
