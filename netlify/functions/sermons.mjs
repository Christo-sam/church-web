// Only fetch this church's public playlist. Cache successful responses at the edge.
const playlist = 'PLmqQa_gW7H2YxyZMjT7MHxIh9GxxK-1AP'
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

export default async function sermons() {
  try {
    const feed = await youtube('feeds/videos.xml?playlist_id=' + playlist)
    const videos = entries(feed)
    if (!videos.length) throw Error('No public entries')
    // YouTube limits Atom feeds to 15 entries, sometimes oldest first.
    // Include recent channel uploads only when they also occur in this playlist.
    if (videos.length >= 15) {
      const channel = feed.match(/<yt:channelId>([\w-]+)<\/yt:channelId>/)?.[1]
      try {
        const [page, uploads] = await Promise.all([
          youtube('playlist?list=' + playlist),
          youtube('feeds/videos.xml?channel_id=' + channel)
        ])
        const ids = new Set([...page.matchAll(/"(?:contentId|videoId)":"([\w-]{11})"/g)].map(m=>m[1]))
        videos.push(...entries(uploads).filter(v => ids.has(v.id)))
      } catch (error) { console.warn(error.message) }
    }
    const latest = [...new Map(videos.map(v=>[v.id,v])).values()]
      .sort((a,b)=>Date.parse(b.published)-Date.parse(a.published)).slice(0,3)
    return Response.json(latest,{headers:{
      'Cache-Control':'public, max-age=60',
      'Netlify-CDN-Cache-Control':'public, durable, s-maxage=600, stale-while-revalidate=3600, stale-if-error=86400'
    }})
  } catch (error) {
    console.error(error.message)
    return new Response('Playlist unavailable',{status:503,headers:{'Cache-Control':'no-store'}})
  }
}
