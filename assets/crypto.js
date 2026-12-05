// Spoločné šifrovanie pre prehliadač aj Node (WebCrypto).
// Obsah lekcií je zašifrovaný jedným náhodným kľúčom (AES-256-GCM).
// Ten kľúč je pre každého používateľa zabalený jeho heslom (PBKDF2-SHA256).
const C = globalThis.crypto ?? (await import('node:crypto')).webcrypto;
const enc = new TextEncoder();
const dec = new TextDecoder();

export const ITER = 600000;

export const b64 = (buf) => {
  const u = new Uint8Array(buf);
  let s = '';
  for (const c of u) s += String.fromCharCode(c);
  return btoa(s);
};
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const rand = (n) => C.getRandomValues(new Uint8Array(n));

export async function userId(name) {
  const norm = name.normalize('NFC').trim().toLowerCase();
  const h = await C.subtle.digest('SHA-256', enc.encode('skola:' + norm));
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

async function deriveKek(password, saltB64, iter) {
  const km = await C.subtle.importKey('raw', enc.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return C.subtle.deriveKey(
    { name: 'PBKDF2', salt: unb64(saltB64), iterations: iter, hash: 'SHA-256' },
    km,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function aesEncrypt(key, bytes, aad) {
  const iv = rand(12);
  const ct = await C.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, key, bytes);
  return { iv: b64(iv), ct: b64(ct) };
}
async function aesDecrypt(key, obj, aad) {
  const pt = await C.subtle.decrypt(
    { name: 'AES-GCM', iv: unb64(obj.iv), additionalData: enc.encode(aad) },
    key,
    unb64(obj.ct)
  );
  return new Uint8Array(pt);
}

export const newContentKey = () => b64(rand(32));
const importContentKey = (keyB64) => C.subtle.importKey('raw', unb64(keyB64), 'AES-GCM', false, ['encrypt', 'decrypt']);

// ---- používatelia ----
export async function makeUserEntry(name, password, keyB64, role = 'user', iter = ITER) {
  const salt = b64(rand(16));
  const kek = await deriveKek(password, salt, iter);
  const payload = enc.encode(JSON.stringify({ k: keyB64, role, name: name.trim() }));
  const id = await userId(name);
  const wrapped = await aesEncrypt(kek, payload, 'user:' + id);
  return { id, entry: { salt, ...wrapped } };
}

export async function login(usersFile, name, password) {
  const id = await userId(name);
  const entry = usersFile.users[id];
  if (!entry) throw new Error('bad');
  try {
    const kek = await deriveKek(password, entry.salt, usersFile.iter);
    const pt = await aesDecrypt(kek, entry, 'user:' + id);
    const { k, role, name: n } = JSON.parse(dec.decode(pt));
    return { key: k, role, name: n, id };
  } catch {
    throw new Error('bad');
  }
}

// ---- obsah ----
export async function encryptText(keyB64, aad, text) {
  const key = await importContentKey(keyB64);
  return { v: 1, ...(await aesEncrypt(key, enc.encode(text), aad)) };
}
export async function decryptText(keyB64, aad, obj) {
  const key = await importContentKey(keyB64);
  return dec.decode(await aesDecrypt(key, obj, aad));
}

// ---- binárne súbory (video): výsledok = 12 B iv + šifrovaný text ----
export async function encryptBytes(keyB64, aad, bytes) {
  const key = await importContentKey(keyB64);
  const iv = rand(12);
  const ct = new Uint8Array(await C.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, key, bytes));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv, 0); out.set(ct, 12);
  return out;
}
export async function decryptBytes(keyB64, aad, data) {
  const key = await importContentKey(keyB64);
  const u = data instanceof Uint8Array ? data : new Uint8Array(data);
  return new Uint8Array(await C.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12), additionalData: enc.encode(aad) }, key, u.slice(12)));
}
