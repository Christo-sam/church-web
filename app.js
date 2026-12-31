const q=s=>document.querySelector(s)
const toggle = q('#menu')
const panel = q('#links')
function menu(open) {
  toggle.setAttribute('aria-expanded', String(open))
  toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu')
  document.documentElement.classList.toggle('menu-open', open)
  panel.inert = !open
  for (const el of document.querySelectorAll('body > main, body > footer')) el.inert = open
  if (open) panel.querySelector('.menu-inner').scrollTop = 0
}
toggle.addEventListener('click', () => menu(panel.inert))
q('header').addEventListener('click', event => {
  const link = event.target.closest('a')
  if (!link || panel.inert) return
  menu(false)
  if (link.hash && link.pathname === location.pathname) openMinistry(link.hash)
})
document.addEventListener('keydown', event => {
  if (!panel.inert && event.key === 'Escape') {
    menu(false)
    toggle.focus()
  }
})
window.addEventListener('pageshow', () => { if (!panel.inert) menu(false) })
const family = q('.welcome img.heroImage')
if (family) {
  // Stack both portraits in the same responsive frame so reversing a fade is seamless.
  const frame = document.createElement('div')
  frame.className = family.className
  frame.style.cssText = 'position:relative;overflow:hidden'
  const garden = new Image()
  garden.alt = family.dataset.secondAlt || 'Church friends in the garden'
  garden.setAttribute('aria-hidden','true')
  garden.style.opacity = '0'
  family.replaceWith(frame)
  family.classList.remove('heroImage')
  for (const photo of [family, garden]) {
    Object.assign(photo.style, {position:'absolute',inset:'0',width:'100%',height:'100%',objectFit:'contain'})
    frame.append(photo)
  }
  garden.decoding = 'async'
  garden.fetchPriority = 'low'
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let requested = false
  function showPhoto() {
    if (!garden.naturalWidth) return
    garden.style.transition = reduced.matches ? 'none' : 'opacity 650ms ease-in-out'
    family.style.transition = garden.style.transition
    family.style.opacity = requested ? '0' : '1'
    garden.style.opacity = requested ? '1' : '0'
    family.setAttribute('aria-hidden', String(requested))
    garden.setAttribute('aria-hidden', String(!requested))
    q('#home').classList.toggle('second', requested)
  }
  garden.addEventListener('load', showPhoto)
  document.querySelectorAll('.switch button').forEach(button => {
    button.addEventListener('click', () => {
      requested = !requested
      if (requested && !garden.srcset) {
        garden.fetchPriority = 'high'
        garden.sizes = family.sizes
        const second = family.dataset.second || '/photos/garden.webp'
        garden.srcset = family.dataset.alternate || family.srcset.replaceAll(family.getAttribute('src').replace(/^\/?/, '/'),second)
        garden.src = second
      }
      showPhoto()
    })
  })
}
if (q('.front')) {
  const links = [...document.querySelectorAll('.desktop-nav a, #links a')]
  const sections = [...document.querySelectorAll('main > section')]
  let active = null, pending = false
  function highlight() {
    pending = false
    const marker = q('header').offsetHeight + window.innerHeight * .28
    const index = sections.findLastIndex(section => section.getBoundingClientRect().top <= marker)
    const current = '#' + sections[index]?.id
    if (current === active) return
    links.forEach(link => {
      const target = link.pathname === '/gallery/' ? '#gallery' : link.pathname === '/about-us/' ? '#about' : link.hash
      if (target === current) link.setAttribute('aria-current', 'location')
      else link.removeAttribute('aria-current')
    })
    active = current
  }
  function schedule() {
    if (!pending) requestAnimationFrame(highlight)
    pending = true
  }
  highlight()
  addEventListener('scroll', schedule, {passive:true})
  addEventListener('resize', schedule)
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(schedule)
    sections.forEach(section=>observer.observe(section))
  }

  const list = q('#messages')
  const playlist = new URL(q('.playlist-link').href).searchParams.get('list')
  const format = new Intl.DateTimeFormat('en-IN',{dateStyle:'long',timeZone:'Asia/Kolkata'})
  let previous = '', pendingVideos = false, lastVideoCheck = 0
  async function refreshVideos() {
    if (pendingVideos || Date.now() - lastVideoCheck < 60000) return
    pendingVideos = true
    try {
      const response = await fetch('/.netlify/functions/sermons')
      if (!response.ok) throw Error('Playlist unavailable')
      const videos = await response.json()
      lastVideoCheck = Date.now()
      const signature = JSON.stringify(videos)
      if (!videos.length || signature === previous) return
      const cards = videos.map(({id,title,published,relative})=>{
        const card = q('#sermon-template').content.firstElementChild.cloneNode(true)
        card.href = 'https://www.youtube.com/watch?v=' + id + '&list=' + playlist
        card.querySelector('img').src = 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'
        // Decode the XML entities in the Atom title as plain text.
        const xml = new DOMParser().parseFromString('<title>'+title+'</title>', 'application/xml')
        card.querySelector('strong').textContent = xml.documentElement.textContent
        const date = card.querySelector('time')
        if (published) {
          date.dateTime = published
          date.textContent = "Published " + format.format(new Date(published))
        } else if (relative) date.textContent = relative
        else date.remove()
        return card
      })
      q('#latest-sermon').href = cards[0].href
      list.replaceChildren(...cards)
      previous = signature
      list.dispatchEvent(new Event('videosloaded'))
    } catch (error) {
      // Leave the playlist link or the previous successful results available.
      console.warn(error.message)
    } finally {
      pendingVideos = false
      list.setAttribute('aria-busy','false')
    }
  }
  refreshVideos()
  setInterval(()=>{if (!document.hidden) refreshVideos()}, 600000)
  document.addEventListener('visibilitychange',()=>{if (!document.hidden) refreshVideos()})
}

