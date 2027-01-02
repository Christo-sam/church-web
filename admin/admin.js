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
    if (Object.values(site?.gallery || {}).some(album=>album.photos.some(item=>item.src===path))) continue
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
  const unsaved = dirty || !same(site,savedSite)
  for (const mark of document.querySelectorAll(':is(#aboutFields,#readings,#galleryFields,#pageFields) summary small')) {
    mark.hidden = !mark.hasEdits()
  }
  for (const section of document.querySelectorAll('.panel:not(#events)')) section.inert = busy || preparing || !site
  for (const button of document.querySelectorAll('nav button')) {
    button.disabled = busy || preparing || !editor.hidden || (!site && button.dataset.page !== 'events')
  }
  el('publish').disabled = busy || preparing || !unsaved || !editor.hidden
  el('status').textContent = busy ? 'Publishing…' : preparing ? 'Preparing photo…' :
    !editor.hidden ? 'Save or cancel your event draft before switching sections.' :
    unsaved ? 'Unpublished changes · Publish below when ready.' :
    site ? 'No unpublished changes.' : 'Loading website content…'
}
function changed() {
  dirty = !same(events,JSON.parse(original))
  editor.hidden = true
  notice(dirty?'Draft saved. Publish changes to update the website.':'No event changes.')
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
let imageIndex
async function digest(bytes){
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
}
function existingImage(hash,current,saved){
  const matches=imageIndex[hash] || []
  for(const [path,photo] of photos){
    if(photo.source===hash || photo.output===hash) return path
  }
  return matches.includes(current)?current:matches.includes(saved)?saved:matches[0]
}
async function prepare(file,prefix,current,saved) {
  if(file.size > 15000000) throw Error('Choose an image smaller than 15 MB.')
  if(!imageIndex){
    const response=await fetch('/admin/photo-index.json',{cache:'no-store'})
    if(!response.ok) throw Error('Could not check existing images. Please try again.')
    imageIndex=await response.json()
  }
  const source=await digest(await file.arrayBuffer())
  const originalPath=existingImage(source,current,saved)
  if(originalPath) return originalPath
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  const ratio = Math.min(1,2100/bitmap.width,1500/bitmap.height)
  canvas.width = Math.round(bitmap.width*ratio)
  canvas.height = Math.round(bitmap.height*ratio)
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
  bitmap.close()
  const encoded = canvas.toDataURL('image/jpeg',.88).split(',')[1]
  if(!encoded) throw Error('Could not prepare the banner.')
  const output=await digest(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)))
  const savedPath=existingImage(output,current,saved)
  if(savedPath) return savedPath
  const path = '/photos/'+prefix+'-'+crypto.randomUUID()+'.jpg'
  photos.set(path,{source,output,encoded,url:URL.createObjectURL(file)})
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
    if (fields.photo.files[0]) item.image = await prepare(fields.photo.files[0],'event',item.image)
    preview()
    events[editing]=item
    changed()
  } catch(err) { notice('Choose a valid JPG, PNG or WebP. '+err.message) }
  finally { editor.inert=false }
}
const slotInfo = {
  galleryShare:['Gallery preview','Shown when the gallery link is shared.'],
  home1:['Home · First photo','Main group portrait. A 4:3 photo works best.'],
  home2:['Home · Second photo','Also used behind the home section. Choose a 4:3 photo.'],
  faith:['Faith is better together','The About Us photo on the homepage.'],
  parallax:['Life at El-Shaddai','The wide parallax photo above Explore Photos.'],
  contact:['Reach Out','Wide banner above the contact form.'],
  groupsBanner:['Home Groups · Banner','Wide photo behind the page title.'],
  groupsPhoto:['Home Groups · What to expect','Photo alongside the group description.'],
  kids:['Kids and Teens','Main photo on the Kids and Teens page.'],
  retreat:['Church Retreat','Wide photo behind the retreat title.'],
  metro:['Just moved to Indore','Photo beside the welcome message.'],
  guide0:['Explore Indore','Page banner.'],
  guide1:['Rajwada Palace','Explore Indore'],
  guide2:['Lal Bagh Palace','Explore Indore'],
  guide3:['Sirpur Lake','Explore Indore'],
  guide4:['Patalpani Waterfall','Explore Indore'],
  guide5:['Gulawat Lotus Valley','Explore Indore'],
  food0:['Chappan Dukan','Upload a photo to replace the default illustration.'],
  food2:['Sarafa Bazaar','Upload a photo to replace the default illustration.'],
  food4:['Mr. Beans','Upload a photo to replace the default illustration.'],
}
function page(id) {
  document.querySelector('.publish').hidden=id==='performance'
  if(id!=='performance')el('runKey').value=''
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
function accordion(root){
  const opened=root.querySelector('details[open]')?.id
  root.replaceChildren()
  return (id,title,hasEdits)=>{
    const fold=add(root,'details')
    fold.id=id
    fold.name=root.id+'-editors'
    fold.open=fold.id===opened
    const summary=add(fold,'summary',title)
    add(summary,'small','Edited').hasEdits=hasEdits
    fold.addEventListener('toggle',()=>{
      if(fold.open && fold.getBoundingClientRect().top<0) fold.scrollIntoView()
    })
    return add(fold,'div')
  }
}
function renderPages(){
  const picker=el('pagePicker')
  const selected=picker.value||'home'
  const names={home:'Home','home-groups':'Home Groups','kids-teens':'Kids and Teens',
    'church-retreat':'Church Retreat','reach-out':'Reach Out',gallery:'Gallery',explore:'Explore Indore'}
  picker.replaceChildren()
  const root=el('pageFields')
  const fold=accordion(root)
  for(const [slug,name] of Object.entries(names)){
    add(picker,'option',name).value=slug
    const sections=Object.entries(site.pages[slug])
    const first={'Home screen':0,'Page heading':0,'Search and sharing':3,Sermons:2,'Upcoming Events':2}
    sections.sort(([a],[b])=>(first[a]??1)-(first[b]??1))
    sections.forEach(([title,fields],i)=>{
      const body=fold('edit-'+slug+'-'+i,title,()=>!same(fields,savedSite.pages[slug][title]))
      body.parentElement.dataset.slug=slug
      for(const [key,value] of Object.entries(fields)){
        const long=/^Paragraph|^Help text/.test(key)
        const destination=/^Link destination|^Google Maps link$/.test(key)
        const label=title==='Home screen'?({'Link text':'Plan a Visit button','Link text 2':'Latest Sermon button','Link text 3':'Location text'}[key]||key):key
        const field=input(body,label,fields,key,long?'textarea':key==='Contact email'?'email':'text',long?16000:destination?2048:500)
        if(long)field.rows=4
        if(destination || key.endsWith(' URL'))field.dataset.destination='yes'
        if(key.endsWith(' URL') || key==='Google Maps link')field.pattern='https://.+'
        if(key==='Playlist ID')field.pattern='[a-zA-Z0-9_\\-]+'
        if(key==='Contact email')field.pattern='[a-zA-Z0-9_.+\\-]+@[a-zA-Z0-9.\\-]+\\.[a-zA-Z]+'
      }
    })
  }
  add(picker,'option','About Us (opens About Us tab)').value='about'
  picker.value=selected
  picker.onchange=()=>{
    if(picker.value==='about'){
      picker.value=picker.dataset.previous||'home'
      page('about')
      return
    }
    picker.dataset.previous=picker.value
    for(const section of root.children)section.hidden=section.dataset.slug!==picker.value
    el('viewPage').href=picker.value==='home'?'/':'/'+picker.value+'/'
  }
  picker.onchange()
}
function renderAbout(){
  const addFold=accordion(el('aboutFields'))
  const about=site.about
  function section(id,title,keys,photoKey){
    return addFold('about-'+id,title,()=>keys.some(key=>!same(about[key],savedSite.about[key])) ||
      (photoKey && !same(site.photos[photoKey],savedSite.photos[photoKey])))
  }
  function text(card,label,key,rows){
    const field=input(card,label,about,key,rows?'textarea':'text',rows?16000:180)
    if(rows) field.rows=rows
  }
  const intro=section('heading','Page heading',['label','title'])
  text(intro,'Church label','label')
  text(intro,'Page title','title')
  const history=section('history','Church History',['historyPublished','churchHistoryLabel','churchHistoryTitle','founderName','founderBio'],'aboutFounder')
  const show=add(add(history,'label','Show Church History on About Us '),'input')
  show.type='checkbox'
  show.checked=about.historyPublished
  show.onchange=()=>{about.historyPublished=show.checked;controls()}
  text(history,'Section label','churchHistoryLabel')
  text(history,'Heading','churchHistoryTitle')
  text(history,'Founder’s name','founderName')
  text(history,'Founder biography','founderBio',10)
  add(history,'small','The founder photo is hidden on the website when it matches the pastor photo.')
  photoEditor(history,'aboutFounder','Founder photo')
  const church=section('church','Who we are',['churchLabel','churchTitle','intro'])
  text(church,'Section label','churchLabel')
  text(church,'Heading','churchTitle')
  text(church,'Introduction','intro',6)
  const purpose=section('purpose','Visions and mission',['visionsTitle','visions','missionTitle','mission'])
  text(purpose,'Vision heading','visionsTitle')
  text(purpose,'Vision statements (one per line)','visions',5)
  text(purpose,'Mission heading','missionTitle')
  text(purpose,'Mission text','mission',5)
  photoEditor(section('church-photo','Church photo',[],'aboutChurch'),'aboutChurch','Church photo')
  const pastor=section('pastor','About our pastor',['pastorLabel','pastorTitle','pastorName','bio'])
  text(pastor,'Section label','pastorLabel')
  text(pastor,'Heading','pastorTitle')
  text(pastor,'Pastor’s name','pastorName')
  text(pastor,'Biography','bio',12)
  photoEditor(section('pastor-photo','Pastor photo',[],'aboutPastor'),'aboutPastor','Pastor photo')
  const values=section('values','What matters to us',['valuesLabel','valuesTitle','values'])
  text(values,'Section label','valuesLabel')
  text(values,'Heading','valuesTitle')
  about.values.forEach((item,i)=>{
    const number='Value '+(i+1)
    input(values,number+' heading',item,'title')
    input(values,number+' description',item,'body','textarea',2000).rows=4
    const select=add(add(values,'label',number+' icon'),'select')
    for(const name of ['Cross','Person','Heart']) add(select,'option',name).value=name.toLowerCase()
    select.value=item.icon
    select.onchange=()=>{item.icon=select.value;controls()}
  })
  const links=section('links','Links at the bottom',['links'])
  add(links,'small','Use a site path starting with / or a full https:// address.')
  about.links.forEach((item,i)=>{
    input(links,'Link '+(i+1)+' text',item,'text')
    input(links,'Link '+(i+1)+' destination',item,'url','text',1024).dataset.destination='yes'
  })
  const meta=section('meta','Search and sharing',['browserTitle','description'])
  text(meta,'Browser title','browserTitle')
  text(meta,'Page description','description',3)
}
function photoEditor(parent,key,title,info){
    const card=add(parent,info?'article':'div')
    card.className='photo'
    const item=site.photos[key]
    if(info) add(card,'h3',title)
    if(info) add(card,'small',info)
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
      img.hidden=!item.src || (key==='aboutFounder' && item.src===site.photos.aboutPastor.src)
      if(!img.hidden) img.src=photos.get(item.src)?.url || '/.netlify/images?url='+item.src+'&w=640&fm=webp&q=82'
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
      notice('')
      controls()
      try {
        const saved=savedSite.photos[key]
        const next=await prepare(file,key,item.src,saved.src)
        if(next===item.src){
          notice('This photo is already selected. No upload needed.')
          return
        }
        item.src=next
        alt.value=item.alt=next===saved.src?saved.alt:''
        notice(next===saved.src?'Original photo restored.':'Photo ready. Add a description for visitors using screen readers.')
      } catch(err) {
        notice('Could not prepare this photo. '+err.message)
      } finally {
        preparing=false
        upload.value=''
        refresh()
      }
    }
    refresh()
}
function renderSlots(){
  el('slots').replaceChildren()
  for(const [key,[title,info]] of Object.entries(slotInfo)){
    photoEditor(el('slots'),key,title,info)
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
function renderGallery(){
  const fold=accordion(el('galleryFields'))
  function refresh(){
    releaseUnusedPhotos()
    renderGallery()
    controls()
  }
  for(const [id,album] of Object.entries(site.gallery)){
    const changed=()=>!same(album,savedSite.gallery[id])
    const body=fold('album-'+id,album.title+' · '+album.photos.length,changed)
    const upload=add(add(body,'label','Add photos'),'input')
    upload.type='file'
    upload.accept='image/jpeg,image/png,image/webp'
    upload.multiple=true
    upload.onchange=async()=>{
      preparing=true
      controls()
      const messages=[]
      try{
        for(const file of upload.files){
          try{
            if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose JPG, PNG or WebP.')
            const src=await prepare(file,'gallery')
            if(album.photos.some(photo=>photo.src===src)){
              messages.push(file.name+' is already in this album.')
              continue
            }
            album.photos.unshift({src,alt:'',order:-Date.now()})
          }catch(error){messages.push(file.name+' — '+error.message)}
        }
      }finally{
        preparing=false
        refresh()
        notice(messages.join(' '))
      }
    }
    const undo=add(body,'button','Undo category changes')
    const title=input(body,'Category title',album,'title')
    title.addEventListener('input',()=>{undo.hidden=!changed()})
    undo.hidden=!changed()
    undo.onclick=()=>{
      site.gallery[id]=structuredClone(savedSite.gallery[id])
      refresh()
      notice('')
    }
    const previews=add(body,'div')
    previews.className='previews'
    album.photos.forEach((item,i)=>{
      const card=add(previews,'div')
      const img=add(card,'img')
      img.loading='lazy'
      img.alt=item.alt || album.title+' photo '+(i+1)
      img.onerror=()=>{img.onerror=null;img.src=item.src}
      img.src=photos.get(item.src)?.url || '/.netlify/images?url='+item.src+'&w=360&fm=webp&q=82'
      const alt=input(card,'Photo description',item,'alt','text',220)
      alt.addEventListener('input',()=>{undo.hidden=!changed()})
      const remove=add(card,'button','Remove')
      remove.setAttribute('aria-label','Remove '+img.alt)
      remove.onclick=()=>{
        album.photos.splice(i,1)
        refresh()
        notice('')
      }
    })
  }
}
function renderSite(){
  renderPages()
  renderGallery()
  renderSlots()
  renderAbout()
  el('meetingFields').replaceChildren()
  const intro=add(el('meetingFields'),'article')
  input(intro,'Heading',site.meeting,'heading','text',50)
  input(intro,'Highlighted line',site.meeting,'accent','text',50)
  input(intro,'Service name',site.meeting,'service','text',65)
  renderTimes()
  const reading=accordion(el('readings'))
  site.sermons.forEach((sermon,i)=>{
    const card=reading('sermon-'+i,'Sermon '+(i+1)+' · '+sermon.title,()=>!same(sermon,savedSite.sermons[i]))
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
    if (field.dataset.destination){
      try {
        if(field.closest('#pages') && !field.pattern && /^#[\w-]+$/.test(field.value)) continue
        if (field.value.includes('\\') || !/^(?:\/(?![\/\\])|https:\/\/)[^\s]*$/.test(field.value) || new URL(field.value,location.origin).protocol!=='https:') throw Error()
      } catch {
        field.setCustomValidity('Enter a site path starting with / or a valid https:// address.')
      }
    }
    if (!field.checkValidity()){
      page(field.closest('.panel').id)
      const fold=field.closest('details')
      if(fold?.dataset.slug){
        el('pagePicker').value=fold.dataset.slug
        el('pagePicker').onchange()
      }
      if(fold) fold.open=true
      field.reportValidity()
      return false
    }
  }
  return true
}

// Compare the loaded draft, local edits and GitHub's current revision.
// Keep ordered lists together so a reorder cannot attach an edit to another row.
function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
function same(a,b) {
  if (a===b) return true
  if (Array.isArray(a) && Array.isArray(b)) return a.length===b.length && a.every((item,i)=>same(item,b[i]))
  return record(a) && record(b) && Object.keys(a).length===Object.keys(b).length &&
    Object.keys(a).every(key=>Object.hasOwn(b,key) && same(a[key],b[key]))
}
function mergeDraft(base,draft,latest,path) {
  if (same(base,draft)) return latest
  if (same(base,latest) || same(draft,latest)) return draft
  if ([base,draft,latest].every(record)) {
    const merged=structuredClone(latest)
    for (const key of Object.keys(draft)) {
      if (same(base[key],draft[key])) continue
      merged[key]=mergeDraft(base[key],draft[key],latest[key],path+'.'+key)
    }
    return merged
  }
  const name=path==='site.meeting.rows'?'The Sunday schedule':path
  throw Error(name+' also changed on GitHub. Nothing was published. Copy your edits, reload the admin page and review the latest version.')
}

// Upload blobs first, then publish the JSON and photos in a single commit.
// A non-fast-forward update fails if main changes while the upload is running.
async function publish() {
  if(!dirty && same(site,savedSite)) return notice('No changes to publish.')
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
    let publishedSite
    if(dirty) changes.push(['events.json',JSON.parse(original),events])
    if(site && !same(site,savedSite)){
      if(!same(site.meeting.rows,savedSite.meeting.rows)) site.meeting.rows.sort((a,b)=>a.time.localeCompare(b.time))
      changes.push(['site-content.json',savedSite,site])
    }
    for(const [path,previous,value] of changes){
      const latest=await github('contents/'+path+'?ref='+head.sha)
      const raw=new TextDecoder().decode(Uint8Array.from(atob(latest.content),c=>c.charCodeAt(0)))
      const latestValue=JSON.parse(raw)
      const isSite=path==='site-content.json'
      const merged=mergeDraft(previous,value,latestValue,isSite?'site':'Events')
      if(isSite) publishedSite=merged
      if(!same(merged,latestValue)){
        tree.push({path,mode:'100644',type:'blob',content:JSON.stringify(merged,null,2)+'\n'})
      }
    }
    releaseUnusedPhotos()
    for(const [path,photo] of photos){
      if(photo.published)continue
      notice('Uploading '+path.split('/').pop()+'…')
      const blob=await github('git/blobs',{content:photo.encoded,encoding:'base64'})
      tree.push({path:path.slice(1),mode:'100644',type:'blob',sha:blob.sha})
    }
    if(tree.length){
      const snapshot=await github('git/trees',{base_tree:head.commit.tree.sha,tree})
      const commit=await github('git/commits',{message:'Update church website content',tree:snapshot.sha,parents:[head.sha]})
      await github('git/refs/heads/main',{sha:commit.sha,force:false},'PATCH')
    }
    if(publishedSite) site=publishedSite
    for(const [path,photo] of photos){
      imageIndex[photo.source]=imageIndex[photo.output]=[path]
      photo.published=true
      delete photo.encoded
    }
    if(events)original=JSON.stringify(events)
    dirty=false
    if(site){savedSite=structuredClone(site);renderSite()}
    notice(!tree.length?'Your changes are already on GitHub.': 'Saved to GitHub. Netlify will update the website shortly.')
  }catch(err){notice(err.message)}
  finally{busy=false;controls()}
}
el('publish').onclick=publish
window.onbeforeunload=e=>{
  if(dirty||preparing||busy||!editor.hidden||(site&&!same(site,savedSite))){
    e.preventDefault()
    e.returnValue=''
  }
}
controls()
fetch('/admin/events.json',{cache:'no-store'}).then(async response=>{
  if(!response.ok) throw Error()
  original=await response.text()
  events=JSON.parse(original)
  render()
}).catch(()=>{el('list').textContent='Could not load events. Refresh to try again.'})
fetch('/admin/site-content.json',{cache:'no-store'}).then(async response=>{
  if(!response.ok) throw Error()
  site=await response.json()
  savedSite=structuredClone(site)
  renderSite()
  if(location.hash==='#performance') page('performance')
  if(location.hash==='#pages') page('pages')
  if(location.hash==='#about') page('about')
  if(location.hash==='#gallery') page('gallery')
}).catch(()=>{notice('Could not load page content. Refresh to try again.')})

// Renew only after interaction. Timers and background requests never count as activity.
const idleMs=Number(document.querySelector('meta[name="session-seconds"]').content)*1000
const sessionChannel=typeof BroadcastChannel==='function'?new BroadcastChannel('ecf-admin'):null
let lastActivity=Date.now(), lastSent=lastActivity, timer, pending, locked=false
function hideEditor(){
  locked=true
  clearTimeout(timer)
  clearTimeout(pending)
  document.body.hidden=true
  window.onbeforeunload=null
}
function leave(){
  hideEditor()
  location.replace('/admin/')
}
function expire(){
  hideEditor()
  sessionChannel?.postMessage('logout')
  const form=document.querySelector('header form')
  const action=add(form,'input')
  action.type='hidden'
  action.name='action'
  action.value='logout'
  form.submit()
}
function checkIdle(){
  if(locked) return
  clearTimeout(timer)
  const remaining=lastActivity+idleMs-Date.now()
  if(remaining<=0) return expire()
  el('idleWarning').hidden=remaining>60000
  timer=setTimeout(checkIdle,remaining>60000?remaining-60000:remaining)
}
async function renew(){
  pending=null
  if(locked || lastSent>=lastActivity || Date.now()-lastActivity>=idleMs) return
  lastSent=lastActivity
  try{
    const response=await fetch('/admin/',{method:'POST',body:new URLSearchParams({action:'activity'}),keepalive:true})
    if(response.status===401) return leave()
    if(!response.ok) throw Error()
  }catch{
    if(!locked) notice('Could not renew the session. Check your connection and copy any unsaved edits.')
  }
}
function activity(event){
  if(locked || !event.isTrusted) return
  if(!el('idleWarning').hidden && event.type==='pointermove') return
  if(el('idleWarning').contains(event.target) && event.type!=='click') return
  const now=Date.now()
  if(now-lastActivity>=idleMs) return expire()
  if(now-lastActivity<500) return
  lastActivity=now
  sessionChannel?.postMessage(now)
  checkIdle()
  // Combine bursts of typing or scrolling into one request per 15 seconds.
  if(!pending) pending=setTimeout(renew,Math.max(0,15000-(now-lastSent)))
}
for(const type of ['keydown','input','pointerdown','pointermove','touchstart','wheel','click','scroll']){
  document.addEventListener(type,activity,{capture:true,passive:true})
}
if(sessionChannel){
  sessionChannel.onmessage=({data})=>{
    if(data==='logout'){hideEditor();location.replace('/');return}
    if(typeof data==='number' && data>lastActivity){lastActivity=data;checkIdle()}
  }
  sessionChannel.postMessage(lastActivity)
}
document.querySelector('header form').addEventListener('submit',event=>{
  if ((busy || preparing || dirty || !editor.hidden || !same(site,savedSite)) &&
      !confirm('Sign out and discard unpublished changes?')) return event.preventDefault()
  hideEditor()
  sessionChannel?.postMessage('logout')
})
window.addEventListener('pageshow',event=>{if(event.persisted) leave()})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden) renew()
  else checkIdle()
})
checkIdle()

