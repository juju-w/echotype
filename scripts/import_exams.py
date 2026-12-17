"""Build the exam extension once, after import_atlas and before freezing groups.

python scripts/import_exams.py prepare INPUTS CACHE
python scripts/import_exams.py apply INPUTS CACHE

INPUTS contains the pinned ecdict.csv, guide.pdf and the 12 flat JSON files
listed in data/source-files.json. PyMuPDF is only needed in prepare mode.
Supply CACHE/spoken/<term>-{gb,us}.ipa and corresponding MP3s before apply.
Normal site builds work from the committed snapshot without any downloads.
"""
import csv, hashlib, json, re, sys
from pathlib import Path

root=Path(__file__).resolve().parents[1]
mode,inputs,cache=sys.argv[1:]
inputs,cache=Path(inputs),Path(cache)
books=root/'src/books.txt'
lexfile=root/'src/lexicon.json'
sourcefile=root/'data/lexical-sources.json'
lex=json.loads(lexfile.read_text())
sources=json.loads(sourcefile.read_text())
edits=json.loads((root/'data/term-edits.json').read_text())
sections={
    'primary':('小学英语','A1'), 'zk':('初中英语','A2'), 'gk':('高中英语','B1'),
    'pet':('PET 备考词汇','B1'), 'oxford':('牛津常用词','B1'),
    'cet4':('四级常用词','B2'), 'cet6':('六级常用词','C1'),
    'ielts':('雅思考试词汇','C1'), 'tem4':('英语专四','C1'), 'tem8':('英语专八','C2')
}
def key(w):
    return 'term-'+w if w in ('prototype','constructor') else w.replace(' ','-')

def clean(w):
    return {'house.':'house','wear.':'wear','go swimming.':'go swimming',
            'have...class':'have a class','having...class':'having a class',
            'how about...':'how about','barometre':'barometer',
            'backformation':'back-formation','ice-cream':'ice cream'}.get(w,w.replace(' sth ',' something '))

def prepare():
    import fitz
    raw={k:[] for k in sections}
    revisions=json.loads((root/'data/source-files.json').read_text())
    for files in revisions.values():
        for name,digest in files.items():
            if name.startswith('data/'):continue
            f=inputs/Path(name).name
            if hashlib.sha256(f.read_bytes()).hexdigest()!=digest:raise ValueError(name)
            if not name.endswith('.json'):continue
            category='tem4' if '专四' in name else 'tem8' if '专八' in name else 'primary'
            for line in f.read_text().splitlines():
                if line.strip():raw[category].append(json.loads(line)['headWord'].lower().strip())
    guide=inputs/'guide.pdf'
    assert hashlib.sha256(guide.read_bytes()).hexdigest()=='df5e3c31bb26205c2cfc2e7a94a0171d4f4769d5c1e42a3615fe6aa1b5fdab29'
    candidates=set()
    with fitz.open(guide) as pdf:
        for i in range(3,40):
            for line in pdf[i].get_text().replace('’',"'").splitlines():
                m=re.fullmatch(r"([A-Za-z][A-Za-z'-]+)\s*\((?:n|v|adv|adj|prep|pron|conj|det|exclam|aux|modal|num)[^)]*\)\s*",line.strip())
                if m:candidates.add(m[1].lower())
    raw['pet']=[w for w,v in lex.items() if w in candidates and v[2] in ['A1','A2','B1','B2']]
    needed={clean(w) for words in raw.values() for w in words}
    rows={}
    with (inputs/'ecdict.csv').open() as file:
        for r in csv.DictReader(file):
            w=r['word'].lower()
            tags=set(r['tag'].split()) & {'zk','gk','cet4','cet6','ielts'}
            if r['oxford']=='1':tags.add('oxford')
            for k in tags:raw[k].append(w)
            if (tags or w in needed) and (w not in rows or r['word']==w):rows[w]=r
    return raw,rows

