const password = document.getElementById('password')
const toggle = document.querySelector('[aria-controls="password"]')
function reveal(visible) {
  password.type = visible ? 'text' : 'password'
  toggle.setAttribute('aria-label', visible ? 'Hide password' : 'Show password')
}
toggle.hidden = false
toggle.addEventListener('click', () => reveal(password.type === 'password'))
password.form.addEventListener('submit', () => reveal(false))
window.addEventListener('pageshow', () => reveal(false))
