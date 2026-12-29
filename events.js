(() => {
  const slide = document.querySelector('#event-slide')
  const buttons = document.querySelectorAll('.event-controls button')
  const format = new Intl.DateTimeFormat('en-IN', {
    day:'numeric', month:'long', year:'numeric', hour:'numeric', minute:'2-digit',
    hour12:true, timeZone:'Asia/Kolkata'
  })
  const ist = value => Date.parse(value + ':00+05:30')
  let all = [], current, expiry, lastRead = 0

  function render(step = 0) {
    const now = Date.now()
    const events = all.filter(item => item.visible && ist(item.end) > now)
      .sort((a,b) => ist(a.start) - ist(b.start))
    clearTimeout(expiry)
    buttons.forEach(button => button.disabled = events.length < 2)
    if (!events.length) {
      current = null
      slide.textContent = 'No upcoming events right now.'
      return
    }
    const nextExpiry = Math.min(...events.map(item => ist(item.end)))
    expiry = setTimeout(() => render(), Math.min(nextExpiry - now + 50, 2147483647))
    const index = Math.max(0,events.indexOf(current))
    const event = events[(index + step + events.length) % events.length]
    if (event === current) return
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
      img.loading = 'lazy'
      img.onerror = () => img.remove()
      img.src = event.image
      card.append(img)
    }
    const title = document.createElement('strong')
    title.textContent = event.title
    const date = document.createElement('time')
    date.dateTime = event.start + ':00+05:30'
    date.textContent = format.format(ist(event.start)) + ' IST'
    card.append(title,date)
    slide.replaceChildren(card)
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
  buttons.forEach((button,i) => button.onclick = () => render(i ? 1 : -1))
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      if (lastRead) render()
      if (Date.now() - lastRead > 60000) load()
    }
  })
  load()
})()
