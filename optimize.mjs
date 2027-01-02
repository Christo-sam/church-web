// Finalize only the public build. Never rewrite the editor's content or original photos.
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
const origin='https://elshaddaichurchofgod.in'
const sections={
  'about-us':'About Us',gallery:'Gallery',explore:'Explore Indore',
  'home-groups':'Home Groups','reach-out':'Reach Out',
  'kids-teens':'Kids and Teens','church-retreat':'Church Retreat'
}
export function finishBuild(pages,variants,pictures){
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
    const label=sections[page.split('/')[0]]
    if(label){
      const schema={
        '@context':'https://schema.org','@type':'BreadcrumbList',
        itemListElement:[
          {'@type':'ListItem',position:1,name:'Home',item:origin+'/'},
          {'@type':'ListItem',position:2,name:label,item:url}
        ]
      }
      ensure(/<script id="breadcrumbs"[^>]*>[\s\S]*?<\/script>/,
        '<script id="breadcrumbs" type="application/ld+json">'+JSON.stringify(schema)+'</script>')
    }
    // Fix old links to public pages that moved from .html to directory URLs.
    html=html.replace(/(<a\b[^>]*? href=")\/([a-z-]+)\.html(?=["?#])/gi,
      (match,prefix,name)=>pages.includes(name+'/index.html')?prefix+'/'+name+'/':match)
    writeFileSync(file,html)
  }
  writeFileSync('dist/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
    urls.map(url=>'  <url><loc>'+url+'</loc></url>').join('\n')+'\n</urlset>\n')
  writeFileSync('dist/robots.txt',readFileSync('dist/robots.txt','utf8').replace(/^Sitemap:.*$/m,'Sitemap: '+origin+'/sitemap.xml'))
  const run=existsSync('.optimization.json')?JSON.parse(readFileSync('.optimization.json','utf8')).run:null
  const outputs=new Set([...variants.values()].flatMap(v=>v.sizes.map(s=>s.url)))
  const originals=new Set(variants.keys())
  for(const {path,set} of pictures){
    originals.add('/'+path)
    for(const item of set.split(', ')) outputs.add(item.split(' ')[0])
  }
  writeFileSync('dist/optimization.json',JSON.stringify({origin,run,built:new Date().toISOString(),
    pages:pages.length,photos:originals.size,versions:outputs.size}))
}