// Use instant accordions on narrow screens and phones in landscape.
const photoMotion = matchMedia('(min-width:851px) and (hover:hover) and (pointer:fine) and (prefers-reduced-motion: no-preference)')
const instantPanels = matchMedia('(max-width: 850px), (pointer: coarse) and (max-height: 500px), (prefers-reduced-motion: reduce)')

// Animate each element once, staggering only items entering together.
if ('IntersectionObserver' in window) {
  const motion = matchMedia('(prefers-reduced-motion: no-preference)')
  const seen = new WeakSet()
  const targets = () => document.querySelectorAll(
    '#about img, #gathering img, .split > div > :is(.label,h2,p,a,details), #sermons > .label, #sermons h2, #new-to-indore > div, .sermon-card'
  )
  const entrances = new IntersectionObserver(entries => {
    if (!motion.matches) return
    const counts = new Map()
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      const el = entry.target
      entrances.unobserve(el)
      seen.add(el)
      const group = el.parentElement
      const index = counts.get(group) || 0
      counts.set(group,index+1)
      el.style.setProperty('--wait', Math.min(index,3)*85+'ms')
      el.classList.add('arriving')
      el.addEventListener('animationend',event=>{
        if (!event.pseudoElement) el.classList.remove('arriving')
      },{once:true})
    }
  }, {rootMargin:'0px 0px -20px 0px'})
  function syncMotion() {
    entrances.disconnect()
    targets().forEach(el=>{
      el.classList.remove('arriving')
      if (!photoMotion.matches && el.matches('img, .sermon-card, #new-to-indore > div')) return
      if (el.matches('details') && instantPanels.matches) return
      if (motion.matches && !seen.has(el)) entrances.observe(el)
    })
  }
  syncMotion()
  q("#messages")?.addEventListener("videosloaded",syncMotion)
  motion.addEventListener?.('change',syncMotion)
  photoMotion.addEventListener?.('change',syncMotion)
  instantPanels.addEventListener?.('change',syncMotion)
}

