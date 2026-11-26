const login = document.getElementById('osu-login');
const logout = document.getElementById('osu-logout');
const recap = document.getElementById('open-recap');
const status = document.getElementById('account-status');

function rememberReport() {
  try { sessionStorage.setItem('ayim-report', location.search + location.hash); } catch {}
}
login.addEventListener('click', rememberReport);
recap.addEventListener('click', rememberReport);

async function loadAccount() {
  try {
    const response = await fetch('/api/session');
    if (!response.ok) throw new Error();
    const {user, loginEnabled} = await response.json();
    recap.hidden = !user && loginEnabled;
    logout.hidden = !user;
    login.hidden = !!user;
    if (user) recap.textContent = user.username + ' · Year in review';
  } catch { status.textContent = 'Could not check your login.'; }
}
logout.addEventListener('click', async () => {
  logout.disabled = true;
  try {
    const response = await fetch('/auth/osu/logout', {method:'POST'});
    if (!response.ok) throw new Error();
    location.reload();
  } catch { status.textContent = 'Could not log out. Try again.'; logout.disabled = false; }
});
loadAccount();
window.addEventListener('pageshow', event => { if (event.persisted) loadAccount(); });
