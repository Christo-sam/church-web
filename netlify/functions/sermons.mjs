// Only fetch this church's public playlist. Cache successful responses at the edge.
import {readFileSync} from 'node:fs'
const playlist = JSON.parse(readFileSync('site-content.json','utf8')).pages.home.Sermons['Playlist ID']
async function youtube(path) {
  const response = await fetch('https://www.youtube.com/' + path, {signal: AbortSignal.timeout(6500)})
  if (!response.ok) throw Error('YouTube status ' + response.status)
  return response.text()
}
function entries(xml) {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([,entry]) => ({
    id: entry.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/)?.[1],
    title: entry.match(/<title>(.*?)<\/title>/s)?.[1],
    published: entry.match(/<published>(.*?)<\/published>/)?.[1]
  })).filter(v => v.id && v.title && Number.isFinite(Date.parse(v.published)))
}

// The public playlist page can still be available when YouTube's Atom feed is down.
const dates = new Map()
// Some YouTube responses expose only a relative age. Use it for ranking,
// never for generating an invented calendar date. Ties keep playlist order.
function age(v) {
  if (!v.relative && v.published) return (Date.now()-Date.parse(v.published))/1000
  const match = v.relative?.match(/(\d+)\s*(sec|min|hour|hr|day|week|wk|month|mo|year|yr|s|m|h|d|w|y)/i)
  if (!match) return Infinity
  const seconds = {s:1,m:60,h:3600,d:86400,w:604800,y:31557600,sec:1,min:60,hour:3600,hr:3600,day:86400,week:604800,wk:604800,
    month:2629800,mo:2629800,year:31557600,yr:31557600}
  return Number(match[1])*seconds[match[2].toLowerCase()]
}
function playlistItems(html) {
  const data = html.match(/ytInitialData\s*=\s*(\{.*?\});\s*<\/script>/s)
  if (!data) return []
  const items = new Map()
  function visit(node) {
    if (!node || typeof node !== 'object') return
    const card = node.lockupViewModel
    const row = node.playlistVideoRenderer
    if (card || row) {
      const id = card?.contentId ?? row?.videoId
      const title = card?.metadata?.lockupMetadataViewModel?.title?.content ??
        row?.title?.runs?.map(run=>run.text).join('') ?? row?.title?.simpleText
      if (/^[\w-]{11}$/.test(id) && title && row?.isPlayable !== false &&
          !/^\[?(Private|Deleted) video\]?$/i.test(title)) {
        const rows = card?.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows || []
        const relative = rows.flatMap(r=>r.metadataParts || []).map(part=>part.text?.content)
          .find(text=>/\bago$/i.test(text)) || row?.publishedTimeText?.simpleText
        items.set(id,{id,relative,title: title.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')})
      }
      return
    }
    for (const child of Object.values(node)) visit(child)
  }
  visit(JSON.parse(data[1]).contents)
  return [...items.values()]
}

async function pageVideos(known) {
  const items = playlistItems(await youtube('playlist?list=' + playlist + '&hl=en'))
  for (const v of known) dates.set(v.id,v.published)
  // Limit outbound requests and reuse publication dates across warm invocations.
  items.sort((a,b)=>age(a)-age(b))
  const queue = items.slice(0,4).filter(v=>!dates.has(v.id))
  async function worker() {
    while (queue.length) {
      const {id} = queue.shift()
      try {
        const page = await youtube('watch?v=' + id)
        const published = page.match(/itemprop="datePublished" content="([^"]+)"/)?.[1] ??
          page.match(/"publishDate":"([^"]+)"/)?.[1]
        if (Number.isFinite(Date.parse(published))) dates.set(id,published)
      } catch { /* Keep the playlist title and link if the watch page is unavailable. */ }
    }
  }
  await Promise.all(Array.from({length:4},worker))
  return items.map(v=>({...v,published:dates.get(v.id)}))
}

export default async function sermons() {
  try {
    const feed = await youtube('feeds/videos.xml?playlist_id=' + playlist).catch(()=>'')
    const videos = entries(feed)
    if (videos.length < 3 || videos.length >= 15) {
      try {
        const backup = await pageVideos(videos)
        videos.push(...backup)
      } catch (error) { console.warn(error.message) }
    }
    if (!videos.length) throw Error('No public entries')
    const latest = [...new Map(videos.map(v=>[v.id,v])).values()]
      .sort((a,b)=>a.published && b.published ? Date.parse(b.published)-Date.parse(a.published) : age(a)-age(b)).slice(0,3)
    return Response.json(latest,{headers:{
      'Cache-Control':'public, max-age=60',
      'Netlify-CDN-Cache-Control':'public, durable, s-maxage=600, stale-while-revalidate=3600, stale-if-error=86400'
    }})
  } catch (error) {
    console.error(error.message)
    return new Response('Playlist unavailable',{status:503,headers:{'Cache-Control':'no-store'}})
  }
}