// Keep native summary keyboard activation. Let a closing panel finish shrinking
// before hiding its contents, even when another item in its group opens.
const panels = new Map()
const slides = new WeakMap()
function slide(item, expand) {
  function finish() {
    item.open = expand
    item.removeAttribute('data-closing')
    item.style.removeProperty('overflow')
    slides.delete(item)
  }
  if (instantPanels.matches || !item.animate) {
    slides.get(item)?.cancel()
    finish()
    return
  }
  const start = item.getBoundingClientRect().height
  slides.get(item)?.cancel()
  item.toggleAttribute('data-closing', !expand)
  item.open = true
  const end = expand ? item.offsetHeight : item.querySelector('summary').offsetHeight
  item.style.overflow = 'hidden'
  const animation = item.animate([{height:start+'px'}, {height:end+'px'}],
    {duration:275, easing:'ease-in-out'})
  slides.set(item, animation)
  animation.onfinish = () => { if (slides.get(item) === animation) finish() }
}
function expanded(item) {
  return item.open && !item.hasAttribute('data-closing')
}
function selectPanel(item, open) {
  if (open) {
    for (const other of panels.get(item.dataset.group)) {
      if (other !== item && expanded(other)) slide(other, false)
    }
  }
  if (expanded(item) !== open) slide(item, open)
}
for (const item of document.querySelectorAll('details[name]')) {
  const group = item.getAttribute('name')
  if (!panels.has(group)) panels.set(group, [])
  panels.get(group).push(item)
  item.dataset.group = group
  item.removeAttribute('name')
  item.querySelector('summary').addEventListener('click', event => {
    event.preventDefault()
    selectPanel(item, !expanded(item))
  })
}
function openMinistry(hash) {
  const section = document.getElementById(hash.slice(1))
  if (section?.matches('#community details')) selectPanel(section, true)
}
q('.foot-links')?.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]')
  if (link) openMinistry(link.hash)
})
window.addEventListener('hashchange',()=>openMinistry(location.hash))
openMinistry(location.hash)

const reachForm = q('#reachForm')
if (reachForm) {
  const group = q('#group')
  const interest = new URLSearchParams(location.search).get('interest')
  if (interest === 'home-groups') group.checked = true
  if (interest === 'kids-teens' || interest === 'church-retreat') {
    document.getElementById(interest).checked = true
  }
  const message = reachForm.elements.message
  function hint(){
    message.placeholder = group.checked ? 'Which area of Indore do you live in?' : 'What would you like to share?'
  }
  hint()
  group.addEventListener('change',hint)
  reachForm.addEventListener('submit',event=>{
    event.preventDefault()
    const data = new FormData(reachForm)
    const topics = data.getAll('topic').join(', ')
    const body = ['Hello El-Shaddai Church,', '']
    if(topics) body.push('Interested in: '+topics)
    body.push(data.get('message'), '', 'From,', data.get('name'))
    if(data.get('phone')) body.push('Phone: '+data.get('phone'))
    const to = 'indoregospelchurch@gmail.com'
    const subject = encodeURIComponent(topics || 'Church enquiry')
    const text = encodeURIComponent(body.join('\r\n'))
    const web = 'https://mail.google.com/mail/?view=cm&fs=1&to='+to+'&su='+subject+'&body='+text
    const params = 'subject='+subject+'&body='+text
    const help = q('#draftHelp')
    const fallback = help.querySelector('a')
    fallback.href = web
    help.hidden = false
    reachForm.reset()
    hint()
    const ua = navigator.userAgent
    if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) {
      location.href = 'googlegmail:///co?to='+to+'&'+params
    } else if (/Android/i.test(ua)) {
      location.href = 'intent:'+to+'?'+params+'#Intent;scheme=mailto;package=com.google.android.gm;S.browser_fallback_url='+encodeURIComponent(web)+';end'
    } else {
      fallback.click()
    }
  })
  reachForm.addEventListener('input',()=>{
    q('#draftHelp').hidden = true
    q('#draftHelp a').removeAttribute('href')
  })
}

