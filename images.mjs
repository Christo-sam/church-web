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
const sources=new Set(pictures.map(({path})=>'/'+path))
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

function gallery(){
  const tabs=Object.entries({all:'All photos',...categories}).map(([id,label])=>
    `<button type="button" role="tab" id="tab-${id}" data-filter="${id}" aria-controls="photos" aria-selected="${id==='all'}" tabindex="${id==='all'?0:-1}">${escape(label)}</button>`).join('\n')
  const links=pictures.map(({groups,path,alt:description})=>{
    const alt=escape(description)
    const category=groups.join(' ')
    const {width,height,srcset}=variants.get('/'+path)
    return `<a href="/${path}" data-category="${category}" aria-label="Enlarge photo — ${alt}"><img alt="${alt}" width="${width}" height="${height}" loading="lazy" decoding="async" sizes="(max-width:700px) 44vw, 29vw" data-set="${srcset}"><noscript><img alt="${alt}" src="/${path}" loading="lazy"></noscript></a>`
  }).join('\n')
  return `<div class="album-tabs" role="tablist" aria-label="Photo categories" hidden>${tabs}</div>
    <div id="photos" role="tabpanel" aria-labelledby="tab-all">${links}<p id="empty-album" hidden>No photos in this album yet.</p></div>`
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

finishBuild(pages,variants)
