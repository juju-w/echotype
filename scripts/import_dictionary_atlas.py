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
ALIASES = {"first aid": "first-aid", "air conditioning": "air-conditioning", "part time": "part-time"}
TARGET = Path("public/dictionary")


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
            # The Atlas illustration for the verb "march" is wrong for the month.
            if entry["voice"]["gb"] != "Word Atlas" or en == "March":
                continue
            word = words[ALIASES.get(en, en)]
            rows[en] = {key: word[key] for key in ("senses", "ex", "col", "tip")}
            rows[en]["image"] = images[word["id"]]
        if rows:
            total += len(rows)
            output[f"atlas-{pack['id']}.json"] = json.dumps(
                rows, ensure_ascii=False, separators=(",", ":")
            ).replace("<", "\\u003c")
    if total != 7296:
        raise ValueError(f"Found {total} matches, expected 7296")
    for name, data in output.items():
        (TARGET / name).write_text(data, encoding="utf-8")
    print(f"{total} illustrated entries in {len(output)} packs")


if __name__ == "__main__":
    main(sys.argv[1])
