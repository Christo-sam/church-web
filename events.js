(() => {
  const slide = document.querySelector('#event-slide')
  const buttons = document.querySelectorAll('.event-controls button')
  const format = new Intl.DateTimeFormat('en-IN', {
    day:'numeric', month:'long', year:'numeric', hour:'numeric', minute:'2-digit',
    hour12:true, timeZone:'Asia/Kolkata'
  })
  let currentStart
  let all = [], current, expiry, lastRead = 0

  async function render(step = 0) {
    const now = Date.now()
    const events = all.filter(item => item.visible)
      .map(item => ({item, slot:churchSchedule.occurrence(item, now)}))
      .filter(entry => entry.slot)
      .sort((a,b) => a.slot.start - b.slot.start)
    clearTimeout(expiry)
    buttons.forEach(button => button.disabled = events.length < 2)
    if (!events.length) {
      current = null
      slide.textContent = 'No upcoming events right now.'
      return
    }
    const nextExpiry = Math.min(...events.map(entry => entry.slot.refresh))
    expiry = setTimeout(() => render(), Math.min(nextExpiry - now + 50, 2147483647))
    const index = Math.max(0,events.findIndex(entry => entry.item === current))
    const {item:event, slot} = events[(index + step + events.length) % events.length]
    if (event === current && currentStart === slot.start) return
    currentStart = slot.start
    current = event
    const linked = /^https:\/\//i.test(event.url)
    const card = document.createElement(linked ? 'a' : 'div')
    if (linked) {
      card.href = event.url
      card.target = '_blank'
      card.rel = 'noopener'
    }
    if (event.image) {
      const img = new Image()
      img.alt = ''
      img.loading = step ? 'eager' : 'lazy'
      img.onerror = () => img.remove()
      if(event.srcset){img.sizes="90vw";img.srcset=event.srcset}
      img.src = event.image
      card.append(img)
    }
    const title = document.createElement('strong')
    title.textContent = event.title
    const date = document.createElement('time')
    date.dateTime = new Date(slot.start).toISOString()
    date.textContent = event.repeat === 'weekly' ? churchSchedule.describe(slot.start) : format.format(slot.start) + ' IST'
    card.append(title,date)
    const outgoing = slide.lastElementChild
    if (!step || !outgoing || matchMedia('(prefers-reduced-motion: reduce)').matches || !card.animate) {
      slide.replaceChildren(card)
      return
    }

    // Keep the current banner in place until the next image is ready.
    const photo = card.querySelector('img')
    if (photo?.decode) await photo.decode().catch(() => photo.remove())
    if (current !== event) return
    outgoing.inert = true
    outgoing.setAttribute('aria-hidden','true')
    slide.append(card)
    const timing = {duration:580, easing:'cubic-bezier(.45,0,.2,1)', fill:'both'}
    const center = {transform:'translateX(0)'}
    const enter = card.animate([{transform:'translateX('+step*100+'%)'},center],timing)
    const exit = outgoing.animate([center,{transform:'translateX('+step*(-100)+'%)'}],timing)
    await Promise.allSettled([enter.finished,exit.finished])
    outgoing.remove()
    enter.cancel()
    exit.cancel()
  }

  async function load() {
    try {
      const response = await fetch('/events.json',{cache:'no-cache'})
      if (!response.ok) throw Error()
      const data = await response.json()
      if (!Array.isArray(data)) throw Error()
      if (!lastRead || JSON.stringify(data) !== JSON.stringify(all)) {
        all = data
        render()
      }
      lastRead = Date.now()
    } catch {
      if (!lastRead) slide.textContent = 'Events are unavailable right now. Please check back soon.'
    }
  }
  let transition = Promise.resolve()
  buttons.forEach((button,i) => button.onclick = () => {
    transition = transition.then(() => render(i ? 1 : -1))
  })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      if (lastRead) render()
      if (Date.now() - lastRead > 60000) load()
    }
  })
  load()
})()
