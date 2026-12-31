// Shared by the events carousel and gallery viewer. Call after decoding the next image.
async function slideBetween(slide,card,step){
  const outgoing=slide.lastElementChild
  if(!step || !outgoing || matchMedia('(prefers-reduced-motion: reduce)').matches || !card.animate){
    slide.replaceChildren(card)
    return
  }
  outgoing.inert = true
  outgoing.setAttribute('aria-hidden','true')
  slide.append(card)
  const timing = {duration:580, easing:'cubic-bezier(.45,0,.2,1)', fill:'both'}
  const center = {transform:'translateX(0)'}
  const enter = card.animate([{transform:'translateX('+step*100+'%)'},center],timing)
  const exit = outgoing.animate([center,{transform:'translateX('+step*(-100)+'%)'}],timing)
  await Promise.allSettled([enter.finished,exit.finished])
  outgoing.remove()
  enter.cancel()
  exit.cancel()
}
