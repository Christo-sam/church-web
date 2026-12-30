// Shared public header. Edit each link once for both menus.
// Column order controls the full-screen menu. The optional third value
// sets the link's position in the desktop bar. Omit it for menu-only links.
const columns = [
  ['ElShaddai Church', [
    ['Home', '#home', 1],
    ['About Us', '#about', 2],
    ['Community', '#community', 4],
    ['Sermons', '#sermons', 5],
    ['Gallery', '/gallery/', 6],
    ['Reach Out', '/reach-out/']
  ]],
  ['Gather and Grow', [
    ['Sundays', '#sundays', 3],
    ['Home Groups', '/home-groups/'],
    ['Kids and Teens', '/kids-teens/'],
    ['Serve With Us', '#serve'],
    ['Church Retreat', '/church-retreat/'],
    ['Explore Indore', '/explore/']
  ]]
]

const communityPages = ['/home-groups/', '/kids-teens/', '/church-retreat/']
const desktop = columns.flatMap(([, links]) => links)
  .filter(([, , position]) => position)
  .sort((a, b) => a[2] - b[2])

export function navigation(page) {
  const href = target => page !== '/' && target.startsWith('#') ? '/' + target : target
  const section = page === '/' ? '#home' : communityPages.includes(page) ? '#community' : null
  function link([label, target], inBar = false) {
    const current = target === page ? 'page' : inBar && target === section ? 'location' : null
    const active = current ? ` aria-current="${current}"` : ''
    return `<a href="${href(target)}"${active}>${label}</a>`
  }
  const menu = columns.map(([heading, links]) => `
    <div class="menu-column"><div class="menu-title">${heading}</div>
      ${links.map(item => link(item)).join('\n      ')}
    </div>`).join('')
  return `<header>
<a class="brand" href="${href('#home')}"><img src="/assets/seal-192.webp" width="62" height="62" alt=""><span>ElShaddai <small>Church of God Foundation</small></span></a>
<nav class="desktop-nav" aria-label="Main navigation">${desktop.map(item => link(item, true)).join('')}</nav>
<button type="button" id="menu" aria-controls="links" aria-expanded="false" aria-label="Open menu"></button>
<nav id="links" aria-label="Main navigation" inert>
  <div class="menu-inner">
    <div class="menu-columns">${menu}
    </div>
    <div class="menu-art" aria-hidden="true">
      <div><em>Hope</em>has a name.</div>
      <svg viewBox="0 0 190 106" fill="none" stroke="currentColor" stroke-width="1.25">
        <path d="M0 104H71V54L109 23L147 54V104H190M63 54L109 16L155 54M109 17V0M102 6H116M71 104H98V80a11 11 0 0 1 22 0V104H147M103 104V80a6 6 0 0 1 12 0V104"/>
        <circle cx="109" cy="49" r="9"/><path d="M100 49H118M109 40V58"/>
      </svg>
    </div>
  </div>
</nav>
</header>`
}
