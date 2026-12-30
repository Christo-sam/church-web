const el = id => document.getElementById(id)
const editor = el('editor'), fields = editor.elements
const notice = message => el('notice').textContent = message
const endpoint = 'https://api.github.com/repos/Christo-sam/church-web/'
let events, original, site, savedSite, preparing = false, editing, dirty = false, busy = false
const photos = new Map()
const stamp = value => value.replace('T',' ') + ' IST'

// Keep only images referenced by an unpublished draft.
function releaseUnusedPhotos() {
  for (const [path, photo] of photos) {
    if (events?.some(event => event.image === path) || Object.values(site?.photos || {}).some(slot => slot.src === path)) continue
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
  const unsaved = dirty || (site && JSON.stringify(site) !== JSON.stringify(savedSite))
  for (const section of document.querySelectorAll('.panel:not(#events)')) section.inert = busy || !site
  for (const button of document.querySelectorAll('nav button')) {
    button.disabled = busy || !editor.hidden || (!site && button.dataset.page !== 'events')
  }
  el('publish').disabled = busy || preparing || !unsaved || !editor.hidden
  el('status').textContent = busy ? 'Publishing…' : preparing ? 'Preparing photo…' :
    !editor.hidden ? 'Save or cancel your event draft before switching sections.' :
    unsaved ? 'Unpublished changes · Publish below when ready.' :
    site ? 'No unpublished changes.' : 'Loading website content…'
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
async function prepare(file, prefix='event') {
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
  const path = '/photos/'+prefix+'-'+crypto.randomUUID()+'.jpg'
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
const slotInfo = {
  home1:['Home · First photo','Main group portrait. A 4:3 photo works best.'],
  home2:['Home · Second photo','Also used behind the home section. Choose a 4:3 photo.'],
  faith:['Faith is better together','The About Us photo on the homepage.'],
  parallax:['Life at El-Shaddai','The wide parallax photo above Explore Photos.'],
  contact:['Reach Out','Wide banner above the contact form.'],
  groupsBanner:['Home Groups · Banner','Wide photo behind the page title.'],
  groupsPhoto:['Home Groups · What to expect','Photo alongside the group description.'],
  kids:['Kids and Teens','Main photo on the Kids and Teens page.'],
  retreat:['Church Retreat','Wide photo behind the retreat title.']
}
function page(id) {
  for (const section of document.querySelectorAll('.panel')) section.hidden = section.id !== id
  for (const button of document.querySelectorAll('nav button')) button.setAttribute('aria-pressed',button.dataset.page===id)
  notice('')
}
for (const button of document.querySelectorAll('nav button')) button.onclick=()=>page(button.dataset.page)

function add(parent,tag,text) {
  const node=document.createElement(tag)
  if (text) node.textContent=text
  parent.append(node)
  return node
}
function input(parent,label,object,key,type='text',limit=120) {
  const field=add(add(parent,'label',label),type==='textarea'?'textarea':'input')
  if (type==='textarea') field.rows=9
  else field.type=type
  field.required = key!=='alt'
  field.maxLength=limit
  field.value=object[key]
  field.oninput=()=>{
    field.setCustomValidity('')
    object[key]=field.value
    controls()
  }
  return field
}
function renderSlots(){
  el('slots').replaceChildren()
  for(const [key,[title,info]] of Object.entries(slotInfo)){
    const item=site.photos[key]
    const card=add(el('slots'),'article')
    add(card,'h3',title)
    add(card,'small',info)
    const img=add(card,'img')
    img.alt=title+' preview'
    img.loading='lazy'
    const upload=add(add(card,'label','Replace photo'),'input')
    upload.type='file'
    upload.accept='image/jpeg,image/webp,image/png'
    const alt=input(card,'Image description',item,'alt','text',220)
    const undo=add(card,'button','Undo photo change')
    function refresh(){
      img.onerror=()=>{img.onerror=null;img.src=photos.get(item.src)?.url || item.src}
      img.src=photos.get(item.src)?.url || '/.netlify/images?url='+item.src+'&w=640&fm=webp&q=82'
      undo.hidden=item.src===savedSite.photos[key].src
      releaseUnusedPhotos()
      controls()
    }
    undo.onclick=()=>{
      Object.assign(item,savedSite.photos[key])
      alt.value=item.alt
      refresh()
    }
    upload.onchange=async()=>{
      const file=upload.files[0]
      if(!file) return
      preparing=true
      el('slots').inert=true
      notice('')
      controls()
      try {
        item.src=await prepare(file,key)
        alt.value=item.alt=''
        notice('Photo ready. Add a description for visitors using screen readers.')
      } catch(err) {
        notice('Could not prepare this photo. '+err.message)
      } finally {
        preparing=false
        upload.value=''
        el('slots').inert=false
        refresh()
      }
    }
    refresh()
  }
}
function renderTimes(){
  const rows=site.meeting.rows
  el('times').replaceChildren()
  for (const [i,row] of rows.entries()){
    const line=add(el('times'),'article')
    input(line,'Time (IST)',row,'time','time')
    input(line,'Activity',row,'label')
    const remove=add(line,'button','Remove')
    remove.disabled=rows.length===1
    remove.setAttribute('aria-label','Remove activity '+(i+1))
    remove.onclick=()=>{rows.splice(i,1);renderTimes();controls()}
  }
}
el('addRow').onclick=()=>{
  site.meeting.rows.push({time:'',label:''})
  renderTimes()
  controls()
  el('times').lastElementChild.querySelector('input').focus()
}
function renderSite(){
  renderSlots()
  el('meetingFields').replaceChildren()
  const intro=add(el('meetingFields'),'article')
  input(intro,'Heading',site.meeting,'heading','text',50)
  input(intro,'Highlighted line',site.meeting,'accent','text',50)
  input(intro,'Service name',site.meeting,'service','text',65)
  renderTimes()
  el('readings').replaceChildren()
  site.sermons.forEach((sermon,i)=>{
    const card=add(el('readings'),'article')
    add(card,'h3','Sermon '+(i+1))
    input(card,'Bible reference',sermon,'reference')
    input(card,'Title',sermon,'title')
    input(card,'Sermon text',sermon,'body','textarea',16000)
  })
  controls()
}
function validSite(){
  for(const field of document.querySelectorAll('.panel:not(#events) :is(input,textarea)')){
    if (!field.required) continue
    field.setCustomValidity(field.value.trim()?'':'Please fill in this field.')
    if (!field.checkValidity()){
      page(field.closest('.panel').id)
      field.reportValidity()
      return false
    }
  }
  return true
}

// Upload blobs first, then publish the JSON and photos in a single commit.
// A non-fast-forward update fails if main changes while the upload is running.
async function publish() {
  if(!validSite())return
  const token=el('key').value.trim()
  el('key').value=''
  if(!token) return notice('Enter your GitHub token to publish.')
  busy=true
  controls()
  notice('Checking GitHub…')
  async function github(path,data,method=data?'POST':'GET'){
    const response=await fetch(endpoint+path,{
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      method,body:data?JSON.stringify(data):undefined,cache:'no-store',redirect:'error'
    })
    if(!response.ok) throw Error(response.status===409||response.status===422?
      'GitHub could not apply the update. Check for changes on main before retrying.':
      'GitHub returned '+response.status+'. Check your token permissions and retry.')
    return response.json()
  }
  try{
    const head=await github('commits/main')
    const tree=[]
    const changes=[]
    if(dirty) changes.push(['events.json',JSON.parse(original),events])
    if(site && JSON.stringify(site)!==JSON.stringify(savedSite)){
      site.meeting.rows.sort((a,b)=>a.time.localeCompare(b.time))
      changes.push(['site-content.json',savedSite,site])
    }
    for(const [path,previous,value] of changes){
      const latest=await github('contents/'+path+'?ref='+head.sha)
      const raw=new TextDecoder().decode(Uint8Array.from(atob(latest.content),c=>c.charCodeAt(0)))
      if(JSON.stringify(JSON.parse(raw))!==JSON.stringify(previous)) throw Error('This content changed on GitHub. Copy your edits before reloading to avoid overwriting newer changes.')
      tree.push({path,mode:'100644',type:'blob',content:JSON.stringify(value,null,2)+'\n'})
    }
    for(const [path,photo] of photos){
      if(photo.published)continue
      notice('Uploading '+path.split('/').pop()+'…')
      const blob=await github('git/blobs',{content:photo.encoded,encoding:'base64'})
      tree.push({path:path.slice(1),mode:'100644',type:'blob',sha:blob.sha})
    }
    const snapshot=await github('git/trees',{base_tree:head.commit.tree.sha,tree})
    const commit=await github('git/commits',{message:'Update church website content',tree:snapshot.sha,parents:[head.sha]})
    await github('git/refs/heads/main',{sha:commit.sha,force:false},'PATCH')
    for(const photo of photos.values()){photo.published=true;delete photo.encoded}
    if(events)original=JSON.stringify(events)
    dirty=false
    if(site){savedSite=structuredClone(site);renderSite()}
    notice('Saved to GitHub. Netlify will update the website shortly.')
  }catch(err){notice(err.message)}
  finally{busy=false;controls()}
}
el('publish').onclick=publish
window.onbeforeunload=e=>{
  if(dirty||preparing||busy||!editor.hidden||(site&&JSON.stringify(site)!==JSON.stringify(savedSite))){
    e.preventDefault()
    e.returnValue=''
  }
}
controls()
fetch('/events.json',{cache:'no-store'}).then(async response=>{
  if(!response.ok) throw Error()
  original=await response.text()
  events=JSON.parse(original)
  render()
}).catch(()=>{el('list').textContent='Could not load events. Refresh to try again.'})
fetch('/site-content.json',{cache:'no-store'}).then(async response=>{
  if(!response.ok) throw Error()
  site=await response.json()
  savedSite=structuredClone(site)
  renderSite()
}).catch(()=>{notice('Could not load page content. Refresh to try again.')})
