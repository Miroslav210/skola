import { login } from './crypto.js?v=3';

const KEY = 'skola.session';
export const getSession = () => {
  try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch { return null; }
};
export const setSession = (s) => { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch {} };
export const logout = () => { try { sessionStorage.removeItem(KEY); } catch {} };

export async function getJson(path) {
  const r = await fetch(path, { cache: 'no-cache' });
  if (!r.ok) throw new Error(path + ' ' + r.status);
  return r.json();
}

// Vykreslí prihlasovací formulár do `el`; po úspechu zavolá onOk(session).
export function mountLogin(el, onOk, { title = 'Prihlásenie', hint = 'Obsah je zašifrovaný. Zadaj meno a heslo.' } = {}) {
  el.innerHTML = `
    <form class="card login" autocomplete="on">
      <h2></h2><p></p>
      <label for="u">Meno</label>
      <input id="u" name="username" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" required>
      <label for="p">Heslo</label>
      <input id="p" name="password" type="password" autocomplete="current-password" required>
      <button class="btn" type="submit">Prihlásiť sa</button>
      <div class="err" role="alert"></div>
    </form>`;
  el.querySelector('h2').textContent = title;
  el.querySelector('p').textContent = hint;
  const form = el.querySelector('form');
  const err = el.querySelector('.err');
  const btn = el.querySelector('button');
  el.querySelector('#u').focus();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.textContent = '';
    btn.disabled = true;
    btn.textContent = 'Overujem…';
    try {
      const users = await getJson('data/users.json');
      const s = await login(users, form.username.value, form.password.value);
      setSession(s);
      onOk(s);
    } catch (x) {
      err.textContent = x.message === 'bad' ? 'Nesprávne meno alebo heslo.' : 'Nepodarilo sa načítať údaje. Skús to znova.';
      btn.disabled = false;
      btn.textContent = 'Prihlásiť sa';
      form.password.value = '';
      form.password.focus();
    }
  });
}
