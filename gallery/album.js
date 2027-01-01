// Only the selected album and requested batches enter the grid.
const grid=document.querySelector('#photos')
const viewer=document.querySelector('#viewer')
const bar=document.querySelector('.album-tabs')
const tabs=[...bar.querySelectorAll('button')]
const more=document.querySelector('#album-more')
const status=document.querySelector('#album-status')
const motion=matchMedia('(prefers-reduced-motion: no-preference)')
const {limit,sizes,index}=JSON.parse(document.querySelector('#album-index').textContent)
const initial=[...grid.querySelectorAll('a')].map(a=>{
  const image=a.querySelector('img')
  return {src:a.getAttribute('href'),alt:image.alt,set:image.dataset.set}
})
let album,shown,session=0
function batch(state,page){
  const url=state.pages[page]
  if(!url)return Promise.resolve(initial)
  if(!state.cache.has(page)){
    const request=fetch(url).then(response=>{
      if(!response.ok)throw Error('Album unavailable')
      return response.json()
    }).catch(error=>{state.cache.delete(page);throw error})
    state.cache.set(page,request)
  }
  return state.cache.get(page)
}
async function reveal(card,order){
  const image=card.querySelector('img')
  image.srcset=image.dataset.set
  image.src=image.dataset.set.split(' ')[0]
  try{await image.decode()}catch{
    if(!image.naturalWidth && image.complete){
      image.removeAttribute('srcset')
      image.src=card.href
      try{await image.decode()}catch{}
    }
  }
  if(!card.isConnected)return
  card.classList.remove('waiting')
  if(motion.matches && image.animate)image.animate([{opacity:0},{opacity:1}],{
    duration:480,delay:Math.min(order,4)*65,fill:'backwards',easing:'ease-out'
  })
}
const observer='IntersectionObserver' in window?new IntersectionObserver(entries=>{
  let order=0
  for(const entry of entries){
    if(!entry.isIntersecting || !entry.target.isConnected)continue
    observer.unobserve(entry.target)
    reveal(entry.target,order++)
  }
},{rootMargin:'180px 0px'}):null

function cardFor({src,alt,set}){
  const link=document.createElement('a')
  link.href=src
  link.setAttribute('aria-label','Enlarge photo — '+alt)
  const image=new Image(4,3)
  image.alt=alt
  image.loading='lazy'
  image.decoding='async'
  image.sizes=sizes
  image.dataset.set=set
  link.append(image)
  return link
}
async function appendBatch(first=false){
  const state=album
  if(state.loading)return
  state.loading=true
  more.disabled=true
  grid.setAttribute('aria-busy','true')
  status.textContent='Loading photos…'
  try{
    const items=await batch(state,shown/limit)
    if(state!==album)return
    const cards=first && state.initial ? [...grid.children] : items.map(cardFor)
    if(!state.initial || !first)grid.append(...cards)
    cards.forEach((card,i)=>{
      card.dataset.index=shown++
      card.classList.add('waiting')
      if(observer)observer.observe(card)
      else reveal(card,i)
    })
    if(!first)cards[0]?.focus({preventScroll:true})
    more.hidden=shown>=state.count
    more.textContent='Load more photos'
    status.textContent=state.count ? shown+' of '+state.count+' photos' : 'No photos in this album yet.'
  }catch{
    if(state!==album)return
    status.textContent='Could not load photos. Please try again.'
    more.textContent='Retry'
    more.hidden=false
  }finally{
    if(state===album){
      state.loading=false
      more.disabled=false
      grid.removeAttribute('aria-busy')
    }
  }
}
function select(tab){
  const id=tab.dataset.filter
  if(album?.id===id)return
  observer?.disconnect()
  if(album)grid.replaceChildren()
  album={...index[id],id,initial:!album,cache:new Map()}
  shown=0
  more.hidden=true
  tabs.forEach(button=>{
    button.setAttribute('aria-selected',String(button===tab))
    button.tabIndex=button===tab?0:-1
  })
  grid.setAttribute('aria-labelledby',tab.id)
  if(album.count)appendBatch(true)
  else{
    grid.removeAttribute('aria-busy')
    status.textContent='No photos in this album yet.'
  }
}
more.onclick=()=>appendBatch()
tabs.forEach((tab,i)=>{
  tab.onclick=()=>select(tab)
  tab.onkeydown=event=>{
    const actions={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:tabs.length-1}
    if(!Object.hasOwn(actions,event.key))return
    event.preventDefault()
    const next=tabs[(actions[event.key]+tabs.length)%tabs.length]
    next.focus()
    select(next)
  }
})
bar.hidden=false
select(tabs[0])
const stage=viewer.querySelector('.viewer-stage')
let current=0, startX, queue=Promise.resolve()
function counter(){
  viewer.querySelector('span').textContent=(current+1)+' / '+album.count
}
function original(item){
  const image=new Image()
  image.alt=item.alt
  image.src=item.src
  return image
}
function move(step){
  if(album.count<2)return
  const active=session
  queue=queue.then(async()=>{
    if(active!==session)return
    const index=(current+step+album.count)%album.count
    let next
    try{
      const items=await batch(album,Math.floor(index/limit))
      if(active!==session || !viewer.open)return
      next=original(items[index%limit])
      await next.decode()
    }catch{
      if(active===session) viewer.querySelector('span').textContent='Could not load photo'
      return
    }
    if(active!==session || !viewer.open)return
    current=index
    counter()
    await slideBetween(stage,next,step)
  })
}
viewer.onclose=()=>{session++;queue=Promise.resolve();stage.replaceChildren()}
grid.addEventListener('click',event=>{
  const link=event.target.closest('a')
  if(!link)return
  if(event.ctrlKey||event.metaKey||event.shiftKey||!viewer.showModal)return
  event.preventDefault()
  current=Number(link.dataset.index)
  stage.replaceChildren(original({src:link.href,alt:link.querySelector('img').alt}))
  viewer.querySelectorAll('.previous,.next').forEach(button=>button.disabled=album.count<2)
  counter()
  viewer.showModal()
})
viewer.querySelector('.dismiss').onclick=()=>viewer.close()
viewer.querySelector('.previous').onclick=()=>move(-1)
viewer.querySelector('.next').onclick=()=>move(1)
viewer.onkeydown=e=>{
  if(e.key==='ArrowRight')move(1)
  if(e.key==='ArrowLeft')move(-1)
}
stage.ontouchstart=e=>{startX=e.touches.length===1?e.touches[0].clientX:null}
stage.ontouchend=e=>{
  const dx=e.changedTouches[0].clientX-startX
  if(startX!=null&&Math.abs(dx)>50)move(dx<0?1:-1)
  startX=null
}
