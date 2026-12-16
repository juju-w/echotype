"""Import whole human pronunciations, independently by accent, from local caches.
Usage: python scripts/human_audio.py ORIGINALS COMMONS.json [MORE.json ...]
  [--mirror DIRECTORY] [--add]
A mirror directory holds metadata.jsonl and mp3/<Commons filename>.mp3.
By default only previously credited tracks are accepted. Use --add in a
working copy, check the changed tracks, then build the release.
"""
import argparse,base64,hashlib,html,json,re,subprocess
from pathlib import Path
from urllib.parse import unquote
import numpy as np
import soundfile as sf
from scipy.signal import resample_poly,butter,sosfilt

root=Path(__file__).resolve().parents[1]
licenses={
    'cc-by-3.0-us':'by/3.0/us', 'cc-by-sa-3.0':'by-sa/3.0',
    'cc-by-sa-4.0':'by-sa/4.0','cc-by-4.0':'by/4.0',
    'pd':'publicdomain/mark/1.0', 'cc0':'publicdomain/zero/1.0'
}
tags={'gb':{'Southern-England','London','UK'},'us':{'General-American','US'}}
categories={'gb':'British English pronunciation','us':'U.S. English pronunciation'}
mirror='https://huggingface.co/datasets/Reza2kn/wiktionary-ipa-audio-en'
revision='6fddef704d13100a74e908872e339ea22a8aaaa6'

