// Prebuild image variants once per deployment, outside the visitor request path.
import { finishBuild } from './optimize.mjs'
import sharp from 'sharp'
import { createHash } from 'node:crypto'
import { mkdirSync,readFileSync,writeFileSync,existsSync } from 'node:fs'
import { albums } from './gallery/photos.mjs'

const read = file => readFileSync('dist/'+file,'utf8')
const write = (file,value) => writeFileSync('dist/'+file,value)
const pages=['index.html',...['about-us','home-groups','kids-teens','church-retreat','reach-out','explore','gallery'].map(name=>name+'/index.html')]
const events=JSON.parse(read('events.json'))
const site=JSON.parse(readFileSync('site-content.json','utf8'))
const second=site.photos.home2.src
const {categories,pictures}=albums(site.gallery)
const escape=text=>text.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const sources=new Set()
sources.add('/explore/places.webp')
sources.add(second)
for(const event of events) if(event.image && existsSync('dist'+event.image)) sources.add(event.image)
const tagPattern=/<img\b[^>]*?\ssrc="\/?([\w./-]+\.(?:webp|png|avif|jpe?g))"[^>]*>/gi
for(const page of pages){
  for(const [,path] of read(page).matchAll(tagPattern)) if(!path.startsWith('assets/')) sources.add('/'+path)
}
mkdirSync('dist/responsive',{recursive:true})
const variants=new Map()
async function optimise(src){
  const bytes=readFileSync('dist'+src)
  const image=sharp(bytes)
  const meta=await image.metadata()
  const {width,height}=meta.autoOrient || meta
  const sizes=[]
  for(const w of [360,480,640,840,1080,1440,1920].filter(w=>w<width*.92).concat(width)){
    let url=src
    if(w<width || !['webp','avif'].includes(meta.format)){
      const buffer=await image.clone().rotate().resize({width:w,withoutEnlargement:true}).webp({quality:88,effort:4,smartSubsample:true}).toBuffer()
      if(buffer.length<bytes.length){
        url='/responsive/'+createHash('sha256').update(buffer).digest('hex').slice(0,20)+'-'+w+'.webp'
        write(url.slice(1),buffer)
      }else if(w!==width) continue
    }
    sizes.push({url,w})
  }
  variants.set(src,{sizes,width,height,srcset:sizes.map(({url,w})=>url+' '+w+'w').join(', ')})
}
const queue=[...sources]
await Promise.all([1,2,3].map(async()=>{while(queue.length) await optimise(queue.pop())}))

// Make the same center crop as the grid's object-fit:cover. Originals stay intact.
async function thumbnails(src){
  const image=sharp('dist'+src)
  const meta=await image.metadata()
  const {width,height}=meta.autoOrient || meta
  const max=Math.min(1280,width,Math.max(1,Math.floor(height*4/3)))
  const set=[]
  for(const w of [240,400,640,960].filter(n=>n<max*.9).concat(max)){
    const bytes=await image.clone().rotate().resize(w,Math.round(w*.75))
      .webp({quality:88,smartSubsample:true}).toBuffer()
    set.push(asset(bytes,'webp')+' '+w+'w')
  }
  return set.join(', ')
}
function asset(bytes,ext){
  const hash=createHash('sha256').update(bytes).digest('hex').slice(0,24)
  const file='responsive/'+hash+'.'+ext
  write(file,bytes)
  return '/'+file
}
const pending=[...pictures]
await Promise.all([1,2,3].map(async()=>{
  while(pending.length){
    const item=pending.pop()
    item.set=await thumbnails('/'+item.path)
  }
}))

