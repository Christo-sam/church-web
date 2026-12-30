const password = document.getElementById('password')
const toggle = document.querySelector('[aria-controls="password"]')
function reveal(visible) {
  password.type = visible ? 'text' : 'password'
  toggle.setAttribute('aria-label', visible ? 'Hide password' : 'Show password')
}
toggle.hidden = false
toggle.addEventListener('click', () => reveal(password.type === 'password'))
const submit = password.form.querySelector('[type="submit"]')
function loading(busy) {
  reveal(false)
  toggle.disabled = busy
  submit.disabled = busy
  submit.textContent = busy ? 'Signing in…' : 'Sign in'
  password.form.setAttribute('aria-busy',String(busy))
}
password.form.addEventListener('submit', event => {
  if (submit.disabled) return event.preventDefault()
  document.querySelector('[role="alert"]').textContent = ''
  loading(true)
})
window.addEventListener('pageshow', () => loading(false))
