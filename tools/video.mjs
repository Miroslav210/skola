// Použitie: SKOLA_USER=.. SKOLA_PASS=.. node tools/video.mjs cesta/k/videu.mp4 nazov
// Zašifruje mp4 do data/videos/<nazov>.bin (AAD "video:<nazov>").
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { session, ROOT, die } from './lib.mjs';
import { encryptBytes } from '../assets/crypto.js';
const [src, name] = process.argv.slice(2);
if (!src || !/^[a-z0-9-]+$/.test(name || '')) die('použitie: node tools/video.mjs video.mp4 nazov-bez-medzier');
const s = await session();
const out = encryptBytes(s.key, 'video:' + name, new Uint8Array(readFileSync(src)));
mkdirSync(ROOT + 'data/videos', { recursive: true });
writeFileSync(ROOT + `data/videos/${name}.bin`, await out);
console.log('ok data/videos/' + name + '.bin');
