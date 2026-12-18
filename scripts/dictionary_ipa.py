"""Build optional GB/US reference shards. Optionally prepare a local Kokoro queue.

Run from a clean dictionary snapshot. Neither the eSpeak engine nor CMUdict
is shipped to the browser. See SOURCES.md for pinned inputs and tool versions.
"""
import argparse
import csv
import hashlib
import json
import re
import string
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DICTIONARY = ROOT / 'public/dictionary'
BLOCK = 4096
# Context can change these pronunciations. Do not guess which sense applies.
AMBIGUOUS = set("""
    abstract abuse advocate alternate appropriate attribute august bass bow close
    conduct conflict console content contract contrast convert convict decrease
    desert digest discount does dove duplicate entrance estimate excuse export
    extract frequent house import increase insult invalid lead live minute object
    perfect permit present produce project protest read record refuse reject
    research resume row separate sow subject suspect tear use wind wound
""".split())
RISK = re.compile(r'缩略|缩写|简称|人名|地名|姓氏|音译|译名|商标|品牌|公司|城市名|游戏名|[=＝][A-Z]|\[拉\]|\[法语\]|\[德语\]|\[日语\]|abbr\.')
FORM = re.compile('复数|时态|分词|第三人称|过去式|比较级|最高级|三单')
SAFE = re.compile(r'[a-z]+(?: [a-z]+){0,5}')
VOWEL = re.compile(r'[aeiouɑæɐɪʊɒʌɜəɛɔɚᵻ]')
PHONES = re.compile(r'[ abdefhijklmnoprstuvwxyzɑæɐɪʊɒʌɜəɛɔɚᵻɡðŋɹɾʃʒθˈˌː]+')
SHORT = set('a an as at be by do go he if in is it me my no of on or so to up us we'.split())
CONSONANTS = dict(zip('CH DH HH JH NG SH TH ZH G Y'.split(), 'tʃ ð h dʒ ŋ ʃ θ ʒ ɡ j'.split()))
ONSET = re.compile(r'(str|spr|skr|spl|skw|[ptkbdɡfθʃ]r|[pkbɡfs]l|[skt]w|[stp]j|[td][ʃʒ]|s[ptkmn]|[bdfhjklmnprstvwzðɡɾʃʒθ])([ˈˌ])')


def verify(path, digest):
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(f'Unrecognized source snapshot: {path}')


def sources(ecdict, cmu):
    verify(ecdict, 'd1ecbdf9ee2b920afb6f430ca6b6bb9f559588cf0dff86e04bd255f9390843cc')
    verify(cmu, '81917843c7f44ce2b094ac63873c2c7a4cf802040792c455ba3ca406891c3d22')
    # Cross-check the American consonants. Never copy US phones into GB IPA.
    cmu_phones = defaultdict(set)
    for line in cmu.read_text().splitlines():
        word, *phones = line.partition('#')[0].split()
        consonants = ''.join(CONSONANTS.get(c, c.lower()) for c in phones if not c[-1].isdigit())
        cmu_phones[word.split('(')[0]].add(consonants.replace('d','t').replace('r',''))
    built = {w.lower() for w in json.loads((ROOT/'src/lexicon.json').read_text())}
    spelling = {}
    known = set(built)
    with ecdict.open(encoding='utf-8-sig') as stream:
        for row in csv.DictReader(stream):
            original = ' '.join(row['word'].split())
            key = original.lower()
            if key in built or (key in spelling and original != key):
                continue
            if re.search('[一-鿿]', row['translation']):
                spelling[key] = original
                if key == original and key in cmu_phones and not RISK.search(row['translation']):
                    if row['phonetic'].strip() or FORM.search(row['translation']):
                        known.add(key)
    return spelling, known.intersection(cmu_phones), built, cmu_phones


def eligible(key, original, senses, known):
    if key != original or len(key) < 3 or not SAFE.fullmatch(key) or RISK.search(' '.join(senses)):
        return False
    # Avoid initials, unsupported words and ambiguous stress even inside phrases.
    return all(t in known and t not in AMBIGUOUS and
               (t in SHORT or len(t) >= 3 and re.search('[aeiouy]', t)) for t in key.split())


def init_language(accent):
    from phonemizer.backend import EspeakBackend
    from kokoro_onnx.tokenizer import Tokenizer
    global backend
    Tokenizer()  # selects the pinned eSpeak data directory
    backend = EspeakBackend(language='en-'+accent, preserve_punctuation=False,
                            with_stress=True, words_mismatch='ignore', language_switch='remove-flags')
    if tuple(backend.version()) != (1, 52, 0):
        raise ValueError('Expected eSpeak NG 1.52.0')


