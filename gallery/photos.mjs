// Photos can belong to more than one category. Show each original once in All Photos.
export function albums(gallery){
  const entries=new Map()
  const categories={}
  for(const [id,album] of Object.entries(gallery)){
    if(!/^[a-z]+$/.test(id)) throw Error('Invalid gallery category')
    categories[id]=album.title
    for(const {src,alt,order} of album.photos){
      if(!/^\/(?:[\w-]+\/)*[\w-]+\.(?:jpg|jpeg|png|webp|avif)$/i.test(src)) throw Error('Invalid gallery image')
      if(!entries.has(src)) entries.set(src,{path:src.slice(1),alt:alt.trim()||album.title,order,groups:[]})
      entries.get(src).groups.push(id)
    }
  }
  const pictures=[...entries.values()].sort((a,b)=>a.order-b.order)
  return {categories,pictures}
}
