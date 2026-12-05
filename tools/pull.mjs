// Stiahne a dešifruje všetky lekcie do priečinka src/ (ten sa nikdy necommituje).
// Použitie: SKOLA_USER=... SKOLA_PASS=... node tools/pull.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { decryptText } from '../assets/crypto.js';
import { ROOT, rj, session } from './lib.mjs';

const s = await session();
const { lessons } = rj('data/lessons.json');
mkdirSync(ROOT + 'src', { recursive: true });
for (const l of lessons) {
  const html = await decryptText(s.key, 'lesson:' + l.id, rj(`data/lessons/${l.id}.json`));
  writeFileSync(`${ROOT}src/${l.id}.html`, `<!--meta ${JSON.stringify(l)} -->\n${html}`);
  console.log('src/' + l.id + '.html');
}
