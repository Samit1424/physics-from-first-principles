# Class 11 & 12 Physics: JEE & NEET (chapter practice site)

Static site (free hosting on GitHub Pages / Cloudflare Pages). No backend; progress is saved in each student's browser.

## Run locally
    python3 -m http.server 8765 --directory website
Then open http://localhost:8765 (opening index.html as a file will not work, because it fetches JSON).

## Add or change a chapter
1. Edit `data/src/<chapter>.src.json`: concepts (+ YouTube video id), JEE Advanced PYQ ids with concept tags, original practice questions.
2. `python3 tools/build_chapter.py <chapter>` writes `data/<chapter>.json` and downloads figures to `img/<chapter>/`.
3. Open `?chapter=<chapter>`.

## Connecting a YouTube video to a concept
In `data/src/<chapter>.src.json`, on the concept:
- `"video"`: the 11-character id from `youtube.com/watch?v=<id>`
- `"revise_at"`: e.g. `"4:32"`, where the key idea starts; `"revise_label"`: short text shown after it
- `"solved_in_video"`: `{ "<question id>": "7:10" }` for PYQs you solve on screen
Then rebuild. The build stops with a clear message on a bad id or timestamp.

## Deep links (put these in video descriptions)
- `?chapter=units-dimensions&concept=errors`: that concept's questions (use the "Copy link" button on a concept card)
- add `&source=NEET` or `&source=JEE%20Advanced` to filter by exam
- `&q=<question id>`: jump to one question
- `&view=progress`: the student's progress page

## Sources
- JEE Advanced PYQs: Hugging Face `propar2750/jee-advanced` (MIT). Answer keys were extracted by a model: verify before publishing.
- NEET PYQs 2016–2024: Hugging Face `dipikakhullar/neet` (English file). Answers checked by hand for the 15 used.
- Practice questions: original.
