"""Add matching licensed takes to the original collection, preserving human credits.
Usage: python3 scripts/atlas_fallbacks.py /path/to/word-atlas
"""
import base64, hashlib, json, sys
from pathlib import Path

root=Path(__file__).resolve().parents[1]
source=Path(sys.argv[1])
raw=(source/'data/word-atlas.json').read_bytes()
assert hashlib.sha256(raw).hexdigest()=='c892cccac179b3812693282b84f9f0c4653b224f302a111cd2f980e091c91ca5'
lookup={r['w'].lower():r['id'] for r in json.loads(raw)}
index=root/'src/voices.json'
existing=set(json.loads(index.read_text()))
people=json.loads((root/'src/recordings.json').read_text())
count=0
for i in range(38):
    path=root/'public'/f'audio-{i}.json'
    pack=json.loads(path.read_text())
    for word, pair in pack.items():
        key=lookup.get(word.lower())
        if not key or word in existing or len(people.get(word,{}))==2:continue
        for a,loc in [('gb','uk'),('us','us')]:
            if a in people.get(word,{}):continue
            clip=source/'public/atlas/audio'/loc/(key+'.mp3')
            pair[a]=base64.b64encode(clip.read_bytes()).decode()
            count+=1
        existing.add(word)
    path.write_text(json.dumps(pack,separators=(',',':')))
index.write_text(json.dumps(sorted(existing),ensure_ascii=False)+'\n')
print(count,'added')
