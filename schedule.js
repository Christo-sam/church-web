// Both the homepage and admin use the church's calendar, regardless of device zone.
const churchSchedule = (() => {
  const day = 86400000
  const offset = 330 * 60000
  const ist = value => Date.parse(value + '+05:30')
  function occurrence(item, now = Date.now()) {
    const first = ist(item.start)
    const weekly = item.repeat === 'weekly'
    const cutoff = weekly && !item.end ? Infinity : ist(item.end)
    if (!Number.isFinite(first) || !(cutoff > now)) return null
    if (!weekly) return first < cutoff ? {start:first, refresh:cutoff} : null

    // Keep today's gathering visible through the entire local day.
    const midnight = Math.floor((now + offset) / day) * day - offset
    const weeks = Math.max(0, Math.ceil((midnight - first) / (7 * day)))
    const start = first + weeks * 7 * day
    if (start >= cutoff) return null
    const tomorrow = (Math.floor((start + offset) / day) + 1) * day - offset
    return {start, refresh:Math.min(tomorrow, cutoff)}
  }
  const format = new Intl.DateTimeFormat('en-IN', {
    weekday:'long',day:'numeric',month:'long',year:'numeric',hour:'numeric',
    minute:'2-digit',hour12:true,timeZone:'Asia/Kolkata'
  })
  return {occurrence, describe:time=>format.format(time)+' IST', ist}
})()
