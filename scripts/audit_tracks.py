"""Verify embedded audio locally, export an auditable track index and optional ASR triage."""
import base64,csv,hashlib,io,json,re,sys
from pathlib import Path
import numpy as np
import soundfile as sf

root=Path(__file__).resolve().parents[1]
out=root/'data'
cache=json.loads(Path(sys.argv[1]).read_text()) if len(sys.argv)>1 else {}
words={row['英文']:row for row in csv.DictReader((out/'听写词库.csv').open(encoding='utf-8-sig'))}
tracks=[]
checks=[]
def normalized(text):return re.sub('[^a-z]','',text.lower())
seen=set()
for pack in sorted((root/'public').glob('audio-*.json'),key=lambda f:int(f.stem.split('-')[1])):
    for word,pair in json.loads(pack.read_text()).items():
        item=words[word]
        assert set(pair)=={'gb','us'}
        for accent,lang in [('gb','英音'),('us','美音')]:
            audio=base64.b64decode(pair[accent],validate=True)
            digest=hashlib.sha256(audio).hexdigest()
            assert digest not in seen,(word,accent)
            seen.add(digest)
            x,sr=sf.read(io.BytesIO(audio))
            if x.ndim>1:x=x.mean(axis=1)
            duration=len(x)/sr
            peak=np.max(np.abs(x))
            active=np.count_nonzero(np.abs(x)>.01)/sr
            assert .18<duration<5 and .03<peak<1.5 and active>.04,(word,accent,duration,peak,active)
            tracks.append([word,lang,item[lang+'来源'],pack.name,round(duration,3),round(peak,4),digest])
            if cache:
                w,ac,transcript,_=cache[digest]
                assert (word,accent)==(w,ac)
                if normalized(word)!=normalized(transcript):
                    checks.append([word,lang,item[lang+'来源'],transcript])
assert len(seen)==2*len(words)
with (out/'音轨清单.csv').open('w',encoding='utf-8-sig',newline='') as file:
    table=csv.writer(file)
    table.writerow(['英文','口音','来源','音频包','秒数','峰值','sha256'])
    table.writerows(tracks)
if cache:
    with (out/'转写差异.csv').open('w',encoding='utf-8-sig',newline='') as file:
        table=csv.writer(file)
        table.writerow(['目标词','口音','来源','自动转写（仅供复听参考）'])
        table.writerows(checks)
    print(len(checks),'transcription differences')
print(len(tracks),'unique decoded tracks, seconds',min(r[4] for r in tracks),max(r[4] for r in tracks))