def gloss(w):
    text=rows.get(w,{}).get('translation','')
    parts=[s.strip() for s in text.replace('\\r','').split('\\n') if re.search('[一-龥]',s)]
    line=next((s for s in parts if not s.startswith('[')),parts[0] if parts else '')
    line=re.sub(r'^\[[^]]+\]\s*','',line)
    m=re.match(r'([a-z]+)\.\s*',line)
    pos=m[1]+'.' if m else 'phr.' if ' ' in w else 'n.'
    pos={'a.':'adj.','vi.':'v.','vt.':'v.'}.get(pos,pos)
    line=re.sub(r'\[[^]]*\]|<[^>]*>|[（(][^）)]*[）)]','',line)
    zh=re.sub(r'^[^一-龥]*','',line).replace('...','…')
    zh='，'.join(re.split('[，,;；]',zh)[:2])
    zh=re.sub(r'[（(][^）)]*(?:[）)]|$)','',zh)
    zh=edits.get(w,zh).replace(' ','').strip('，。；')
    if not zh or '|' in zh or not re.match('[一-龥]',zh):raise ValueError((w,line,zh))
    pos={'a':'art.','am':'v.','i':'pron.','pets':'n.','no.':'abbr.','ok':'int.','us':'pron.',
         'headdress':'n.','water-proof':'adj.','gm':'abbr.','i.e.':'abbr.','b.c.':'abbr.',
         'hi':'int.','ms':'n.','ms.':'n.','mr.':'n.','mrs':'n.','mrs.':'n.','oh':'int.','ah':'int.'}.get(w,pos)
    if w in "we'll aren't went woke gave ate rode slept bought watched cleaned felt studied drank had meant washed laughed took stayed fell licked stuck".split():pos='v.'
    if w in 'taller younger older heavier smarter stronger thinner longer shorter faster hard-working'.split():pos='adj.'
    if w in ['mine','ours','yours','his','hers']:pos='pron.'
    if w in ['will','could']:pos='modal v.'
    if w in ['first floor','second floor','teacher\'s desk','pe class','ice cream','f','c','g','k']:pos='n.'
    return zh,pos

def ipa(w,a):
    text=(cache/'spoken'/(w+'-'+a+'.ipa')).read_text().strip()
    text=text.replace('ɹ','r').replace('ɐ','ə').replace('ɚ','ər').replace('ɜːr','ɜr')
    text=text.replace('ᵻ','ɪ')
    # Shift primary stress before the initial consonant cluster for display.
    text=re.sub(r'(^| )([^aeiouɑæɪʊɒʌɜəɛɔˈˌ ]+)([ˈˌ])',r'\1\3\2',text)
    return '/'+text+'/'

if '#小学英语' in books.read_text():raise ValueError('Exam snapshot already imported')
if mode=='prepare':
    raw,rows=prepare()
    cache.mkdir(exist_ok=True,parents=True)
    (cache/'labels.json').write_text(json.dumps(raw))
    (cache/'ec-rows.json').write_text(json.dumps(rows,ensure_ascii=False))
else:
    raw,rows=[json.loads((cache/f).read_text()) for f in ('labels.json','ec-rows.json')]
seen={key(w) for w in lex}
lines=[]
new=[]
sources.update(ecdict=[],supplement=[])
for category,(title,level) in sections.items():
    known={}
    for original in raw[category]:
        w=clean(original)
        if not re.fullmatch("[a-z .'-]+",w):raise ValueError(w)
        known.setdefault(key(w),w)
    tokens,refs=[],[]
    for i,w in known.items():
        if i in seen:
            refs.append('@'+i)
            continue
        seen.add(i)
        zh,pos=gloss(w)
        tokens.append(w+' '+zh)
        sources['supplement' if w in edits else 'ecdict'].append(w)
        new.append(w)
        if mode=='apply':lex[w]=[ipa(w,'gb'),ipa(w,'us'),level,pos]
    lines.append('#'+title)
    for group in [tokens,refs]:
        n=(len(group)+19)//20
        for j in range(n):
            lines.append('|'.join(group[j*len(group)//n:(j+1)*len(group)//n]))
    print(category,len(known),len(tokens),'new')
(cache/'extension.txt').write_text('\n'.join(lines)+'\n')
(cache/'targets.txt').write_text('\n'.join(new)+'\n')
if mode=='apply':
    books.write_text(books.read_text().rstrip()+'\n'+'\n'.join(lines)+'\n')
    sourcefile.write_text(json.dumps(sources,ensure_ascii=False,indent=2)+'\n')
    lexfile.write_text('{\n'+',\n'.join(json.dumps(k)+':'+json.dumps(v,ensure_ascii=False,separators=(',',':')) for k,v in lex.items())+'\n}\n')