const allowMotion=matchMedia('(prefers-reduced-motion: no-preference)')
const viewer=q('#viewer')
if(viewer){
  const grid=q('#photos')
  const cards=[...grid.querySelectorAll('a')]
  const bar=q('.album-tabs')
  const tabs=[...bar.querySelectorAll('button')]
  let photos=cards
  let generation=0
  async function reveal(card,order){
    const version=generation
    const image=card.querySelector('img')
    if(!image.srcset && !image.src){
      image.srcset=image.dataset.set
      image.src=card.href
    }
    try{await image.decode()}catch{
      if(!image.naturalWidth && image.complete && image.srcset){
        image.removeAttribute('srcset')
        try{await image.decode()}catch{}
      }
    }
    if(version!==generation || card.hidden)return
    card.classList.remove('waiting')
    if(allowMotion.matches && image.animate){
      image.animate([{opacity:0},{opacity:1}],{
        duration:480,delay:Math.min(order,4)*65,fill:'backwards',easing:'ease-out'
      })
    }
  }
  const observer='IntersectionObserver' in window?new IntersectionObserver(entries=>{
    let order=0
    for(const entry of entries){
      if(!entry.isIntersecting || entry.target.hidden)continue
      observer.unobserve(entry.target)
      reveal(entry.target,order++)
    }
  },{rootMargin:'100px 0px'}):null
  function select(tab){
    generation++
    observer?.disconnect()
    tabs.forEach(button=>{
      button.setAttribute('aria-selected',String(button===tab))
      button.tabIndex=button===tab?0:-1
    })
    grid.setAttribute('aria-labelledby',tab.id)
    photos=cards.filter(card=>{
      card.hidden=tab.dataset.filter!=='all' && !card.dataset.category.split(' ').includes(tab.dataset.filter)
      return !card.hidden
    })
    q('#empty-album').hidden=photos.length>0
    photos.forEach((card,i)=>{
      card.classList.add('waiting')
      if(observer) observer.observe(card)
      else reveal(card,i)
    })
  }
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
  let current=0, startX, queue=Promise.resolve(), session=0
  function counter(){
    viewer.querySelector('span').textContent=(current+1)+' / '+photos.length
  }
  function original(index){
    const image=new Image()
    image.alt=photos[index].querySelector('img').alt
    image.src=photos[index].href
    return image
  }
  function move(step){
    if(photos.length<2)return
    const active=session
    queue=queue.then(async()=>{
      if(active!==session)return
      const index=(current+step+photos.length)%photos.length
      const next=original(index)
      try{await next.decode()}catch{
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
  cards.forEach(link=>link.addEventListener('click',event=>{
    if(event.ctrlKey||event.metaKey||event.shiftKey||!viewer.showModal)return
    event.preventDefault()
    current=photos.indexOf(link)
    stage.replaceChildren(original(current))
    viewer.querySelectorAll('.previous,.next').forEach(button=>button.disabled=photos.length<2)
    counter()
    viewer.showModal()
  }))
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
}
const cover=q('.gallery-cover')
if(cover){
  let pending=false
  function paint(){
    pending=false
    const {top,bottom,height}=cover.getBoundingClientRect()
    if(bottom<0||top>innerHeight)return
    const progress=1-2*bottom/(innerHeight+height)
    cover.style.setProperty('--offset',photoMotion.matches?progress*height*.19+'px':'0px')
  }
  function schedule(){
    if(!pending){pending=true;requestAnimationFrame(paint)}
  }
  function syncCover(){
    window.removeEventListener('scroll',schedule)
    window.removeEventListener('resize',schedule)
    if(!photoMotion.matches){
      cover.style.removeProperty('--offset')
      return
    }
    window.addEventListener('scroll',schedule,{passive:true})
    window.addEventListener('resize',schedule)
    paint()
  }
  photoMotion.addEventListener('change',syncCover)
  syncCover()
}

const sundayMeeting = document.getElementById('meeting')
if (sundayMeeting) {
  document.querySelector('[aria-controls="meeting"]').addEventListener('click', () => sundayMeeting.showModal())
  sundayMeeting.addEventListener('click', event => {
    if (event.target !== sundayMeeting) return
    const box = sundayMeeting.getBoundingClientRect()
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) sundayMeeting.close()
  })
}
