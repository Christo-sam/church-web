// Shared markup for all public pages. Use root-relative paths for internal links.
{
  const template = document.createElement('template')
  template.innerHTML = `<footer id="contact">
  <h2 class="declaration"><em>Hope</em> <span>has a name.</span></h2>
  <div class="foot-links">
    <div>
      <h3>El-Shaddai Church</h3>
      <a href="/#home">Home</a>
      <a href="/about-us/">About us</a>
      <a href="/#sermons">Sermons</a>
      <a href="/reach-out/">Reach out</a>
    </div>
    <div>
      <h3>Gather and grow</h3>
      <a href="/#sundays">Sundays</a>
      <a href="/home-groups/">Home Groups</a>
      <a href="/kids-teens/">Kids + Teens</a>
      <a href="/#community">Community</a>
      <a href="/gallery/">Gallery</a>
      <a href="/church-retreat/">Church Retreat</a>
    </div>
    <div class="foot-connect">
      <h3>Connect with us</h3>
      <div class="foot-icons">
        <a href="https://www.instagram.com/El.ShaddaiChurch/" target="_blank" rel="noopener noreferrer" aria-label="El-Shaddai Church on Instagram" title="Instagram"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="17.9" cy="6.2" r="1.2" fill="currentColor" stroke="none"/></svg></a>
        <a href="https://www.youtube.com/@ElShaddaiChurchIndore" target="_blank" rel="noopener noreferrer" aria-label="El-Shaddai Church Indore on YouTube" title="YouTube"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M12 4C2 4 1 4 1 12s1 8 11 8 11 0 11-8-1-8-11-8ZM10 8.5v7l6-3.5Z"/></svg></a>
        <a href="mailto:indoregospelchurch@gmail.com" aria-label="Email indoregospelchurch@gmail.com" title="indoregospelchurch@gmail.com"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4.5" width="20" height="15" rx="2"/><path d="m3 6 9 7 9-7"/></svg></a>
        <a href="https://maps.app.goo.gl/4JzA8i3YwSrkk5Y79?g_st=ic" target="_blank" rel="noopener" aria-label="Find us on Google Maps" title="Google Maps"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/></svg></a>
      </div>
    </div>
    <div class="copyright">© 2026 El-Shaddai Church of God Foundation</div>
  </div>
</footer>`
  const footer = template.content.firstElementChild
  document.currentScript.replaceWith(footer)
  for (const link of footer.querySelectorAll('a')) {
    if (link.origin !== location.origin || link.pathname !== location.pathname) continue
    if (link.hash) link.setAttribute('href', link.hash)
    else link.setAttribute('aria-current', 'page')
  }
}
