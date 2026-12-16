"""Offline listening triage. Use a separate JSON cache and a local faster-whisper base model."""
import argparse
import base64
import hashlib
import io
import json
import os
from pathlib import Path

os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TOKENIZERS_PARALLELISM"] = "false"

import numpy as np
from faster_whisper import WhisperModel
from faster_whisper.audio import decode_audio


def transcribe(model, data):
    samples = np.pad(decode_audio(io.BytesIO(data)), (1600, 4800))
    segments, _ = model.transcribe(
        samples, language="en", beam_size=1, temperature=0,
        without_timestamps=True, condition_on_previous_text=False,
        vad_filter=False, chunk_length=5,
    )
    segments = list(segments)
    text = " ".join(s.text.strip() for s in segments)
    score = round(float(segments[0].avg_logprob), 2) if segments else None
    return text, score


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path, help="JSON file keyed by MP3 SHA-256")
    args = parser.parse_args()
    state = args.cache
    cache = json.loads(state.read_text()) if state.exists() else {}
    source = Path(__file__).resolve().parents[1] / "public"
    model = None
    count = 0
    for pack in sorted(source.glob("audio-*.json"), key=lambda p: int(p.stem.split("-")[1])):
        changed = False
        for word, pair in json.loads(pack.read_text()).items():
            for region, encoded in pair.items():
                data = base64.b64decode(encoded, validate=True)
                key = hashlib.sha256(data).hexdigest()
                if key in cache:
                    if cache[key][:2] != [word, region]:
                        raise ValueError(f"Cached clip belongs to a different entry: {word} {region}")
                    continue
                if model is None:
                    model = WhisperModel("base", device="cpu", local_files_only=True,
                                         compute_type="float32", cpu_threads=4)
                transcript, score = transcribe(model, data)
                cache[key] = [word, region, transcript, score]
                count += 1
                changed = True
        if changed:
            state.parent.mkdir(parents=True, exist_ok=True)
            tmp = state.with_suffix(state.suffix + ".tmp")
            tmp.write_text(json.dumps(cache, ensure_ascii=False))
            tmp.replace(state)
            print(pack.name, count, "new clips", flush=True)
    print(count, "new clips transcribed")


if __name__ == "__main__":
    main()
