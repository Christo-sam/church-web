import { navigation } from './navigation.mjs'
// Render editable content in the deployed HTML so visitors need no extra fetch.
import { readFileSync, writeFileSync } from 'node:fs'
const read = path => readFileSync(path,'utf8')
const {photos, meeting, sermons, about, pages:copy} = JSON.parse(read('site-content.json'))
const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function photo(key) {
  const item = photos[key]
  if (!/^\/(?:[\w-]+\/)*[\w-]+\.(?:jpg|jpeg|webp|png|avif)$/i.test(item.src)) throw Error('Invalid photo: '+key)
  return item
}
const pages = {
  'index.html':['home1','faith','parallax','metro'],
  'explore/index.html':['guide0','guide1','guide2','guide3','guide4','guide5'],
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
const icons = {
  cross: '<path d="M31 1h10v18h18v11H41v41H31V30H13V19h18Z"/>',
  person: '<rect x="18" y="1" width="36" height="41" rx="18"/><path d="M22 45Q36 54 50 45Q63 50 68 66Q70 71 62 71H10Q2 71 4 66Q9 50 22 45Z"/>',
  heart: '<path d="M36 66 7 37C-11 18 14 -8 31 12L36 18 41 12C58 -8 83 18 65 37Z"/>'
}
function renderAbout(html) {
  // Keep the founder's draft in the source, but omit it entirely from the
  // public page until the owner explicitly marks the history as ready.
  const showHistory = about.historyPublished === true
  const historyBlock = /<!-- church-history:start -->[\s\S]*?<!-- church-history:end -->/
  if (!showHistory) html = html.replace(historyBlock, '')
  const paragraphs = text => text.trim().split(/\n\s*\n/).map(line => '<p>'+escape(line)+'</p>').join('\n')
  function image(key) {
    const {src,alt} = photo(key)
    const sized = width => '/.netlify/images?url='+src+'&amp;w='+width+'&amp;fm=webp '+width+'w'
    return `<img sizes="(max-width:900px) 80vw, 40vw" srcset="${sized(480)}, ${sized(960)}" src="${src}" alt="${escape(alt)}"${key==='aboutPastor'?' loading="lazy"':''}>`
  }
  const fields = {
    aboutChurch:image('aboutChurch'), aboutPastor:image('aboutPastor'),
    intro:paragraphs(about.intro), mission:paragraphs(about.mission), bio:paragraphs(about.bio),
    visions:about.visions.split('\n').map(item=>item.trim()).filter(Boolean).map(item=>`<li>${escape(item)}</li>`).join(''),
    values:about.values.map(({title,body,icon})=>{
      if (!Object.hasOwn(icons,icon)) throw Error('Unknown About Us icon')
      return `<div><h3>${escape(title)}</h3><p>${escape(body)}</p><svg aria-hidden="true" viewBox="0 0 72 72">${icons[icon]}</svg></div>`
    }).join('\n'),
    links:about.links.map(({text,url})=>{
      if (!/^(?:\/(?![\/\\])|https:\/\/)[^\s]*$/.test(url) || new URL(url,'https://example.org').protocol!=='https:') throw Error('Invalid About Us link')
      return `<a class="under" href="${escape(url)}">${escape(text)}</a>`
    }).join('')
  }
  if (showHistory) {
    // A copied pastor image must not be presented as the founder's photo.
    const hasFounderPhoto = Boolean(photos.aboutFounder?.src) &&
      photos.aboutFounder.src !== photos.aboutPastor?.src
    fields.aboutFounder = hasFounderPhoto ? image('aboutFounder') : ''
    fields.historyCardClass = hasFounderPhoto ? '' : 'history-no-photo'
    fields.founderBio = paragraphs(about.founderBio)
  } else {
    // The hidden first chapter should not leave a gap in visible numbering.
    for (const [key,number] of [['churchLabel','01'],['pastorLabel','02'],['valuesLabel','03']]) {
      fields[key] = escape(about[key]).replace(/^\d+\s*\//,number+' /')
    }
  }
  return html.replace(/(<meta property="og:image" content="[^"]*\?url=)[^&"]+/,(_,prefix)=>prefix+photo('aboutChurch').src)
    .replace(/{{(\w+)}}/g,(_,key)=>fields[key] ?? escape(about[key]))
}

// Build the shared header into each page before it reaches the browser.
for (const path of [...Object.keys(pages), 'gallery/index.html', 'about-us/index.html']) {
  const page = '/' + path.replace(/index\.html$/, '')
  const header = '<!-- site-navigation -->'
  let html = replace(read(path), /<!-- site-navigation -->(?:\s*<header>[\s\S]*?<\/header>)?/, header + '\n' + navigation(page))
  if (page==='/about-us/') html=renderAbout(html)
  else {
    const sections=copy[page==='/'?'home':page.split('/')[1]]
    html=html.replace(/{{([^{}|]+)\|([^{}|]+)}}/g,(_,section,key)=>{
      const text=sections[section][key]
      if (!text?.trim()) throw Error('Missing '+path+' '+section+' '+key)
      if (/^Link destination|^Google Maps link$/.test(key)) {
        if (!/^(?:\/(?!\/)|#[\w-]+|https:\/\/)[^\s\\]*$/.test(text) || new URL(text,'https://elshaddaichurchofgod.in').protocol!=='https:') throw Error('Invalid link in '+section)
      }
      if ((key.endsWith(' URL') || key==='Google Maps link') &&
          (!/^https:\/\/[^\s\\]+$/.test(text) || new URL(text).protocol!=='https:')) throw Error('Invalid '+key)
      if (key==='Playlist ID' && !/^[\w-]+$/.test(text)) throw Error('Invalid playlist ID')
      if (key==='Contact email' && !/^[\w.+-]+@[\w.-]+\.[a-z]+$/i.test(text)) throw Error('Invalid email')
      return escape(text)
    })
  }
  const info=copy.home['Search and sharing']
  html=html.replace(/<meta property="og:site_name" content="[^"]*">/,()=>'<meta property="og:site_name" content="'+escape(info['Church name'])+'">')
  if(page==='/gallery/')html=html.replace(/(<meta property="og:image" content="[^"]*\?url=)[^&"]+/,(_,prefix)=>prefix+photo('galleryShare').src)
  const keys = pages[path]
  if (!keys) {
    writeFileSync(path, html)
    continue
  }
  let index=0
  html=html.replace(/<main\b[^>]*>[\s\S]*?<\/main>/,main=>main.replace(/<img\b[^>]*\ssrc="[^"]+"[^>]*>/g,tag=>{
    if(tag.includes(" data-static ")) return tag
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
  if(page==='/explore/') {
    html=html.replace(/<div class="scene scene-([024])" aria-hidden="true"><\/div>/g,(original,n)=>{
      const key='food'+n
      if(!photos[key].src)return original
      const {src,alt}=photo(key)
      return '<img class="scene place-photo" loading="lazy" src="'+src+'" alt="'+escape(alt)+'">'
    })
  }
  if(path==='index.html'){
    html=html.replace(/(<script type="application\/ld\+json">)([\s\S]*?)<\/script>/,(_,tag,json)=>{
      const schema=JSON.parse(json)
      const church=schema['@graph'].find(item=>item['@id'].endsWith('#church'))
      for(const node of schema['@graph'])node.name=info['Church name']
      church.address.streetAddress=info['Street address']
      church.address.addressLocality=info.City
      church.address.addressRegion=info.State
      church.sameAs=[info['Instagram URL'],info['YouTube URL']]
      church.email=copy['reach-out'].Contact['Contact email']
      church.hasMap=copy.home['Home screen']['Google Maps link']
      return tag+JSON.stringify(schema,null,2).replaceAll('<','\\u003c')+'</script>'
    })
    html=html.replace(/("image": "https:\/\/elshaddaichurchofgod\.in)[^"]+/,(_,prefix)=>prefix+photo('home1').src)
    html=replace(html,/<h2 id="meeting-title">[\s\S]*?<\/dl>/,`<h2 id="meeting-title">${escape(meeting.heading)} <em>${escape(meeting.accent)}</em></h2>
  <h3>${escape(meeting.service)}</h3>
  <dl>${rows.join('\n')}</dl>`)
    html=replace(html,/<div class="readings">[\s\S]*?<\/div>/,`<div class="readings">${readings.join('\n')}</div>`)
  }
  writeFileSync(path,html)
}
writeFileSync('style.css',read('style.css').replace(/(\.netlify\/images\?url=)[^&']+(&w=\d+&fm=webp&q=69)/g,(_,prefix,params)=>prefix+photo('home2').src+params))
