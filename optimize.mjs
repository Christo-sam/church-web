// Finalize only the public build. Never rewrite the editor's content or original photos.
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
const origin='https://elshaddaichurchofgod.netlify.app'
export function finishBuild(pages,variants){
  const urls=[]
  for(const page of pages){
    const file='dist/'+page
    let html=readFileSync(file,'utf8')
    const url=origin+'/'+page.replace(/index\.html$/,'')
    urls.push(url)
    const title=html.match(/<title>(.*?)<\/title>/i)?.[1]?.replaceAll('"','&quot;')
    const description=html.match(/<meta name="description" content="([^"]*)"/i)?.[1]
    function ensure(pattern,tag){
      if(html.match(pattern))html=html.replace(pattern,()=>tag)
      else html=html.replace('</head>',()=>tag+'\n</head>')
    }
    ensure(/<link rel="canonical"[^>]*>/i,'<link rel="canonical" href="'+url+'">')
    for(const [key,value] of Object.entries({url,title,description})){
      if(value)ensure(new RegExp('<meta property="og:'+key+'"[^>]*>','i'),
        '<meta property="og:'+key+'" content="'+value+'">')
    }
    if(!html.includes('name="twitter:card"'))html=html.replace('</head>','<meta name="twitter:card" content="summary_large_image">\n</head>')
    // Fix old links to public pages that moved from .html to directory URLs.
    html=html.replace(/(<a\b[^>]*? href=")\/([a-z-]+)\.html(?=["?#])/gi,
      (match,prefix,name)=>pages.includes(name+'/index.html')?prefix+'/'+name+'/':match)
    writeFileSync(file,html)
  }
  writeFileSync('dist/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
    urls.map(url=>'  <url><loc>'+url+'</loc></url>').join('\n')+'\n</urlset>\n')
  const run=existsSync('.optimization.json')?JSON.parse(readFileSync('.optimization.json','utf8')).run:null
  const outputs=new Set([...variants.values()].flatMap(v=>v.sizes.map(s=>s.url)))
  writeFileSync('dist/optimization.json',JSON.stringify({run,built:new Date().toISOString(),
    pages:pages.length,photos:variants.size,versions:outputs.size}))
}
