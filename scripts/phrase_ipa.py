"""Conservative assembly of otherwise missing phrase references.

Each component must have a citation in the existing English index. Keep the
first-pass results, even for terms that have another possible pronunciation.
"""
from collections import Counter
import json
import re
import string

# IPA here is for reading. The sidecar for Kokoro uses its own phone alphabet.
def same(form):
    return (form, form)


CITATIONS = {
    "one's": same('wʌnz'), 'poisoning': same('ˈpɔɪzənɪŋ'),
    'has': same('hæz'), 'were': ('wɜː', 'wɝː'), 'been': ('biːn', 'bɪn'),
    'an': same('æn'), 'a': same('eɪ'), 'the': same('ðiː'),
    'tv': same('ˌtiː ˈviː'), 'uk': same('ˌjuː ˈkeɪ'),
    # Recurrent components where weak vowels, stress or voicing confused
    # one of the two pronunciation tools. Applied only inside phrases.
    'algorithm': same('ˈælɡərɪðəm'), 'stochastic': same('stəˈkæstɪk'),
    'ammonium': ('əˈməʊniəm','əˈmoʊniəm'), 'bismuth': same('ˈbɪzməθ'),
    'anhydride': same('ænˈhaɪdraɪd'), 'fluoride': same('ˈflɔːraɪd'),
    'posterior': ('pɒsˈtɪəriə','pɑːˈstɪriər'), 'incremental': same('ˌɪŋkrəˈmentəl'),
    'stirrer': ('ˈstɜːrə','ˈstɝːər'), 'encoding': ('ɪnˈkəʊdɪŋ','ɪnˈkoʊdɪŋ'),
    'built-in': same('ˌbɪlt ˈɪn'), 'floating-point': ('ˌfləʊtɪŋ ˈpɔɪnt','ˌfloʊtɪŋ ˈpɔɪnt'),
    'william': same('ˈwɪljəm'), 'california': ('ˌkælɪˈfɔːniə','ˌkælɪˈfɔːrniə'),
    'joseph': ('ˈdʒəʊzəf','ˈdʒoʊzəf'),
}
# Prefer strong forms at the end of a phrase. "the" and "to" also depend on
# the first *sound* of the next word (an hour, a university).
WEAK = {
    'a': same('ə'), 'an': same('ən'), 'of': same('əv'), 'at': same('ət'),
    'and': same('ənd'), 'from': same('frəm'), 'as': same('əz'),
    'for': ('fə','fər'), 'to': same('tə'), 'the': same('ðə'),
}
VOWELS = 'aæeiouɑɐɒɔəɛɜɝɚɪʊʌ'
SYMBOLS = re.compile(r'[a-zæɑɐɒɔəɛɜɝɚɪʊʌɡɾɹðŋʃʒθˈˌː]+')
ABBREVIATION = re.compile(r'缩略|缩写|简称|姓氏|音译|译名|商标|品牌|[=＝][A-Z]|\[拉\]|\[法语\]|\[德语\]|\[日语\]|abbr\.')
TOKEN = re.compile(r"[a-z]+(?:['-][a-z]+)*")
SMALL = set('a i am an as at be by do go he if in is it me my no of on or so to up us we tv uk'.split())
OTHER_READINGS = set('advocates axes bases contented does entrance graduate learned lives lower mouth polish proceeds refuse resigned sewer slough sow tears used winds'.split())


def context(word, key, gloss):
    """Only resolve high-confidence senses. Never default to the first one."""
    if key in ('live on air', 'read method of childbirth', 'authorization to use'):
        return None
    if word == 'lead':
        if '铅' in gloss or key in ('black lead brush','black lead lubrication'):
            return same('led')
        if re.search('带领|领先|前导|超前|引线|导线|线索|主角|主要角色|领导|带头|引导|牵头|导致', gloss) or key in (
            'lead role','lead time','take the lead','lead a life','lead to','lead a good life','all roads lead to rome'):
            return same('liːd')
    if word == 'wind':
        if re.match(r'wind (up|down|around|the clock|the alarm|a watch|a clock)\b', key) or re.search('缠绕|发条|蜿蜒',gloss):
            return same('waɪnd')
        if '风' in gloss or key in ('wind instrument','wind tunnel'):
            return same('wɪnd')
    if word == 'read':
        if key in ('mark as read','have read','already read'):
            return same('red')
        if key.startswith('read ') and re.search('读|阅读',gloss):
            return same('riːd')
    if word == 'live':
        if re.search('直播|实况|现场直播|带电|活的',gloss):
            return same('laɪv')
        if re.match(r'live (on|in|with|by|for|up to|through|off|alone|well|like|a)\b',key):
            return same('lɪv')
    if word == 'bow':
        if re.search('鞠躬|躬身|船头|船首|低头|屈服',gloss) or key in ('take a bow','bow and scrape'):
            return same('baʊ')
        if '弓' in gloss:
            return ('bəʊ','boʊ')
    if word == 'record' and (key.endswith(' record') or re.search('唱片|唱机|纪录|档案|记录器|记录长度',gloss)):
        return ('ˈrekɔːd','ˈrekərd')
    if word == 'contract' and re.search('合同|契约',gloss) and not re.search('签订|订立|缔结',gloss):
        return ('ˈkɒntrækt','ˈkɑːntrækt')
    if word == 'house' and (key.endswith(' house') or 'house of ' in key or re.search('房屋|住宅|房子|议院',gloss)):
        return same('haʊs')
    if word == 'use' and (key.endswith(' use') or 'use of ' in key) and '使用' in gloss:
        return same('juːs')
    if word == 'minute' and '分钟' in gloss:
        return same('ˈmɪnɪt')