// Public checks are read-only. A rebuild commits only a run ID, never local drafts.
const publicOrigin='https://elshaddaichurchofgod.in'
const paths=['/','/about-us/','/home-groups/','/kids-teens/','/church-retreat/','/gallery/','/explore/','/reach-out/']
async function inspectPublicSite(){
  const issues=new Set(), pages=new Map(), assets=new Set(), titles=new Set()
  const read=async path=>{
    const r=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(15000)})
    if(!r.ok) throw Error(path+' returned '+r.status)
    return r.text()
  }
  const sitemap=await read('/sitemap.xml').catch(()=>'')
  const robots=await read('/robots.txt').catch(()=>'')
  if(!robots.split(/\r?\n/).some(line=>line.trim()==='Sitemap: '+publicOrigin+'/sitemap.xml')) issues.add('robots.txt needs the production sitemap.')
  let count=0
  await Promise.all(paths.map(async path=>{
    try{
      const doc=new DOMParser().parseFromString(await read(path),'text/html')
      pages.set(path,doc)
      const title=doc.title.trim()
      if(!title||titles.has(title))issues.add(path+' needs a unique title.')
      titles.add(title)
      if(!doc.querySelector('meta[name="description"]')?.content.trim())issues.add(path+' needs a search description.')
      const url=doc.querySelector('link[rel=canonical]')?.href
      if(doc.querySelector('meta[property="og:url"]')?.content!==publicOrigin+path ||
         !doc.querySelector('meta[property="og:image"]')?.content.startsWith(publicOrigin+'/'))issues.add(path+' needs production sharing URLs.')
      if(url!==publicOrigin+path||!sitemap.includes('<loc>'+url+'</loc>'))issues.add(path+' has a canonical URL or sitemap mismatch.')
      if(doc.querySelectorAll('h1').length!==1)issues.add(path+' should have one main heading.')
      for(const img of doc.querySelectorAll('main img[src],main img[data-set]')){
        if(img.closest('noscript'))continue
        count++
        const preview=(img.srcset||img.dataset.set||'').split(' ')[0]
        if(preview.startsWith('/responsive/'))assets.add(preview)
        if(!img.hasAttribute('width')||!img.hasAttribute('height'))issues.add(path+' has a photo without reserved dimensions.')
        if(!img.hasAttribute('alt'))issues.add(path+' has a photo without an alt attribute.')
        if(!img.srcset&&!img.dataset.set)issues.add(path+' has a photo without responsive sizes.')
      }
      for(const item of doc.querySelectorAll('img[src],script[src],link[rel=stylesheet],a[data-category]')){
        const raw=item.getAttribute('src')||item.getAttribute('href')
        if(!raw)continue
        const u=new URL(raw,location.origin+path)
        if(u.origin===location.origin && /\.(webp|avif|png|jpe?g|css|js)$/i.test(u.pathname))assets.add(u.pathname)
      }
    }catch{issues.add(path+' could not be checked.')}
  }))
  for(const [path,doc] of pages){
    for(const a of doc.querySelectorAll('a[href]')){
      let u,fragment
      try{
        u=new URL(a.getAttribute('href'),location.origin+path)
        fragment=decodeURIComponent(u.hash.slice(1))
      }catch{issues.add(path+' contains an invalid link.');continue}
      if(u.origin!==location.origin||/\.[a-z0-9]+$/i.test(u.pathname))continue
      const dest=pages.get(u.pathname)
      if(!dest||u.hash&&!dest.getElementById(fragment))issues.add(path+' links to a missing page or section at '+u.pathname+u.hash)
    }
  }
  const queue=[...assets]
  await Promise.all(Array.from({length:4},async()=>{
    while(queue.length){
      const path=queue.pop()
      try{
        const r=await fetch(path,{method:'HEAD',cache:'no-cache',signal:AbortSignal.timeout(10000)})
        if(!r.ok||r.headers.get('content-type')?.includes('text/html'))issues.add(path+' is unavailable.')
      }catch{issues.add('Could not verify '+path)}
    }
  }))
  add(el('checks'),'p',pages.size+' of '+paths.length+' pages checked · '+count+' photo placements · '+assets.size+' files tested')
  add(el('checks'),'strong',issues.size?issues.size+(issues.size===1?' item to review':' items to review'):'No issues found in these checks.')
  const list=add(el('checks'),'ul')
  for(const message of issues)add(list,'li',message)
}

