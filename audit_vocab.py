"""检查 ECDICT 词表的字段覆盖和自选场景词。只输出统计，不复制原词典。"""

import argparse
import csv
import hashlib
import json
from pathlib import Path
import re


# 预先选定的 40 个练习目标，用于观察漏项，不是考试频率样本。
SCENES = {
    "住宿": "accommodation apartment deposit rent landlord tenant lease furniture kitchen electricity",
    "校园": "library lecture tutorial seminar assignment laboratory campus registration tuition timetable",
    "出行": "airport departure arrival luggage platform passenger reservation ticket return journey",
    "生活": "appointment insurance address telephone postcode Wednesday February restaurant receipt membership",
}
PHRASES = ["credit card", "post office", "student card", "single room", "car park",
           "public transport", "take notes", "opening hours", "part time", "washing machine"]


def audit(path):
    targets = {word.lower() for group in SCENES.values() for word in group.split()} | set(PHRASES)
    available = set()
    tagged = set()
    data = dict(rows=0, ielts=0, chinese=0, phonetic=0, both=0, audio=0, multiword=0)
    digest = hashlib.sha256()
    with path.open("rb") as raw:
        for block in iter(lambda: raw.read(1024 * 1024), b""):
            digest.update(block)
    with path.open(encoding="utf-8-sig", newline="") as source:
        for entry in csv.DictReader(source):
            data["rows"] += 1
            word = entry["word"].strip().lower()
            if word in targets:
                available.add(word)
            if "ielts" not in entry["tag"].split():
                continue
            tagged.add(word)
            data["ielts"] += 1
            zh = bool(re.search(r"[\u4e00-\u9fff]", entry["translation"]))
            ipa = bool(entry["phonetic"].strip())
            data["chinese"] += zh
            data["phonetic"] += ipa
            data["both"] += zh and ipa
            data["audio"] += bool(entry["audio"].strip())
            data["multiword"] += len(word.split()) > 1

    def measure(words):
        keys = {w.lower() for w in words}
        return dict(total=len(keys), in_ielts=len(keys & tagged), in_full=len(keys & available),
                    missing_from_ielts=sorted(keys - tagged), missing_from_full=sorted(keys - available))

    return dict(sha256=digest.hexdigest(), **data, unique_ielts=len(tagged),
                scenes={name: measure(group.split()) for name, group in SCENES.items()},
                singles=measure(targets - set(PHRASES)), phrases=measure(PHRASES))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv_path", type=Path, help="ecdict.csv 所在路径")
    print(json.dumps(audit(parser.parse_args().csv_path), ensure_ascii=False, indent=2))