def skeleton(ipa):
    # Compare traditional ECDICT notation with broad GB phonemes. r and
    # vowel quality vary between accents. Reject non-phonetic notation.
    ipa = ipa.replace('ɡ','g').replace('ɹ','r').replace('ɾ','t')
    return re.sub('['+VOWELS+"әєεrːˊ:.,'ˈˌ]", '', ipa)


def stress(ipa):
    # ECDICT has both legacy and modern symbols. Compare vowel group
    # positions, not the exact placement of the stress mark within an onset.
    start = ipa.replace("'",'ˈ').partition('ˈ')
    if not start[1]:
        return None
    return len(re.findall('['+VOWELS+'әєε]+',start[0]))


def comparable(source, gb, us):
    if not re.fullmatch(r"[a-zæɡɑɒɪʊəәɛɚɜɔʌʃʒŋðθːˈˌˊєε.,':]+", source):
        return False
    if source.count("'")+source.count('ˈ') > 1 or not re.search('['+VOWELS+'әєε]',source):
        return False
    if stress(source) is not None and stress(source) != stress(gb):
        return False
    # A consonant-only match can still be a different word. Check the number
    # of vowel groups against the original reading and reject split outputs.
    nuclei = lambda s: len(re.findall('['+VOWELS+'әєε]+',s))
    return (skeleton(source) == skeleton(gb) and nuclei(source) == nuclei(gb)
            and (nuclei(source) == 1 or stress(source) is not None)
            and skeleton(us).replace('d','t') == skeleton(gb).replace('d','t')
            and abs(nuclei(us)-nuclei(gb)) <= 1)


def well_formed(pair):
    return all(s and all(SYMBOLS.fullmatch(part) and any(c in VOWELS for c in part)
                         for part in s.split(' ')) for s in pair)


def compose(key, original, senses, components, ambiguous):
    tokens = key.split()
    if len(tokens) > 12 or any(not TOKEN.fullmatch(t) for t in tokens):
        return None, 'shape'
    if ABBREVIATION.search(' '.join(senses)):
        return None, 'abbreviation'
    rows = []
    for t, raw in zip(tokens, original.split(), strict=True):
        if (raw.isupper() and raw not in ('I','UK','TV')) or (len(t)<3 and t not in SMALL):
            return None, 'initials'
        if (t == 'i' and raw != 'I') or (t == 'a' and re.search(r'\b(?:class|type|grade|group|vitamin|point|level) a\b| a$',key)):
            return None, 'initials'
        if t in ambiguous or t in OTHER_READINGS:
            pair = context(t, key, senses[0])
            if not pair:
                return None, 'unresolved pronunciation'
        else:
            pair = components.get(t)
        if not pair:
            return None, 'component check'
        rows.append(pair)
    for i,t in enumerate(tokens[:-1]):
        if t not in WEAK:
            continue
        def reduced(accent):
            vowel = rows[i+1][accent].lstrip('ˈˌ')[0] in VOWELS
            if t=='the' and vowel:
                return 'ði'
            if t=='to' and vowel:
                return 'tu'
            if t=='for' and vowel:
                return 'fər'
            return WEAK[t][accent]
        rows[i] = tuple(reduced(a) for a in (0,1))
    return [' '.join(row[a] for row in rows) for a in (0,1)], 'parts'


def supplement(directory, dest, lexicon, spellings, ambiguous, transcribe_pair, audit=None):
    # Take the baseline before adding anything, so ordering cannot change the
    # set of eligible phrases. Sources and user entries are never overwritten.
    built = {w.lower(): tuple(p.strip('/') for p in row[:2])
             for w,row in json.loads(lexicon.read_text()).items()}
    singles = {w:v for w,v in built.items() if ' ' not in w}
    citations, candidates = {}, {}
    for letter in string.ascii_lowercase:
        base = json.loads((directory/f'{letter}.json').read_text())
        refs = json.loads((dest/f'ipa-{letter}.json').read_text())
        singles.update((w,p) for w,p in refs.items() if ' ' not in w)
        for w,(source,*senses) in base.items():
            if ' ' not in w and source:
                citations[w] = source
            elif ' ' in w and not source and w not in refs and w not in built:
                candidates[w] = senses
    available = singles.keys() | citations.keys()
    candidates = {w:v for w,v in candidates.items() if all(t in available for t in w.split())}
    components = {w:v for w,v in singles.items() if well_formed(v)}
    components.update(CITATIONS)
    needs = sorted({t for k in candidates for t in k.split() if t not in components
                    and t not in ambiguous and t not in OTHER_READINGS and TOKEN.fullmatch(t)})
    for t, pair in transcribe_pair(needs):
        if t in citations and all(pair) and well_formed(pair) and comparable(citations[t], *pair):
            components[t] = pair
    counts=Counter()
    additions={letter:{} for letter in string.ascii_lowercase}
    decisions={}
    for key,senses in candidates.items():
        pair,reason = compose(key, spellings[key], senses, components, ambiguous)
        counts[reason] += 1
        if pair:
            additions[key[0]][key] = {'parts':pair}
        if audit:
            decisions[key] = reason
    for letter,rows in additions.items():
        path = dest/f'ipa-{letter}.json'
        refs = json.loads(path.read_text())
        assert not refs.keys() & rows.keys()
        refs.update(rows)
        path.write_text(json.dumps(refs,sort_keys=True,ensure_ascii=False,separators=(',',':'))+'\n')
    if audit:
        audit.write_text(json.dumps(decisions,ensure_ascii=False,indent=1)+'\n')
    print('Phrase candidates',len(candidates),counts,flush=True)
