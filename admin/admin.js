const el = id => document.getElementById(id)
const editor = el('editor'), fields = editor.elements
const notice = message => el('notice').textContent = message
const endpoint = 'https://api.github.com/repos/Christo-sam/church-web/contents/'
let events, original, editing, dirty = false, busy = false
const photos = new Map()
const stamp = value => value.replace('T',' ') + ' IST'

// Keep only images referenced by an unpublished draft.
function releaseUnusedPhotos() {
  for (const [path, photo] of photos) {
    if (events.some(event => event.image === path)) continue
    URL.revokeObjectURL(photo.url)
    photos.delete(path)
  }
}
function render() {
  releaseUnusedPhotos()
  el('list').replaceChildren()
  if (!events.length) el('list').textContent = 'No upcoming events right now.'
  events.forEach((item,i) => {
    const row = document.createElement('article')
    const name = document.createElement('strong')
    name.textContent = item.title
    const label = document.createElement('small')
    const slot = churchSchedule.occurrence(item)
    const state = !slot ? 'Ended' : item.visible ? 'Visible' : 'Hidden'
    const weekly = item.repeat === 'weekly'
    label.textContent = state + (weekly ? ' · Weekly' : '') + ' · ' +
      (slot ? churchSchedule.describe(slot.start) : 'Started ' + stamp(item.start))
    if (weekly) label.textContent += item.end ? ' · Stops ' + stamp(item.end) : ' · No end date'
    name.append(label)
    row.append(name)
    const actions = document.createElement('div')
    actions.className = 'row'
    for (const [text,action] of [
      ['Edit',()=>edit(i)],
      [item.visible?'Hide':'Show',()=>{item.visible=!item.visible;changed()}],
      ['Remove',()=>{if(confirm('Remove this event from the list?')){events.splice(i,1);changed()}}]
    ]) {
      const button = document.createElement('button')
      button.textContent = text
      button.onclick = action
      actions.append(button)
    }
    row.append(actions)
    el('list').append(row)
  })
  controls()
}
function controls() {
  el('list').inert = busy || !editor.hidden
  el('add').disabled = busy || !events || !editor.hidden
  el('publish').disabled = busy || !dirty || !editor.hidden
}
function changed() {
  dirty = true
  editor.hidden = true
  notice('Draft saved. Publish changes to update the website.')
  render()
}
let previewURL
function preview(path, file) {
  if (previewURL) URL.revokeObjectURL(previewURL)
  previewURL = file ? URL.createObjectURL(file) : null
  if (previewURL) path = previewURL
  el('preview').hidden = !path
  if (path) el('preview').src = photos.get(path)?.url || path
  else el('preview').removeAttribute('src')
}
function updateSchedule() {
  const weekly = fields.repeat.value === 'weekly'
  fields.end.required = !weekly
  el('startLabel').textContent = weekly ? 'First gathering (IST)' : 'Starts (IST)'
  el('endLabel').textContent = weekly ? 'Stop repeating at (IST, optional)' : 'Hide after (IST)'
  const slot = churchSchedule.occurrence({
    start:fields.start.value, end:fields.end.value, repeat:fields.repeat.value
  })
  el('scheduleHint').textContent = weekly
    ? 'Leave the stop time blank to repeat indefinitely. ' +
      (slot ? 'Next date shown — ' + churchSchedule.describe(slot.start)
        : fields.start.value ? 'No upcoming date in this range.' : 'Choose the first date and time.')
    : ''
}
for (const input of [fields.repeat, fields.start, fields.end]) input.addEventListener('input', updateSchedule)
function edit(i) {
  editing = i
  editor.reset()
  const item = events[i] || {visible:true}
  for(const key of ['title','start','end','url']) fields[key].value = item[key] || ''
  fields.repeat.value = item.repeat || 'once'
  updateSchedule()
  fields.visible.checked = item.visible
  preview(item.image)
  editor.hidden = false
  notice('')
  controls()
  fields.title.focus()
}
el('add').onclick = ()=>edit(events.length)
el('cancel').onclick = ()=>{preview();editor.hidden=true;controls();notice(dirty?'Unpublished changes.':'')}
fields.photo.onchange = ()=>{
  fields.clearPhoto.checked = false
  const file = fields.photo.files[0]
  preview(events[editing]?.image, file)
}
fields.clearPhoto.onchange = ()=>{
  fields.photo.value = ''
  preview(fields.clearPhoto.checked ? '' : events[editing]?.image)
}
async function prepare(file) {
  if(file.size > 15000000) throw Error('Choose an image smaller than 15 MB.')
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  const ratio = Math.min(1,2100/bitmap.width,1500/bitmap.height)
  canvas.width = Math.round(bitmap.width*ratio)
  canvas.height = Math.round(bitmap.height*ratio)
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
  bitmap.close()
  const encoded = canvas.toDataURL('image/jpeg',.88).split(',')[1]
  if(!encoded) throw Error('Could not prepare the banner.')
  const path = '/photos/event-'+crypto.randomUUID()+'.jpg'
  photos.set(path,{encoded,url:URL.createObjectURL(file)})
  return path
}
editor.onsubmit = async e=>{
  e.preventDefault()
  const item = Object.fromEntries(['title','start','end','url'].map(k=>[k,fields[k].value.trim()]))
  if (fields.repeat.value === 'weekly') item.repeat = 'weekly'
  if (!item.title || !item.start || (item.end ? item.end <= item.start : !item.repeat)) return notice('Enter an event name and an end time after the start.')
  editor.inert=true
  try {
    item.visible = fields.visible.checked
    item.image = fields.clearPhoto.checked ? '' : events[editing]?.image || ''
    if (fields.photo.files[0]) item.image = await prepare(fields.photo.files[0])
    preview()
    events[editing]=item
    changed()
  } catch(err) { notice('Choose a valid JPG, PNG or WebP. '+err.message) }
  finally { editor.inert=false }
}
async function publish() {
  const token = el('key').value.trim()
  el('key').value=''
  if (!token) return notice('Enter your GitHub token to publish.')
  busy=true
  controls()
  notice('Checking GitHub…')
  async function github(path, data) {
    const response=await fetch(endpoint+path,{
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      method:data?'PUT':'GET',body:data?JSON.stringify({...data,branch:'main'}):undefined,
      cache:'no-store',redirect:'error'
    })
    if(!response.ok) throw Error(response.status===409?'Another change was published. Reload before editing.':'GitHub returned '+response.status+'. Check token permissions and retry.')
    return response.json()
  }
  try {
    const latest = await github('events.json?ref=main')
    const source = new TextDecoder().decode(Uint8Array.from(atob(latest.content),c=>c.charCodeAt(0)))
    if (source.trim()!==original.trim()) throw Error('Events changed on GitHub. Reload after the latest deployment to avoid overwriting them.')
    for (const item of events) {
      const photo=photos.get(item.image)
      if (!photo || photo.uploaded) continue
      notice('Uploading banner…')
      await github(item.image.slice(1),{message:'Add event banner',content:photo.encoded})
      photo.uploaded=true
    }
    const next=JSON.stringify(events,null,2)+'\n'
    const content=btoa(Array.from(new TextEncoder().encode(next),n=>String.fromCharCode(n)).join(''))
    await github('events.json',{message:'Update upcoming events',content,sha:latest.sha})
    original=next
    dirty=false
    notice('Saved to GitHub. Netlify will update the website shortly.')
  } catch(err) { notice(err.message) }
  finally { busy=false;controls() }
}
el('publish').onclick=publish
window.onbeforeunload=e=>{if(dirty||!editor.hidden){e.preventDefault();e.returnValue=''}}
controls()
fetch('/events.json',{cache:'no-store'}).then(async response=>{
  if(!response.ok) throw Error()
  original=await response.text()
  events=JSON.parse(original)
  render()
}).catch(()=>{el('list').textContent='Could not load events. Refresh to try again.'})
