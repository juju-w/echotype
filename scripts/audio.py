"""Pack cached, reviewed clips by term. Missing clips cannot be silently synthesised.

Usage: python3 scripts/audio.py [KOKORO_CACHE]
An existing licensed clip is immutable unless explicitly replaced and re-credited.
"""
import base64, hashlib, json, sys
from pathlib import Path
root=Path(__file__).resolve().parents[1]
cache=Path(sys.argv[1]) if len(sys.argv)>1 else None
public=root/'public'
fixed=set(json.loads((root/'src/voices.json').read_text()))
human=json.loads((root/'src/recordings.json').read_text())
existing={}
for path in public.glob('audio-*.json'):
    existing.update(json.loads(path.read_text()))
packs=[]
for line in (root/'src/books.txt').read_text().splitlines():
    if '|' not in line:continue
    pack={}
    for item in line.split('|'):
        if item.startswith('@'):continue
        word=item.rsplit(' ',1)[0]
        pair={}
        for accent in ['gb','us']:
            fn=cache/f'{word}-{accent}.mp3' if cache else None
            if accent not in human.get(word,{}) and word not in fixed and fn and fn.is_file():
                data=fn.read_bytes()
            else:
                if not existing.get(word,{}).get(accent):raise ValueError(f'Missing {word} ({accent})')
                data=base64.b64decode(existing[word][accent],validate=True)
            if accent in human.get(word,{}) and hashlib.sha256(data).hexdigest()!=human[word][accent]['sha256']:
                raise ValueError(f'Recording differs from credits for {word} ({accent})')
            if len(data)<1024:raise ValueError(f'Too short {word} ({accent})')
            pair[accent]=base64.b64encode(data).decode()
        pack[word]=pair
    if pack:packs.append(pack)
for i,pack in enumerate(packs):
    path=public/f'audio-{i}.json'
    payload=json.dumps(pack,separators=(',',':'))
    if not path.exists() or path.read_text()!=payload:path.write_text(payload)
print(f'{len(packs)} packs, {sum(len(p) for p in packs)} pairs')
