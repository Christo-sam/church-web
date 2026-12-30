import { readFileSync } from 'node:fs'
import { createPrivateKey, createPublicKey, randomBytes, scrypt, sign, verify } from 'node:crypto'
import { promisify } from 'node:util'

export const config = {
  path: ['/admin','/admin/*'],
  rateLimit: {action:'rate_limit', aggregateBy:['ip','domain'], windowSize:60, windowLimit:60}
}
const lifetime = 4*60*60
const cookie = '__Host-ecf_admin'
const salt = 'beb63863400a18ae4a61821030516d9b5fed67e2e682591c'
const verifier = createPublicKey({key:Buffer.from('MCowBQYDK2VwAyEAfnEI1WUoaGSritR7uAo9MYceNmEuEUdTlvfSqEKot50=','base64'),format:'der',type:'spki'})
const read = path => readFileSync(path,'utf8')
const headers = {
  'Cache-Control':'private, no-store',
  'Netlify-CDN-Cache-Control':'no-store',
  'X-Robots-Tag':'noindex, nofollow',
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'same-origin',
  'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self' blob:; connect-src 'self' https://api.github.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
}
function reply(body,status=200,type='text/html',extra={}){
  return new Response(body,{status,headers:{...headers,'Content-Type':type+'; charset=utf-8',...extra}})
}
function redirect(value=''){
  return reply(null,303,'text/html',{Location:'/admin/','Set-Cookie':
    cookie+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+(value?lifetime:0)})
}
function login(failed=false){
  return reply(read('admin/login.html').replace('LOGIN_ERROR',failed?'Incorrect username or password. Try again.':''),failed?401:200)
}
// The password unlocks an Ed25519 signing key in memory for this request.
// Only its public verification key and random scrypt salt are deployed.
async function signIn(form,host){
  const password=form.get('password') || ''
  if(!password || password.length>256) return login(true)
  const seed=await promisify(scrypt)(password,salt,32,{N:131072,r:8,p:1,maxmem:192*1024*1024})
  const privateKey=createPrivateKey({format:'der',type:'pkcs8',key:Buffer.concat([
    Buffer.from('302e020100300506032b657004220420','hex'),seed
  ])})
  if(!verifier.equals(createPublicKey(privateKey)) || form.get('username')!=='ECFAdmin') return login(true)
  const payload=(Date.now()+lifetime*1000)+'.'+randomBytes(16).toString('hex')
  const signature=sign(null,Buffer.from(host+'|'+payload),privateKey)
  return redirect(payload+'.'+signature.toString('base64url'))
}
function session(request,host){
  const entry=(request.headers.get('cookie')||'').split(/;\s*/).find(v=>v.startsWith(cookie+'='))
  const value=entry?.slice(cookie.length+1)
  if(!value || !/^\d{13}\.[a-f0-9]{32}\.[\w-]{86}$/.test(value)) return 0
  const [expiry,nonce,signature]=value.split('.')
  if(Number(expiry)<=Date.now()) return 0
  return verify(null,Buffer.from(host+'|'+expiry+'.'+nonce),verifier,Buffer.from(signature,'base64url')) ? Number(expiry) : 0
}
export default async function handler(request){
  const url=new URL(request.url)
  const path=url.pathname
  if(path==='/admin') return reply(null,302,'text/html',{Location:'/admin/'})
  if(request.method==='POST' && path==='/admin/'){
    if(request.headers.get('origin')!==url.origin ||
       !request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')) return reply('Forbidden',403)
    const body=await request.text()
    if(body.length>4096) return reply('Request too large',413)
    const form=new URLSearchParams(body)
    return form.get('action')==='logout'?redirect():signIn(form,url.host)
  }
  if(!['GET','HEAD'].includes(request.method)) return reply('Method not allowed',405)
  const expiry=session(request,url.host)
  if(path==='/admin/' || path==='/admin/index.html'){
    return expiry ? reply(read('admin/index.html').replace('SESSION_SECONDS',String(Math.floor((expiry-Date.now())/1000)))) : login()
  }
  if(path==='/admin/login.js') return reply(read('admin/login.js'),200,'text/javascript')
  if(!expiry) return reply('Sign in required',401,'text/plain')
  if(path==='/admin/admin.js') return reply(read('admin/admin.js'),200,'text/javascript')
  if(path==='/admin/photo-index.json') return reply(read('admin/photo-index.json'),200,'application/json')
  if(path==='/admin/site-content.json') return reply(read('site-content.json'),200,'application/json')
  if(path==='/admin/events.json') return reply(read('events.json'),200,'application/json')
  return reply('Not found',404)
}
