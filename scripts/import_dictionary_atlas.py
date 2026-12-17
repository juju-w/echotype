"""Build optional Word Atlas reading packs from the pinned upstream tarball."""
import base64
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tarfile

REVISION = "c54bb96e427c369169a9c92c592d170c97951506"
PREFIX = "word-atlas-" + REVISION + "/"
CONTENT = "c892cccac179b3812693282b84f9f0c4653b224f302a111cd2f980e091c91ca5"
ALIASES = {"March": "march", "cheque": "cheque/check", "first aid": "first-aid", "air conditioning": "air-conditioning", "part time": "part-time"}
TARGET = Path("public/dictionary")
# The listening prompt here is the month, not the illustrated homograph.
MONTH = {
    "senses": [
        {
            "pos": "n.",
            "en": "The third month of the year.",
            "zh": "三月"
        }
    ],
    "ex": [
        {
            "en": "Our spring term starts in March.",
            "zh": "我们的春季学期三月开学。"
        },
        {
            "en": "Please send us your application by the end of March.",
            "zh": "请在三月底之前把申请发给我们。"
        }
    ],
    "col": [
        "in early March｜在三月初",
        "by the end of March｜到三月底为止"
    ],
    "tip": "月份 March 首字母大写。小写的 march 还可以表示行进或游行。"
}


def read_source(path):
    words, images = {}, {}
    with tarfile.open(path, "r|gz") as archive:
        for member in archive:
            if not member.isfile() or not member.name.startswith(PREFIX):
                continue
            name = member.name[len(PREFIX):]
            if name == "data/word-atlas.json":
                data = archive.extractfile(member).read()
                if hashlib.sha256(data).hexdigest() != CONTENT:
                    raise ValueError("Unexpected Word Atlas snapshot")
                words = {row["w"]: row for row in json.loads(data)}
            elif name.startswith("public/atlas/thumb/") and name.endswith(".webp"):
                image = archive.extractfile(member).read()
                if image[:4] != b"RIFF" or image[8:12] != b"WEBP":
                    raise ValueError(name)
                images[Path(name).stem] = "data:image/webp;base64," + base64.b64encode(image).decode("ascii")
    return words, images


def main(path):
    words, images = read_source(path)
    # Reuse the published audio offsets, including shared words and retired groups.
    packs = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", """
        import {parseBooks} from './src/catalog.js'
        import fs from 'node:fs'
        console.log(JSON.stringify(parseBooks(fs.readFileSync('src/books.txt','utf8')).packs))
    """]))
    output = {}
    total = 0
    for pack in packs:
        rows = {}
        for entry in pack["words"]:
            en = entry["en"]
            # The UI displays lowercase march separately, below the month's sense.
            if entry["voice"]["gb"] != "Word Atlas" and en != "cheque":
                continue
            word = words[ALIASES.get(en, en)]
            rows[en] = {key: word[key] for key in ("senses", "ex", "col", "tip")}
            rows[en]["image"] = images[word["id"]]
            if en == "March":
                rows[en]["month"] = MONTH
            if en in ("March", "cheque"):
                rows[en]["headword"] = word["w"]
        if rows:
            total += len(rows)
            output[f"atlas-{pack['id']}.json"] = json.dumps(
                rows, ensure_ascii=False, separators=(",", ":")
            ).replace("<", "\\u003c")
    if total != 7298:
        raise ValueError(f"Found {total} matches, expected 7298")
    for name, data in output.items():
        (TARGET / name).write_text(data, encoding="utf-8")
    print(f"{total} illustrated entries in {len(output)} packs")


if __name__ == "__main__":
    main(sys.argv[1])