def transcribe(texts):
    # eSpeak holds global state. Each accent gets its own persistent process.
    batch = backend.phonemize(texts, strip=True, njobs=1)
    if len(batch) != len(texts):
        raise ValueError('Lost an input while phonemizing')
    return [' '.join(p.split()) for p in batch]


def matches_us(key, raw, cmu):
    for token, sound in zip(key.split(), raw.split()):
        skeleton = re.sub(r'[aeiouɑæɐɪʊɒʌɜəɛɔɚᵻɹˈˌː]', '', sound).replace('ɾ','t').replace('d','t')
        if skeleton not in cmu[token]:
            return False
    return True


def display(key, raw, british):
    chunks = raw.split()
    if len(chunks) != len(key.split()) or not PHONES.fullmatch(raw) or 'ˈ' not in raw:
        return
    if any(not VOWEL.search(t) or t.count('ˈ') > 1 for t in chunks):
        return
    p = raw.replace('ɹ','r').replace('ɐ','ə').replace('ɚ','ər').replace('ᵻ','ɪ').replace('rr','r')
    if british:
        p = re.sub('a(?![ɪʊ])', 'æ', p)
    else:
        # en-us encodes the stressed rhotic vowel of words such as "turn"
        # as ɜː. Preserve the contrast with the non-rhotic British vowel.
        p = p.replace('ɜːr', 'ɝː').replace('ɜː', 'ɝː')
    # Stress precedes the syllable onset in learner-facing transcription.
    p = re.sub(r'(^| )([^aeiouɑæɪʊɒʌɜɝəɛɔˈˌ ]+)([ˈˌ])', r'\1\3\2', p)
    return ONSET.sub(r'\2\1', p)


def prepare(args):
    spelling, known, built, cmu = sources(args.ecdict, args.cmu)
    print('Built-in headwords', len(built), flush=True)
    counts = Counter()
    if args.queue:
        args.queue.mkdir(parents=True, exist_ok=True)
    args.dest.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(1, initializer=init_language, initargs=('gb',)) as uk, \
         ProcessPoolExecutor(1, initializer=init_language, initargs=('us',)) as us:
        for letter in string.ascii_lowercase:
            base = json.loads((DICTIONARY/f'{letter}.json').read_text())
            refs, pending, rows = {}, [], []
            for key, (ipa, *senses) in base.items():
                if key in built:
                    continue
                original = spelling[key]
                safe = eligible(key, original, senses, known)
                counts['source' if ipa else 'missing'] += 1
                if args.queue or (not ipa and safe):
                    pending.append((key, original, bool(ipa), safe))
            for i in range(0, len(pending), BLOCK):
                batch = pending[i:i+BLOCK]
                # Avoid fusing isolated letters with the following syllable in X-axis etc.
                inputs = [re.sub(r'^([a-zA-Z])-(?=[a-zA-Z]{2})', r'\1 ', original)
                          for _, original, _, _ in batch]
                a, b = uk.submit(transcribe, inputs), us.submit(transcribe, inputs)
                for (key, _, has_ipa, safe), gb, am in zip(batch, a.result(), b.result(), strict=True):
                    pair = [display(key, gb, True), display(key, am, False)] if safe and matches_us(key, am, cmu) else []
                    if not has_ipa and pair and all(pair):
                        refs[key] = pair
                        counts['phrases' if ' ' in key else 'singles'] += 1
                    if args.queue:
                        # Audio is a candidate for review even if it has no displayable IPA.
                        rows.append([key, gb, am, 'review' if not pair or not all(pair) else 'candidate'])
            if args.queue:
                (args.queue/f'{letter}.json').write_text(json.dumps(rows, ensure_ascii=False))
            raw = json.dumps(refs, sort_keys=True, separators=(',',':'), ensure_ascii=False)
            (args.dest/f'ipa-{letter}.json').write_text(raw+'\n')
            print(letter, len(pending), len(refs), counts, flush=True)
        def isolated(words):
            for start in range(0,len(words),BLOCK):
                chunk = words[start:start+BLOCK]
                gb = uk.submit(transcribe, chunk)
                am = us.submit(transcribe, chunk)
                for token, british, american in zip(chunk, gb.result(), am.result(), strict=True):
                    if token in cmu and not matches_us(token, american, cmu):
                        continue
                    yield token, (display(token,british,True), display(token,american,False))

        from phrase_ipa import supplement
        supplement(DICTIONARY, args.dest, ROOT/'src/lexicon.json', spelling, AMBIGUOUS,
                   isolated, args.audit)
    print(counts)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ecdict', type=Path)
    parser.add_argument('cmu', type=Path)
    parser.add_argument('--dest', type=Path, default=DICTIONARY)
    parser.add_argument('--queue', type=Path, help='Optional local directory for raw audio candidates')
    parser.add_argument('--audit', type=Path, help='Write a local report of the second pass, by phrase')
    prepare(parser.parse_args())
