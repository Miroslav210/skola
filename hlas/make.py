# Docasny skript pre hlas videa (CCNA 3 modul 1). Texty su zasifrovane, kluc je v premennej HLAS_KEY.
# Pouzitie: pip install edge-tts cryptography ; HLAS_KEY=... python make.py
import asyncio, io, json, os, sys, zipfile
import edge_tts
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
VOICE = sys.argv[1] if len(sys.argv) > 1 else "sk-SK-LukasNeural"
here = os.path.dirname(os.path.abspath(__file__))
key = bytes.fromhex(os.environ["HLAS_KEY"])
blob = open(os.path.join(here, "steps.enc"), "rb").read()
steps = json.loads(AESGCM(key).decrypt(blob[:12], blob[12:], None))
async def main():
    zbuf = io.BytesIO()
    with zipfile.ZipFile(zbuf, "w") as z:
        for s in steps:
            for attempt in range(4):
                try:
                    buf = io.BytesIO()
                    async for ch in edge_tts.Communicate(s["say"], VOICE).stream():
                        if ch["type"] == "audio": buf.write(ch["data"])
                    if buf.tell() > 1000: break
                except Exception as e:
                    print("chyba", s["i"], e)
                await asyncio.sleep(2)
            z.writestr("%03d.mp3" % s["i"], buf.getvalue())
            print(s["i"], "/", len(steps), flush=True)
    n = os.urandom(12)
    open(os.path.join(here, "mp3.enc"), "wb").write(n + AESGCM(key).encrypt(n, zbuf.getvalue(), None))
    print("hotovo: mp3.enc")
asyncio.run(main())
