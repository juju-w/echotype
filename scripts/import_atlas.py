"""Append the pinned Word Atlas release, preserving earlier word and group IDs.
python3 scripts/import_atlas.py /path/to/word-atlas
Does not download anything. Subsequent builds need only the checked-in packs.
"""
import base64, collections, hashlib, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(sys.argv[1])
REV = 'c54bb96e427c369169a9c92c592d170c97951506'
SHA = 'c892cccac179b3812693282b84f9f0c4653b224f302a111cd2f980e091c91ca5'
TOPICS = dict(education='教育学习',daily='日常生活',society='社会文化',thinking='思维表达',
              nature='自然生物',work='工作职业',health='健康医疗',emotion='情绪心理',
              science='科学研究',travel='旅游出行',economy='经济商业',arts='文化艺术',
              technology='信息技术',government='政府政策',city='城市建设',environment='环境保护',
              history='历史文明',sport='体育运动',media='新闻媒体')
raw = (SOURCE/'data/word-atlas.json').read_bytes()
if hashlib.sha256(raw).hexdigest()!=SHA:
    raise ValueError('Expected Word Atlas '+REV)
atlas = json.loads(raw)
book = ROOT/'src/books.txt'
lines = book.read_text().rstrip().splitlines()
if '#雅思综合词汇' in lines:raise ValueError('Already imported')
entries = {t.rsplit(' ',1)[0].lower().replace(' ','-'):t.rsplit(' ',1)[0] for line in lines if '|' in line for t in line.split('|')}
lexicon = json.loads((ROOT/'src/lexicon.json').read_text())
sources = json.loads((ROOT/'data/lexical-sources.json').read_text())
voices = set(json.loads((ROOT/'src/voices.json').read_text()))
pack_id = sum('|' in l for l in lines)
lines.append('#雅思综合词汇')
by_topic = collections.defaultdict(list)
for row in atlas:by_topic[row['topic']].append(row)
used = set()
for topic,rows in by_topic.items():
    # Distribute remainders to avoid a one-question final topic.
    n = (len(rows)+19)//20
    for i in range(n):
        group,pack = [],{}
        for row in rows[i*len(rows)//n:(i+1)*len(rows)//n]:
            word = row['w'] if row['w']!='cheque/check' else 'cheque'
            key = word.lower().replace(' ','-')
            if key in used:raise ValueError('Duplicate subject '+key)
            used.add(key)
            if key in entries:
                group.append('@'+key)
                continue
            sense = row['senses'][0]
            meaning = '短袖汗衫' if word=='T-shirt' else sense['zh']
            if not re.fullmatch("[a-zA-Z.' -]+",word) or not re.fullmatch(r'[^\x00-\x7f][^|\s]*',meaning):
                raise ValueError((word,meaning))
            ipa = [re.search('/[^/]+/',row[a])[0] for a in ('uk','us')]
            lexicon[word.lower()] = [*ipa,row['cefr'],sense['pos']]
            sources['atlas'].append(word.lower())
            voices.add(word)
            group.append(word+' '+meaning)
            media = SOURCE/'public/atlas/audio'
            pack[word] = {a:base64.b64encode((media/x/(row['id']+'.mp3')).read_bytes()).decode()
                          for a,x in [('gb','uk'),('us','us')]}
        lines.extend([TOPICS[topic]+' '+str(i+1).zfill(2),'|'.join(group)])
        if pack:
            dest = ROOT/'public'/f'audio-{pack_id}.json'
            dest.write_text(json.dumps(pack,separators=(',',':')))
            pack_id += 1
book.write_text('\n'.join(lines)+'\n')
(ROOT/'src/lexicon.json').write_text('{\n'+',\n'.join(json.dumps(k)+':'+json.dumps(v,ensure_ascii=False,separators=(',',':')) for k,v in lexicon.items())+'\n}\n')
(ROOT/'src/voices.json').write_text(json.dumps(sorted(voices),ensure_ascii=False)+'\n')
(ROOT/'data/lexical-sources.json').write_text(json.dumps(sources,ensure_ascii=False,indent=2)+'\n')
print(len(used),'subjects,',len(lexicon),'unique entries,',pack_id,'audio packs')
