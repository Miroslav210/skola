// Pridá alebo prepíše používateľa. Treba prihlásenie existujúceho admina.
// Použitie: SKOLA_USER=... SKOLA_PASS=... node tools/adduser.mjs <meno> <user|admin> [heslo]
// Bez hesla sa vygeneruje náhodné a vypíše sa.
import { makeUserEntry, encryptText, decryptText } from '../assets/crypto.js';
import { rj, wj, die, session, genPassword } from './lib.mjs';

const [name, role = 'user', given] = process.argv.slice(2);
if (!name || !['user', 'admin'].includes(role)) die('node tools/adduser.mjs <meno> <user|admin> [heslo]');
const s = await session();
if (s.role !== 'admin') die('tento účet nie je admin');
const pass = given || genPassword();
if (pass.length < 10) die('heslo musí mať aspoň 10 znakov');
const users = rj('data/users.json');
let roster = [];
try { roster = JSON.parse(await decryptText(s.key, 'roster', users.roster)); } catch {}
const { id, entry } = await makeUserEntry(name, pass, s.key, role, users.iter);
users.users[id] = entry;
roster = roster.filter((r) => r.id !== id).concat({ id, name, role });
users.roster = await encryptText(s.key, 'roster', JSON.stringify(roster));
wj('data/users.json', users);
console.log(`Používateľ ${name} (${role}) uložený.` + (given ? '' : `\nHeslo: ${pass}`));
