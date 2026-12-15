"""Build a chapter's question file for the website.

Reads data/src/<chapter>.src.json (concepts, hand-picked PYQ ids with concept
tags, original practice questions), fetches the PYQs from the Hugging Face
datasets-server, downloads their figures, and writes data/<chapter>.json.

Usage:  python3 tools/build_chapter.py units-dimensions
"""
import json, re, sys, time, urllib.request, urllib.parse
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
API = "https://datasets-server.huggingface.co/rows"


def get_json(url):
    with urllib.request.urlopen(url, timeout=60) as r:
        return json.load(r)


def fetch_all_rows(dataset, split="test", page=100):
    rows, offset = [], 0
    while True:
        q = urllib.parse.urlencode(dict(dataset=dataset, config="default",
                                        split=split, offset=offset, length=page))
        d = get_json(f"{API}?{q}")
        rows += [r["row"] for r in d["rows"]]
        offset += page
        if offset >= d["num_rows_total"]:
            return rows
        time.sleep(0.5)


def to_question(r, concepts, img_dir, chapter):
    q = r["question_text"]
    images = []
    for i, img in enumerate(r.get("images") or []):
        name = f"{r['id']}_{i}.jpg"
        dest = img_dir / name
        if not dest.exists():
            urllib.request.urlretrieve(img["src"], dest)
        images.append(f"img/{chapter}/{name}")
    for fig in r.get("image_ids") or []:  # drop "[FIG_1]" placeholders; figures render below
        q = q.replace(f"[{fig}]", "")
    ans = json.loads(r["correct_answer"])
    return {
        "id": r["id"],
        "source": "pyq",
        "exam": "JEE Advanced",
        "year": r["year"],
        "paper": r["paper"],
        "type": r["type"],
        "concepts": concepts,
        "question": q.strip(),
        "options": (r.get("options") or {}).get("choices") or [],
        "images": images,
        "answer": ans,
        "marking": r.get("marking"),
    }


def normalise_type(q):
    # The site only needs three behaviours: one option, several options, a number.
    t = q["type"]
    if t in ("integer", "single_digit_integer", "numerical"):
        q["type"] = "numerical"
    elif t not in ("single_correct", "multi_correct"):
        raise ValueError(f"{q['id']}: unsupported type {t}")
    return q


def neet_questions(cfg):
    """NEET papers 2016-2024 (English). Rows hold options as a list and the
    answer as a 0-based index; LaTeX backslashes are stored doubled."""
    url = f"https://huggingface.co/datasets/{cfg['dataset']}/resolve/main/{cfg['file']}"
    with urllib.request.urlopen(url, timeout=120) as r:
        rows = json.load(r)
    by_key = {}
    for x in rows:
        if x["category_en"].lower() == "physics":
            by_key.setdefault(f"{x['file_name'][5:9]}_Q{x['original_question_num']}", []).append(x)
    # A few keys hold two different questions (e.g. 2024_Q20). Such a key must name
    # a phrase from the wanted question: "2024_Q20|metal cube".
    def pick(tag):
        key, _, phrase = tag.partition("|")
        hits = [x for x in by_key.get(key, []) if phrase.lower() in x["question"].lower()]
        if len(hits) != 1:
            sys.exit(f"NEET {tag}: {len(hits)} matches; add or fix a '|phrase' to pick one")
        return key, hits[0]
    fix = lambda s: str(s).replace("\\\\", "\\")
    out = []
    for tag, tags in cfg["tags"].items():
        key, x = pick(tag)
        labels = [str(i + 1) for i in range(len(x["options"]))]  # NEET numbers options 1-4
        out.append({
            "id": f"NEET_{key}",
            "source": "pyq",
            "exam": "NEET",
            "year": int(key[:4]),
            "type": "single_correct",
            "concepts": tags,
            "question": fix(x["question"]),
            "options": [{"label": l, "text": fix(o)} for l, o in zip(labels, x["options"])],
            "images": [],
            "answer": {"kind": "option", "value": [labels[int(x["answer"])]]},
        })
    return out


TIMESTAMP = re.compile(r"^(\d+:)?\d{1,2}:\d{2}$")  # 4:32 or 1:04:32


def check_video_fields(concepts, question_ids):
    """Catch typos before they become broken links on the site."""
    for c in concepts:
        cid = c["id"]
        if c.get("video") and not re.fullmatch(r"[\w-]{11}", c["video"]):
            sys.exit(f"{cid}: 'video' must be the 11-character YouTube id, not a URL")
        if c.get("release"):
            try:  # the site hides the video until this moment, so it must carry a time zone
                if datetime.fromisoformat(c["release"]).tzinfo is None:
                    raise ValueError
            except ValueError:
                sys.exit(f"{cid}: 'release' must be ISO 8601 with offset, e.g. 2026-12-15T18:00:00+05:30")
        stamps = [c.get("revise_at")] + list((c.get("solved_in_video") or {}).values())
        for t in filter(None, stamps):
            if not TIMESTAMP.match(t):
                sys.exit(f"{cid}: bad timestamp {t!r}; use m:ss or h:mm:ss")
        if any(stamps) and not c.get("video"):
            print(f"  note: {cid} has timestamps but no 'video' id yet; its links appear once the id is set")
        unknown = set(c.get("solved_in_video") or {}) - question_ids
        if unknown:
            sys.exit(f"{cid}: solved_in_video names unknown question(s) {unknown}")


def main(chapter):
    src = json.loads((ROOT / "data/src" / f"{chapter}.src.json").read_text())
    img_dir = ROOT / "img" / chapter
    img_dir.mkdir(parents=True, exist_ok=True)

    pyq_cfg = src["pyq_jee_advanced"]
    rows = {r["id"]: r for r in fetch_all_rows(pyq_cfg["dataset"])}
    missing = [i for i in pyq_cfg["tags"] if i not in rows]
    if missing:
        sys.exit(f"Not found in dataset: {missing}")

    questions = [normalise_type(to_question(rows[i], tags, img_dir, chapter))
                 for i, tags in pyq_cfg["tags"].items()]
    sources = [pyq_cfg]
    if "pyq_neet" in src:
        questions += neet_questions(src["pyq_neet"])
        sources.append(src["pyq_neet"])
    questions.sort(key=lambda q: (q["exam"], -q["year"], q["id"]))
    for p in src["practice"]:
        questions.append(normalise_type({**p, "source": "practice", "exam": "Practice",
                                         "options": p.get("options", []), "images": []}))

    known = {c["id"] for c in src["concepts"]}
    for q in questions:
        bad = set(q["concepts"]) - known
        if bad:
            sys.exit(f"{q['id']}: unknown concept(s) {bad}")
    check_video_fields(src["concepts"], {q["id"] for q in questions})

    out = {
        "chapter": src["chapter"],
        "concepts": src["concepts"],
        "questions": questions,
        "sources": [{"dataset": s["dataset"], "license": s["license"],
                     "url": f"https://huggingface.co/datasets/{s['dataset']}"} for s in sources],
    }
    dest = ROOT / "data" / f"{chapter}.json"
    dest.write_text(json.dumps(out, ensure_ascii=False, indent=1))
    n_pyq = sum(q["source"] == "pyq" for q in questions)
    print(f"Wrote {dest.relative_to(ROOT)}: {n_pyq} PYQs + {len(questions) - n_pyq} practice")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "units-dimensions")
