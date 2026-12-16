"""Render missing Kokoro clips into an external cache, with reviewed phoneme overrides."""
import argparse, json, hashlib
from pathlib import Path
import lameenc
import numpy as np
from kokoro_onnx import Kokoro

root=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('models', type=Path, help='Kokoro v1.0 kokoro.onnx and voices.bin')
parser.add_argument('cache', type=Path)
parser.add_argument('--book',type=Path,default=root/'src/books.txt')
parser.add_argument('--region',choices=['gb','us'])
parser.add_argument('--voices-only',action='store_true',help='Render the exceptions listed in data/voice-exceptions.json')
parser.add_argument('--overrides-only',action='store_true')
args=parser.parse_args()
args.cache.mkdir(parents=True,exist_ok=True)
overrides=json.loads((root/'scripts/pronunciation.json').read_text())
voices=json.loads((root/'data/voice-exceptions.json').read_text())
releases=json.loads((root/'data/release-gain.json').read_text())
fixed=set(json.loads((root/'src/voices.json').read_text()))
human=json.loads((root/'src/recordings.json').read_text())
engine=Kokoro(str(args.models/'kokoro.onnx'),str(args.models/'voices.bin'))
for i,line in enumerate(l for l in args.book.read_text().splitlines() if '|' in l):
    for item in line.split('|'):
        if item.startswith('@'):continue
        word=item.rsplit(' ',1)[0]
        if word in fixed:continue
        for idx,(region,voice) in enumerate((('gb','bm_fable'),('us','af_bella'))):
            if region in human.get(word,{}):continue
            if args.region and region!=args.region:continue
            release=releases.get(word,{}).get(region)
            if args.voices_only and word not in voices[region] and word not in overrides and not release:continue
            voice=voices[region].get(word,voice)
            phon=overrides.get(word,[None,None])[idx]
            if not phon and args.overrides_only:continue
            text=(phon or word)+'.'
            speed=(.94 if i>=20 and ' ' in word else .92) if voice in ('bf_emma','af_heart') else .96
            out=args.cache/f'{word}-{region}.mp3'
            stamp=out.with_suffix('.sha256')
            render_key=(text,voice,speed,region)
            version=hashlib.sha256(repr(render_key+((release,) if release else ())).encode()).hexdigest()
            if out.is_file() and stamp.exists() and stamp.read_text()==version:continue
            samples,sr=engine.create(text,voice=voice,speed=speed,lang='en-'+region,is_phonemes=bool(phon))
            # Only soften a reviewed release, never trim a fixed duration off every word.
            # Times refer to the raw waveform, before encoder delay and silence padding.
            if release:
                if voice!=release['voice'] or abs(len(samples)/sr-release['duration'])>.015:
                    raise ValueError(f'Recheck release timing for {word} ({region})')
                start,end=release['start'],release['end']
                gain=10**(release['db']/20)
                samples=samples*np.interp(np.arange(len(samples))/sr,
                    [start-.025,start,end,end+.044],[1,gain,gain,0])
            peak=np.abs(samples).max()
            assert peak>.003 and .2<len(samples)/sr<5,(word,region,peak,len(samples))
            pcm=(np.pad(samples,(1200,2600))*27500/peak).astype(np.int16)
            enc=lameenc.Encoder()
            enc.set_channels(1)
            enc.set_in_sample_rate(sr)
            enc.set_bit_rate(48)
            enc.set_quality(2)
            out.write_bytes(enc.encode(pcm.tobytes())+enc.flush())
            stamp.write_text(version)
    print(i+1,'packs checked',flush=True)
