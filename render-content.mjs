import { navigation } from './navigation.mjs'
// Render editable content in the deployed HTML so visitors need no extra fetch.
import { readFileSync, writeFileSync } from 'node:fs'
const read = path => readFileSync(path,'utf8')
const {photos, meeting, sermons} = JSON.parse(read('site-content.json'))
const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function photo(key) {
  const item = photos[key]
  if (!/^\/(?:[\w-]+\/)*[\w-]+\.(?:jpg|jpeg|webp|png|avif)$/i.test(item.src)) throw Error('Invalid photo: '+key)
  return item
}
const pages = {
  'index.html':['home1','faith','parallax'],
  'reach-out/index.html':['contact'],
  'home-groups/index.html':['groupsBanner','groupsPhoto'],
  'kids-teens/index.html':['kids'],
  'church-retreat/index.html':['retreat']
}
function replace(html, pattern, value) {
  if (!pattern.test(html)) throw Error('Missing content block '+pattern)
  return html.replace(pattern,()=>value)
}
const rows = meeting.rows.map(({time,label})=>{
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw Error('Invalid service time')
  const [hour,min]=time.split(':')
  const display=String(hour%12||12).padStart(2,'0')+':'+min+(hour>=12?' PM':' AM')
  return `<div><dt><time datetime="${time}">${display}</time></dt><dd>${escape(label)}</dd></div>`
})
if (!rows.length || sermons.length!==3) throw Error('Check Sunday schedule and readings')
const readings=sermons.map(({reference,title,body})=>`<details name="sermons">
  <summary><span><small>${escape(reference)}</small>${escape(title)}</span></summary>
  ${body.trim().split(/\n\s*\n/).map(p=>'<p>'+escape(p).replaceAll('\n','<br>')+'</p>').join('\n')}
</details>`)
// Build the shared header into each page before it reaches the browser.
for (const path of [...Object.keys(pages), 'gallery/index.html', 'explore/index.html', 'about-us/index.html']) {
  const page = '/' + path.replace(/index\.html$/, '')
  const header = '<!-- site-navigation -->'
  let html = replace(read(path), /<!-- site-navigation -->(?:\s*<header>[\s\S]*?<\/header>)?/, header + '\n' + navigation(page))
  const keys = pages[path]
  if (!keys) {
    writeFileSync(path, html)
    continue
  }
  let index=0
  html=html.replace(/<main\b[^>]*>[\s\S]*?<\/main>/,main=>main.replace(/<img\b[^>]*\ssrc="[^"]+"[^>]*>/g,tag=>{
    const key=keys[index++]
    const {src,alt}=photo(key)
    const old=tag.match(/\ssrc="([^"]+)"/)[1]
    tag=tag.replaceAll('/'+old.replace(/^\//,''),src).replace(/ src="[^"]+"/,()=>` src="${src}"`).replace(/ alt="[^"]*"/,()=>` alt="${escape(alt)}"`)
    if(key==='home1') {
      const second=photo('home2')
      tag=tag.replace(/ data-second(?:-alt)?="[^"]*"/g,'').replace('>',()=>` data-second="${second.src}" data-second-alt="${escape(second.alt)}">`)
    }
    return tag
  }))
  if(index!==keys.length) throw Error('Photo count changed on '+path)
  html=html.replace(/(<meta property="og:image" content="[^"]*\?url=)[^&"]+/,(_,prefix)=>prefix+photo(keys[0]).src)
  if(path==='index.html'){
    html=html.replace(/("image": "https:\/\/elshaddaichurchofgod.netlify.app)[^"]+/,(_,prefix)=>prefix+photo('home1').src)
    html=replace(html,/<h2 id="meeting-title">[\s\S]*?<\/dl>/,`<h2 id="meeting-title">${escape(meeting.heading)} <em>${escape(meeting.accent)}</em></h2>
  <h3>${escape(meeting.service)}</h3>
  <dl>${rows.join('\n')}</dl>`)
    html=replace(html,/<div class="readings">[\s\S]*?<\/div>/,`<div class="readings">${readings.join('\n')}</div>`)
  }
  writeFileSync(path,html)
}
writeFileSync('style.css',read('style.css').replace(/(\.netlify\/images\?url=)[^&']+(&w=\d+&fm=webp&q=69)/g,(_,prefix,params)=>prefix+photo('home2').src+params))