def process(path):
    x,sr=sf.read(path)
    if x.ndim>1:x=x.mean(axis=1)
    x=resample_poly(x,24000,sr)
    x=sosfilt(butter(2,70,btype='highpass',fs=24000,output='sos'),x)
    # Detect vocal energy across more than one frame to ignore isolated clicks.
    energy=np.sqrt(np.mean(x[:len(x)//240*240].reshape(-1,240)**2,axis=1))
    floor=min(np.percentile(energy,10),energy.max()*.055)
    voiced=energy>max(floor*2.8,energy.max()*.045)
    stable=np.flatnonzero(np.convolve(voiced.astype(int),np.ones(5),'same')>=3)
    if len(stable)<12 or not .25<len(x)/24000<4:raise ValueError("unusable duration")
    left=max(0,stable.min()-11)*240
    right=(stable.max()+16)*240
    x=x[left:right].copy()
    x[:120]*=np.linspace(0,1,120)
    x[-240:]*=np.linspace(1,0,240)
    x*=min(.83/np.abs(x).max(),.113/np.sqrt(np.mean(energy[voiced]**2)))
    pcm=(np.pad(x,(1200,1920))*32767).astype('<i2')
    return subprocess.run(['ffmpeg','-loglevel','error','-nostdin','-f','s16le','-ar','24000','-ac','1','-i','pipe:0',
        '-af','afftdn=nr=8:nf=-42','-map_metadata','-1','-f','mp3','-b:a','64k','pipe:1'],input=pcm.tobytes(),capture_output=True,check=True).stdout


def candidates(args,words):
    for path in sorted(args.originals.glob('En-*.ogg')):
        match=re.fullmatch(r'En-(us|uk)-([A-Za-z]+)\.ogg',path.name)
        if match and match[2] in words:
            yield match[2],('gb' if match[1]=='uk' else 'us'),path.name,path,None
    if not args.mirror:return
    seen=set()
    for line in (args.mirror/'metadata.jsonl').open():
        row=json.loads(line)
        word=row['word']
        if word not in words or row['lang_code']!='en':continue
        name=unquote(row['audio_filename']).removesuffix('.mp3')
        if '/' in name or name in seen:continue
        path=args.mirror/'mp3'/(name+'.mp3')
        if not path.is_file():continue
        for accent,short in [('gb','uk'),('us','us')]:
            if name.startswith('LL-Q1860_(eng)-'):
                if not name.endswith('-'+word.replace(' ','_')+'.wav'):continue
                if not set(row['audio_tags']) & tags[accent]:continue
            elif name=='En-us-increase-noun.ogg':
                if word!='increase' or accent!='us' or row['pos']!='noun':continue
            elif name!=f'En-{short}-{word}.ogg':continue
            seen.add(name)
            yield word,accent,name,path,row

def credit(accent,name,path,row,meta):
    info=meta['File:'+name]
    def field(k):return info['extmetadata'].get(k,{}).get('value','')
    def plain(k):return html.unescape(re.sub('<[^>]+>','',field(k))).strip()
    source='https://commons.wikimedia.org/wiki/File:'+name
    if unquote(info['descriptionurl'])!=source:raise ValueError('page mismatch')
    artist=plain('Artist')
    if name.startswith('LL-'):
        if not row or 'Lingua Libre pronunciation-eng' not in field('Categories'):return
        match=re.fullmatch(r'Speaker: (.+)\s+Recorder: (.+)',artist)
        if not match:return
        artist=match[1].strip()
        if artist!=match[2]:artist+=' (录音 '+match[2]+')'
    else:
        if categories[accent] not in field('Categories'):return
        if name=='En-uk-contract.ogg' and 'Tomhannen' in plain('ImageDescription'):artist='Tomhannen'
    if not artist or 'assumed' in artist or field('License') not in licenses:return
    slug=licenses[field('License')]
    license_url='https://creativecommons.org/'+('' if slug.startswith('publicdomain/') else 'licenses/')+slug+'/'
    if field('License')!='pd' and not field('LicenseUrl').replace('http:','https:').startswith(license_url.rstrip('/')):return
    data=path.read_bytes()
    result=dict(author=artist,source=source,license=license_url,timestamp=info['timestamp'],originalSha1=info['sha1'])
    if row:
        # A Wikimedia transcode and its Ogg/WAV original have different hashes.
        # Match the complete upload path and save a digest of the actual input.
        src=unquote(info['url'].split('?')[0])
        expected=src.replace('/commons/','/commons/transcoded/')+'/'+name+'.mp3'
        if unquote(row['audio_url'])!=expected:raise ValueError('transcode mismatch')
        if not re.fullmatch(r'audio/[a-f0-9]{2}/[a-f0-9]{32}\.mp3',row['file_name']):raise ValueError('mirror path')
        result.update(inputSha256=hashlib.sha256(data).hexdigest(),via=mirror+'/blob/'+revision+'/'+row['file_name'])
        if name.startswith('LL-'):result['dialect']=next(t for t in row['audio_tags'] if t in tags[accent])
    elif hashlib.sha1(data).hexdigest()!=info['sha1']:raise ValueError('original hash')
    return result

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('originals',type=Path)
    parser.add_argument('metadata',type=Path,nargs='+')
    parser.add_argument('--mirror',type=Path)
    parser.add_argument('--add',action='store_true')
    args=parser.parse_args()
    meta={}
    for f in args.metadata:
        meta.update({name.replace(' ','_'):v for name,v in json.loads(f.read_text()).items()})
    manifest=root/'src/recordings.json'
    records=json.loads(manifest.read_text())
    packs={p:json.loads(p.read_text()) for p in (root/'public').glob('audio-*.json')}
    clips={w:pair for pack in packs.values() for w,pair in pack.items()}
    denied=json.loads((root/'data/audio-exclusions.json').read_text())
    count=0
    for word,accent,name,path,row in candidates(args,clips):
        if name in denied:continue
        old=records.get(word,{}).get(accent)
        if old:
            digest=hashlib.sha256(base64.b64decode(clips[word][accent])).hexdigest()
            if digest==old['sha256']:continue
            if old['source']!='https://commons.wikimedia.org/wiki/File:'+name:continue
        elif not args.add:continue
        try:
            info=credit(accent,name,path,row,meta)
            if not info:
                print('Skipped (credits or dialect):',name)
                continue
            data=process(path)
        except (ValueError,RuntimeError,KeyError) as exc:
            print('Skipped:',name,exc)
            continue
        info['sha256']=hashlib.sha256(data).hexdigest()
        if old and old!=info:raise ValueError('Recheck source or processing: '+name)
        clips[word][accent]=base64.b64encode(data).decode()
        records.setdefault(word,{})[accent]=info
        count+=1
    for path,pack in packs.items():
        text=json.dumps(pack,separators=(',',':'))
        if text!=path.read_text():path.write_text(text)
    manifest.write_text(json.dumps(records,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
    print(count,'added,',len(records),'words,',sum(map(len,records.values())),'tracks')

if __name__=='__main__':main()
