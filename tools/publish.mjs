// Zašifruje lekcie zo src/*.html a aktualizuje data/lessons.json. Mení len to, čo sa zmenilo.
// Prvý riadok každého súboru: <!--meta {"id":"...","title":"...","subject":"siete","date":null,"kind":"...","tag":"...","desc":"..."} -->
// Nový predmet: do meta pridaj "newSubject":{"name":"Ekonomika","color":"#e8b04a"}.
// Odstránenie lekcie: node tools/publish.mjs --remove <id>
import { readFileSync, readdirSync, existsSync, unlinkSync } from 'node:fs';
import { encryptText, decryptText } from '../assets/crypto.js';
import { ROOT, rj, wj, die, session } from './lib.mjs';

const s = await session();
const data = rj('data/lessons.json');
const args = process.argv.slice(2);

if (args[0] === '--remove') {
  const id = args[1];
  data.lessons = data.lessons.filter((l) => l.id !== id);
  try { unlinkSync(`${ROOT}data/lessons/${id}.json`); } catch {}
  wj('data/lessons.json', data);
  console.log('odstránené:', id);
  process.exit(0);
}

let changed = 0;
for (const f of readdirSync(ROOT + 'src').filter((x) => x.endsWith('.html'))) {
  const raw = readFileSync(`${ROOT}src/${f}`, 'utf8');
  const m = raw.match(/^<!--meta (\{.*\}) -->\r?\n/);
  if (!m) die(`${f}: chýba prvý riadok <!--meta {...} -->`);
  const meta = JSON.parse(m[1]);
  const html = raw.slice(m[0].length);
  if (f !== meta.id + '.html') die(`${f}: id v meta (${meta.id}) sa musí zhodovať s názvom súboru`);
  if (!/^[a-z0-9][a-z0-9-]{0,59}$/.test(meta.id)) die(`${f}: neplatné id`);
  if (meta.newSubject) { data.subjects[meta.subject] = meta.newSubject; delete meta.newSubject; }
  if (!data.subjects[meta.subject]) die(`${f}: neznámy predmet „${meta.subject}“ (použi newSubject)`);
  const entry = { id: meta.id, title: meta.title, subject: meta.subject, date: meta.date ?? null, kind: meta.kind || '', tag: meta.tag || '', desc: meta.desc || '' };
  for (const k of ['course', 'module', 'features']) if (meta[k] != null) entry[k] = meta[k];

  const path = `data/lessons/${meta.id}.json`;
  let same = false;
  if (existsSync(ROOT + path)) { try { same = (await decryptText(s.key, 'lesson:' + meta.id, rj(path))) === html; } catch {} }
  const i = data.lessons.findIndex((l) => l.id === meta.id);
  const metaSame = i >= 0 && JSON.stringify(data.lessons[i]) === JSON.stringify(entry);
  if (same && metaSame) { console.log('bez zmeny :', meta.id); continue; }
  if (!same) wj(path, await encryptText(s.key, 'lesson:' + meta.id, html));
  if (i >= 0) data.lessons[i] = entry; else data.lessons.push(entry);
  changed++;
  console.log(i >= 0 ? 'upravené  :' : 'pridané   :', meta.id);
}
wj('data/lessons.json', data);
console.log(changed ? `Hotovo (${changed}).` : 'Nič sa nezmenilo.');
