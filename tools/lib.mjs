import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname } from 'node:path';
import { login } from '../assets/crypto.js';

export const ROOT = new URL('..', import.meta.url).pathname;
export const rj = (p) => JSON.parse(readFileSync(ROOT + p, 'utf8'));
export const wj = (p, o) => { mkdirSync(dirname(ROOT + p), { recursive: true }); writeFileSync(ROOT + p, JSON.stringify(o, null, 2) + '\n'); };
export const die = (m) => { console.error('Chyba: ' + m); process.exit(1); };

// Prihlásenie cez SKOLA_USER a SKOLA_PASS (premenné prostredia, nikdy nie v repozitári).
export async function session() {
  const u = process.env.SKOLA_USER, p = process.env.SKOLA_PASS;
  if (!u || !p) die('nastav SKOLA_USER a SKOLA_PASS');
  try { return await login(rj('data/users.json'), u, p); } catch { die('nesprávne meno alebo heslo'); }
}

const A = 'abcdefghjkmnpqrstuvwxyz23456789';
export const genPassword = () => Array.from({ length: 4 }, () => Array.from(randomBytes(4), (b) => A[b % A.length]).join('')).join('-');
