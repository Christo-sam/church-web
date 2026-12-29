const q=s=>document.querySelector(s)
function menu(open){
 q('#links').classList.toggle('open',open)
 q('#menu').setAttribute('aria-expanded',open)
 q('#menu').textContent=open?'×':'☰'
}
document.addEventListener('click',e=>menu(e.target===q('#menu')&&!q('#links').classList.contains('open')))
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)})
document.querySelectorAll('.switch button').forEach(b=>b.onclick=()=>{
 const second=q('#home').classList.toggle('second')
 q('.heroImage').src=second?'photos/garden.webp':'photos/family.webp'
 q('.heroImage').alt=second?'Church friends in the garden':'The ElShaddai congregation gathered for a group portrait'
})
if (q('#messages')) {
const readings=[
['A seat at the table','Luke 19:1–10','Zacchaeus climbed a tree because he wanted a glimpse of Jesus. He probably expected to go home unnoticed. Instead, Jesus stopped, called him by name and asked to stay at his house.','The crowd saw a tax collector who had taken too much. Jesus saw someone worth sitting down with. That welcome changed what Zacchaeus did with his money. He offered to repay the people he had cheated.','Think about the tables you sit around this week. Who usually gets left out? Make one invitation, and leave enough time to listen.'],
['When worry fills the day','Matthew 6:25–34','Jesus asks his listeners to look at the birds. Imagine taking that instruction seriously in the middle of a busy morning. For a moment, the list in your head goes quiet enough to hear a sparrow.','Jesus knows that food and clothing matter. He teaches us to bring those needs to a Father who already knows them. We can ask for help with today before we try to carry tomorrow.','Name one concern in prayer. Then think of someone whose burden you could share with a meal, a phone call or an hour of your time.'],
['Who is my neighbour?','Luke 10:25–37','The Samaritan saw a wounded stranger on the road. He stopped, dressed the man’s wounds and found him a safe place to rest. Then he arranged to come back.','We often remember the moment he stopped. The promise to return matters too. Love has a place in our calendar after the first rush of compassion fades.','Who did you promise to check on recently? Set aside time today to follow through.']]
function show(i){
 const [title,verse,...body]=readings[i]
 q('#title').textContent=title
 q('#verse').textContent=verse
 q('article').replaceChildren(...body.map(t=>Object.assign(document.createElement('p'),{textContent:t})))
 q('dialog').showModal()
}
readings.forEach(([title,verse],i)=>{
 const b=document.createElement('button')
 b.innerHTML='<span>'+verse+'</span>'+title
 b.onclick=()=>show(i)
 q('#messages').append(b)
})
q('#read').onclick=()=>show(0)
q('#close').onclick=()=>q('dialog').close()
}

// Animate each element once, staggering only items entering together.
if ('IntersectionObserver' in window) {
  const motion = matchMedia('(prefers-reduced-motion: no-preference)')
  const seen = new WeakSet()
  const targets = document.querySelectorAll(
    '#about img, #gathering img, .split > div > :is(.label,h2,p,a,details), #messages button, footer .declaration, .foot-links > div'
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
    targets.forEach(el=>{
      el.classList.remove('arriving')
      if (motion.matches && !seen.has(el)) entrances.observe(el)
    })
  }
  syncMotion()
  motion.addEventListener?.('change',syncMotion)
}

function openMinistry(hash) {
  const section = document.getElementById(hash.slice(1))
  if (section?.matches('#community details')) section.open = true
}
q('.foot-links').addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]')
  if (link) openMinistry(link.hash)
})
window.addEventListener('hashchange',()=>openMinistry(location.hash))
openMinistry(location.hash)

const reachForm = q('#reachForm')
if (reachForm) {
  const group = q('#group')
  if (new URLSearchParams(location.search).get('interest') === 'home-groups') group.checked = true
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
    const body = ['Hello ElShaddai Church,', '']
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
  const photos=Array.from(document.querySelectorAll('#photos a'))
  const large=viewer.querySelector('img')
  let current=0, startX
  function display(index){
    current=(index+photos.length)%photos.length
    large.src=photos[current].href
    large.alt=photos[current].querySelector('img').alt
    viewer.querySelector('span').textContent=(current+1)+' / '+photos.length
  }
  photos.forEach((link,i)=>link.addEventListener('click',event=>{
    if(event.ctrlKey||event.metaKey||event.shiftKey||!viewer.showModal)return
    event.preventDefault()
    display(i)
    viewer.showModal()
  }))
  viewer.querySelector('.dismiss').onclick=()=>viewer.close()
  viewer.querySelector('.previous').onclick=()=>display(current-1)
  viewer.querySelector('.next').onclick=()=>display(current+1)
  viewer.onkeydown=e=>{
    if(e.key==='ArrowRight')display(current+1)
    if(e.key==='ArrowLeft')display(current-1)
  }
  large.ontouchstart=e=>{startX=e.touches.length===1?e.touches[0].clientX:null}
  large.ontouchend=e=>{
    const dx=e.changedTouches[0].clientX-startX
    if(startX!=null&&Math.abs(dx)>50)display(current+(dx<0?1:-1))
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
    cover.style.setProperty('--offset',allowMotion.matches?progress*height*.19+'px':'0px')
  }
  function schedule(){
    if(!pending){pending=true;requestAnimationFrame(paint)}
  }
  window.addEventListener('scroll',schedule,{passive:true})
  window.addEventListener('resize',schedule)
  allowMotion.addEventListener('change',schedule)
  paint()
}

// Reveal photos when they are both decoded and visible.
if(viewer && 'IntersectionObserver' in window && allowMotion.matches){
  const reveal=new IntersectionObserver(entries=>{
    let delay=0
    for(const entry of entries){
      if(!entry.isIntersecting)continue
      const card=entry.target
      reveal.unobserve(card)
      const img=card.querySelector('img')
      card.style.setProperty('--delay',Math.min(delay++,3)*95+'ms')
      const show=()=>card.classList.remove('waiting')
      if(img.decode)img.decode().then(show,show)
      else if(img.complete)show()
      else img.addEventListener('load',show,{once:true})
    }
  },{rootMargin:'0px 0px 12px'})
  document.querySelectorAll('#photos a').forEach(card=>{
    card.classList.add('waiting')
    reveal.observe(card)
  })
}
if(viewer){
  const image=viewer.querySelector('img')
  image.addEventListener('load',()=>{
    if(allowMotion.matches && image.animate)image.animate(
      [{opacity:.25,transform:'scale(.975)'},{opacity:1,transform:'scale(1)'}],
      {duration:380,easing:'ease-out'})
  })
}
