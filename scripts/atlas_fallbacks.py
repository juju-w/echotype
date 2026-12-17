"""Rebuild both accents from the pinned Word Atlas corpus and Kokoro caches.

Usage: python3 scripts/atlas_fallbacks.py /path/to/word-atlas [KOKORO_CACHE ...]
Existing Kokoro tracks are preserved. Migrating old packs requires cached
synthesis for any retired recording without a matching Word Atlas clip.
"""
import base64, hashlib, json, sys
from pathlib import Path

root=Path(__file__).resolve().parents[1]
source=Path(sys.argv[1])
caches=[Path(folder) for folder in sys.argv[2:]]
raw=(source/'data/word-atlas.json').read_bytes()
if hashlib.sha256(raw).hexdigest()!='c892cccac179b3812693282b84f9f0c4653b224f302a111cd2f980e091c91ca5':
    raise ValueError('Expected Word Atlas c54bb96')
lookup={r['w'].lower():r['id'] for r in json.loads(raw)}
# These three headwords share the same spoken form. Do not import the
# combined "cheque/check" audio for the single headword "cheque".
for key in ('air-conditioning','part-time','first-aid'):
    lookup[key.replace('-',' ')]=lookup[key]
credits=json.loads((root/'src/recordings.json').read_text())
retired={info['sha256'] for pair in credits.values() for info in pair.values()}
atlas=set()
seen={}
changed=0
updates={}
for path in sorted((root/'public').glob('audio-*.json')):
    pack=json.loads(path.read_text())
    dirty=False
    for word,pair in pack.items():
        key=lookup.get(word.lower())
        for accent,folder in [('gb','uk'),('us','us')]:
            old=base64.b64decode(pair[accent],validate=True)
            data=old
            if key:
                data=(source/'public/atlas/audio'/folder/(key+'.mp3')).read_bytes()
                atlas.add(word)
            elif hashlib.sha256(old).hexdigest() in retired:
                files=[cache/f'{word}-{accent}.mp3' for cache in caches]
                file=next((f for f in files if f.is_file()),None)
                if not file:raise ValueError(f'Missing Kokoro track {word} ({accent})')
                data=file.read_bytes()
            digest=hashlib.sha256(data).hexdigest()
            if digest in retired or len(data)<1024:
                raise ValueError(f'Invalid replacement for {word} ({accent})')
            if digest in seen:
                raise ValueError(f'Duplicate: {word} {accent} and {seen[digest]}')
            seen[digest]=(word,accent)
            if old!=data:
                pair[accent]=base64.b64encode(data).decode()
                dirty=True
                changed+=1
    if dirty:updates[path]=json.dumps(pack,separators=(',',':'))
for path,payload in updates.items():path.write_text(payload)
(root/'src/voices.json').write_text(json.dumps(sorted(atlas),ensure_ascii=False)+'\n')
print(changed,'tracks changed,',len(atlas)*2,'Word Atlas,',len(seen)-len(atlas)*2,'Kokoro')
