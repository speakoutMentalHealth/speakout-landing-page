#!/usr/bin/env python3
"""Generate a local draft audiobook. Never publishes or sends book text to an API."""
import argparse
import hashlib
import importlib.metadata
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

# Cache the licensed weights/voice files separately before invoking this script.
os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TRANSFORMERS_OFFLINE"] = "1"
VOICES = {"af_heart": ("a", "American English – female"),
          "am_michael": ("a", "American English – male"),
          "bf_emma": ("b", "British English – female"),
          "bm_fable": ("b", "British English – male")}
ID = re.compile(r"^[A-Za-z0-9_-]{1,180}$")

def require(condition, message):
    if not condition:
        raise ValueError(message)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Local JSON with bookId, title, rightsConfirmed, accessType=free, sections [{id,title,paragraphs}]")
    parser.add_argument("--voice", choices=VOICES, default="bf_emma")
    parser.add_argument("--out", type=Path, required=True, help="Private output directory outside the website repository")
    parser.add_argument("--speed", type=float, default=0.95)
    args = parser.parse_args()
    require(0.75 <= args.speed <= 1.15, "Choose a natural speed between 0.75 and 1.15.")
    require(shutil.which("ffmpeg"), "Install FFmpeg before generation.")
    source = json.loads(args.source.read_text(encoding="utf-8"))
    book = source.get("bookId", "")
    require(isinstance(book, str) and ID.fullmatch(book), "Invalid book ID.")
    require(source.get("accessType") == "free" and source.get("rightsConfirmed") is True,
            "Only rights-cleared free-book source files may use the public edition pipeline.")
    sections = source.get("sections", [])
    require(isinstance(sections, list) and 0 < len(sections) <= 500, "Invalid sections.")
    out = args.out.resolve()
    repo = Path(__file__).resolve().parents[2]
    require(out != repo and repo not in out.parents, "Draft output must remain outside the website repository.")
    require(not out.exists() or not any(out.iterdir()), "Use an empty output directory.")
    for s in sections:
        require(isinstance(s.get("id"), str) and ID.fullmatch(s["id"]), "Invalid section ID.")
        require(isinstance(s.get("title"), str) and s["title"].strip(), "Missing section title.")
        paragraphs = s.get("paragraphs")
        require(isinstance(paragraphs, list) and paragraphs and
                all(isinstance(p,str) and 0 < len(p.strip()) <= 3000 for p in paragraphs),
                "Use nonempty reviewed text blocks no longer than 3000 characters.")
    require(len({s["id"] for s in sections}) == len(sections), "Duplicate section ID.")
    # Heavy dependencies are intentionally not installed or imported in the website.
    import numpy as np
    import soundfile as sf
    from kokoro import KPipeline
    lang, label = VOICES[args.voice]
    pipeline = KPipeline(lang_code=lang, repo_id="hexgrad/Kokoro-82M", device="cpu")
    out.mkdir(parents=True, exist_ok=True)
    tracks = []
    for section in sections:
        folder = out / "assets" / "audiobooks" / book / args.voice
        folder.mkdir(parents=True, exist_ok=True)
        target = folder / (section["id"] + ".mp3")
        with tempfile.TemporaryDirectory() as scratch:
            wave = Path(scratch) / "chapter.wav"
            cues, position = [], 0
            with sf.SoundFile(wave, mode="w", samplerate=24000, channels=1, subtype="PCM_16") as stream:
                for paragraph in section["paragraphs"]:
                    text = " ".join(paragraph.split())
                    start = position
                    spoken = 0
                    for _, _, sound in pipeline(text, voice=args.voice, speed=args.speed):
                        audio = np.asarray(sound, dtype=np.float32).reshape(-1)
                        require(len(audio)>0 and np.isfinite(audio).all(), "Empty or invalid audio segment.")
                        stream.write(audio)
                        spoken += len(audio)
                    require(spoken>0, "No audio returned for paragraph.")
                    position += spoken
                    cues.append({"text":text,"start":round(start/24000,4),"end":round(position/24000,4)})
                    silence = np.zeros(4800, dtype=np.float32)
                    stream.write(silence)
                    position += len(silence)
            subprocess.run(["ffmpeg","-nostdin","-v","error","-i",str(wave),"-ac","1","-ar","24000","-b:a","48k",str(target)],check=True)
        tracks.append({"voiceId":args.voice,"sectionId":section["id"],"title":section["title"],"label":label,
                       "path":target.relative_to(out).as_posix(),"duration":round(position/24000,4),"cues":cues,
                       "sha256":hashlib.sha256(target.read_bytes()).hexdigest()})
    manifest = {"version":1,"books":[{"bookId":book,"status":"draft","rightsConfirmed":True,"reviewer":None,
        "reviewedAt":None,"sourceSha256":hashlib.sha256(args.source.read_bytes()).hexdigest(),
        "engine":"hexgrad/Kokoro-82M","engineVersion":importlib.metadata.version("kokoro"),"tracks":tracks}]}
    (out/"draft-manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("Draft generated. Listen and review every chapter before releasing. No publication performed.")

if __name__ == "__main__":
    main()