function gallery(){
  const labels=site.pages.gallery['Gallery controls']
  const limit=12
  const sizes='(max-width:700px) 44vw, 29vw'
  const index={}
  const tabs=Object.entries({all:labels['All photos tab'],...categories}).map(([id,label])=>{
    const items=id==='all'?pictures:pictures.filter(p=>p.groups.includes(id))
    const pages=[]
    for(let start=0;start<items.length;start+=limit){
      const batch=items.slice(start,start+limit).map(({path,alt,set})=>({src:'/'+path,alt,set}))
      // The first All Photos batch is already in the initial markup.
      pages.push(id==='all' && start===0 ? null : asset(JSON.stringify(batch),'json'))
    }
    index[id]={count:items.length,pages}
    return `<button type="button" role="tab" id="tab-${id}" data-filter="${id}" aria-controls="photos" aria-selected="${id==='all'}" tabindex="${id==='all'?0:-1}">${escape(label)}</button>`
  }).join('\n')
  function link({groups,path,alt:description,set},staticOnly=false){
    const alt=escape(description)
    const fallback=set.split(' ')[0]
    const source=staticOnly ? `src="${fallback}" srcset="${set}"` : `data-set="${set}"`
    return `<a href="/${path}" data-category="${groups.join(' ')}" aria-label="Enlarge photo — ${alt}"><img alt="${alt}" width="4" height="3" loading="lazy" decoding="async" sizes="${sizes}" ${source}></a>`
  }
  // Keep all photos accessible without JavaScript, outside the paginated page.
  write('gallery/static.html',`<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
    <title>${escape(site.pages.gallery['Search and sharing']['Browser title'])}</title><link rel="stylesheet" href="/style.css">
    <main><a href="/gallery/">${escape(labels['Back link'])}</a><div id="photos">${pictures.map(item=>link(item,true)).join('')}</div></main></html>`)
  return `<div class="album-tabs" role="tablist" aria-label="Photo categories" hidden>${tabs}</div>
    <script type="application/json" id="album-index">${JSON.stringify({limit,sizes,index,labels}).replaceAll('<','\\u003c')}</script>
    <div id="photos" role="tabpanel" aria-labelledby="tab-all">${pictures.slice(0,limit).map(item=>link(item)).join('\n')}</div>
    <div class="album-controls"><p role="status" id="album-status"></p>
    <button id="album-more" hidden type="button" aria-controls="photos">${escape(labels['Load button'])}</button>
    <noscript><a href="/gallery/static.html">${escape(labels['View all link'])}</a></noscript></div>`
}
for(const page of pages){
  let first=true
  let html=read(page).replace(tagPattern,(tag,path)=>{
    const photo=variants.get('/'+path)
    if(!photo) return tag
    const sizes=tag.match(/ sizes="([^"]+)"/)?.[1] ||
      (tag.includes('data-static')?'(max-width:760px) 230vw, 106vw':
       tag.includes('place-photo')?'(max-width:760px) 90vw, 45vw':'100vw')
    let attrs=' sizes="'+sizes+'" srcset="'+photo.srcset+'"'
    attrs+=' width="'+photo.width+'" height="'+photo.height+'"'
    if(first && !tag.includes('loading="lazy"') && !tag.includes('fetchpriority=')) attrs+=' fetchpriority="high"'
    if(!first && !tag.includes('loading=') && !tag.includes('fetchpriority=')) attrs+=' loading="lazy"'
    first=false
    if(tag.includes('data-second=')) attrs+=' data-alternate="'+variants.get(second).srcset+'"'
    if(!tag.includes('decoding=')) attrs+=' decoding="async"'
    return tag.replace(/\s+(?:sizes|srcset|width|height)="[^"]*"/g,'').replace('<img','<img'+attrs)
  })
  if(page==='gallery/index.html') html=html.replace('<!-- album -->',gallery)
  write(page,html)
}
for(const event of events) if(variants.has(event.image)) event.srcset=variants.get(event.image).srcset
write('events.json',JSON.stringify(events))
function background(src,width){
  const list=variants.get(src).sizes
  return (list.find(item=>item.w>=width)||list.at(-1)).url
}
for(const file of ['style.css','explore/guide.css']){
  write(file,read(file).replace(/\/\.netlify\/images\?url=([^&]+)&w=(\d+)&fm=webp&q=\d+/g,(_,src,w)=>background(src,Number(w))))
}

finishBuild(pages,variants,pictures)