el('runOptimization').onclick=async()=>{
  const runButton=el('runOptimization'), progress=el('runStatus')
  if(location.origin!==publicOrigin)return progress.textContent='Open the production admin link above to check the live site.'
  const token=el('runKey').value.trim()
  el('runKey').value=''
  el('checks').replaceChildren()
  runButton.disabled=true
  runButton.textContent='Running…'
  let requested=false
  try{
    const report=async()=>{
      const r=await fetch('/optimization.json',{cache:'no-store',signal:AbortSignal.timeout(12000)})
      if(!r.ok)throw Error('Build report unavailable.')
      return r.json()
    }
    if(token){
      progress.textContent='Requesting a new build on GitHub…'
      const run=crypto.randomUUID()
      const marker=endpoint+'contents/.optimization.json'
      async function github(method,body){
        const r=await fetch(marker,{method,body,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000),
          headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'}})
        if(method==='GET'&&r.status===404)return {}
        if(!r.ok)throw Error('GitHub returned '+r.status+'. Check your publishing token and try again.')
        return r.json()
      }
      const {sha}=await github('GET')
      await github('PUT',JSON.stringify({sha,branch:'main',message:'Regenerate public images and search metadata',content:btoa(JSON.stringify({run})+'\n')}))
      requested=true
      progress.textContent='Waiting for Netlify to publish the optimized site…'
      const deadline=Date.now()+150000
      while(!locked){
        await new Promise(resolve=>setTimeout(resolve,5000))
        if((await report().catch(()=>null))?.run===run)break
        if(Date.now()>deadline)throw Error('Build requested but deployment is unconfirmed. Check Netlify, then run without a token.')
      }
      if(locked)return
    }
    progress.textContent='Checking photos, search metadata, links and site files…'
    const data=await report().catch(()=>null)
    if(data && data.origin!==publicOrigin) throw Error('This build report does not match the production domain.')
    if(data)add(el('checks'),'p','Last build · '+new Date(data.built).toLocaleString()+' · '+data.photos+' photos processed into '+data.versions+' image sizes across the site.')
    else add(el('checks'),'p','The latest build report is unavailable.')
    await inspectPublicSite()
    progress.textContent=requested?'New build published and checked.':'Live checks finished. No rebuild requested.'
  }catch(error){progress.textContent=error.message}
  finally{runButton.disabled=false;runButton.textContent='Run'}
}
