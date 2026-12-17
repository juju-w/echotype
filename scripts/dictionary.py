"""Build the offline English lookup index from the pinned ECDICT CSV."""
import csv, hashlib, json, re, string, sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1])
if hashlib.sha256(source.read_bytes()).hexdigest() != 'd1ecbdf9ee2b920afb6f430ca6b6bb9f559588cf0dff86e04bd255f9390843cc':
    raise ValueError('Expected ECDICT 39cfb96')
dest = root / 'public' / 'dictionary'
dest.mkdir(exist_ok=True)
parts = {key:{} for key in string.ascii_lowercase}
with source.open(encoding='utf-8-sig') as stream:
    for row in csv.DictReader(stream):
        word=' '.join(row['word'].lower().split())
        if not re.fullmatch(r"[a-z][a-z .'-]{0,79}",word):continue
        meaning=row['translation'].replace(r'\r','').replace(r'\n','\n').strip()
        if not re.search('[一-鿿]',meaning):continue
        senses=[line.strip() for line in meaning.splitlines() if line.strip()]
        if not senses:continue
        # Keep the ordinary lower-case entry in preference to an acronym.
        if word in parts[word[0]] and row['word']!=word:continue
        parts[word[0]][word]=[row['phonetic'].strip(),*senses[:6]]
for letter,words in parts.items():
    data=json.dumps(words,sort_keys=True,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')
    (dest/(letter+'.json')).write_text(data+'\n')
print(sum(map(len,parts.values())),'unique entries')
