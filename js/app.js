import { loadAttempts, recordAttempt, resetAttempts, masteryScore, strengthLabel } from "./progress.js";

// Deep links: ?chapter=units-dimensions&concept=errors&source=NEET&view=progress&q=<questionId>
const PARAMS = new URLSearchParams(location.search);
const CHAPTER = PARAMS.get("chapter") || "units-dimensions";
const $ = (s, el = document) => el.querySelector(s);
let DATA, conceptById, VIEW = "concepts";

// ---------- helpers ----------
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// "4:32" or "1:04:32" -> seconds
const toSeconds = t => t.split(":").reduce((acc, part) => acc * 60 + Number(part), 0);
const ytLink = (c, t) => `https://www.youtube.com/watch?v=${encodeURIComponent(c.video)}${t ? `&t=${toSeconds(t)}s` : ""}`;

// Videos are scheduled on YouTube; until `release` passes they are private, so links would 404.
// Questions stay open from day one; only the video parts wait for the premiere.
const isLive = c => !!c.video && (!c.release || Date.now() >= Date.parse(c.release));
// Notes, handbook and questions for a concept open with its video, so students watch first.
// A question spanning several concepts opens when the last of them premieres.
const released = c => !c.release || Date.now() >= Date.parse(c.release);
const unlockAt = q => Math.max(0, ...q.concepts.map(id => Date.parse(conceptById[id].release) || 0));
const qOpen = q => Date.now() >= unlockAt(q);
const lockedBtn = c => `<span class="pill locked-pill" title="Questions open when the video premieres">🔒 ${esc(premiere(c))}</span>`;
const premiere = c => new Date(c.release).toLocaleString("en-IN", {
  timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
}) + " IST";

// Link that opens this site on one concept's questions (for YouTube descriptions).
function conceptLink(conceptId) {
  const u = new URL(location.pathname, location.origin);
  u.searchParams.set("chapter", CHAPTER);
  u.searchParams.set("concept", conceptId);
  return u.toString();
}

// Keep the address bar in step with what is on screen, so any page can be shared as-is.
function syncUrl() {
  const u = new URLSearchParams({ chapter: CHAPTER });
  if (VIEW === "practice") {
    const con = $("#f-concept").value, src = $("#f-source").value;
    if (con !== "all") u.set("concept", con); else u.set("view", "practice");
    if (src !== "all") u.set("source", src);
  } else if (VIEW === "progress") u.set("view", "progress");
  history.replaceState(null, "", `?${u}`);
}

// Where a question is worked through in a video, if anywhere.
function solvedInVideo(qid) {
  const c = DATA.concepts.find(c => isLive(c) && c.solved_in_video?.[qid]);
  return c ? { c, t: c.solved_in_video[qid] } : null;
}

function renderMath(el) {
  if (!window.renderMathInElement) return;
  window.renderMathInElement(el, {
    delimiters: [
      { left: "$$", right: "$$", display: true },
      { left: "\\[", right: "\\]", display: true },
      { left: "$", right: "$", display: false },
      { left: "\\(", right: "\\)", display: false },
    ],
    throwOnError: false,
  });
}

// Text from the datasets is Markdown-ish LaTeX: keep line breaks, escape HTML.
const textToHtml = s => esc(s).replace(/\n{2,}/g, "<br><br>").replace(/\n/g, " ");

function questionsFor(conceptId) {
  return DATA.questions.filter(q => q.concepts.includes(conceptId));
}

function conceptStats(conceptId) {
  const attempts = loadAttempts();
  const qs = questionsFor(conceptId);
  const history = qs.filter(q => attempts[q.id]?.length).map(q => ({ qid: q.id, attempts: attempts[q.id] }));
  const score = masteryScore(history, qs.length);
  return { total: qs.length, tried: history.length, score, label: strengthLabel(score) };
}

// ---------- answer checking ----------
// "any_of": the official key accepts more than one answer (e.g. JEE Advanced 2026 P2 Q8).
function isCorrect(q, given, a = q.answer) {
  if (a.kind === "any_of") return a.value.some(alt => isCorrect(q, given, alt));
  if (a.kind === "option") {
    const want = [...a.value].sort().join();
    return [...given].sort().join() === want;
  }
  const x = parseFloat(given);
  if (Number.isNaN(x)) return false;
  if (a.kind === "number") return Math.abs(x - a.value) <= Math.max(0.01, Math.abs(a.value) * 0.01);
  if (a.kind === "range") return x >= a.min - 1e-9 && x <= a.max + 1e-9;
  return false;
}

function answerText(q, a = q.answer) {
  if (a.kind === "any_of") return a.value.map(alt => answerText(q, alt)).join("  or  ");
  if (a.kind === "option") return a.value.join(", ");
  if (a.kind === "number") return String(a.value);
  if (a.kind === "range") return a.min === a.max ? String(a.min) : `${a.min} to ${a.max}`;
  return "?";
}

// ---------- views ----------
function renderConcepts() {
  const el = $("#view-concepts");
  el.innerHTML = `<p class="lead">Each concept has its own questions, and a video where one is ready.
    Your progress is tracked <b>per concept</b>, so you know exactly what to revise.</p>
    <div class="grid">${DATA.concepts.map(c => {
      const s = conceptStats(c.id);
      const qs = questionsFor(c.id);
      const count = exam => qs.filter(q => q.exam === exam).length;
      return `<article class="card concept">
        <div class="card-head"><h3>${esc(c.name)}</h3><span class="pill ${s.label.cls}">${s.label.text}</span></div>
        <p>${esc(c.blurb)}</p>
        <div class="video ${isLive(c) ? "" : "empty"}">${isLive(c)
          ? `<iframe src="https://www.youtube-nocookie.com/embed/${esc(c.video)}${c.start ? `?start=${Number(c.start)}` : ""}" title="${esc(c.name)}" allowfullscreen loading="lazy"></iframe>`
          : c.video ? `▶ Video premieres ${esc(premiere(c))}` : "Derivation video coming soon"}</div>
        <div class="card-foot"><span class="muted">JEE Adv ${count("JEE Advanced")} · NEET ${count("NEET")} · Practice ${count("Practice")}</span>
          ${released(c) ? `<button class="btn small" data-practice="${esc(c.id)}">Practise →</button>` : lockedBtn(c)}</div>
        <button class="link-btn copy" data-copy-link="${esc(c.id)}" title="${esc(conceptLink(c.id))}">Copy link for video description</button>
      </article>`;
    }).join("")}</div>`;
  renderMath(el);
}

function renderQuestions() {
  const src = $("#f-source").value, con = $("#f-concept").value, unsolved = $("#f-unsolved").checked;
  const attempts = loadAttempts();
  const matching = DATA.questions.filter(q =>
    (src === "all" || q.exam === src) &&
    (con === "all" || q.concepts.includes(con)) &&
    (!unsolved || !attempts[q.id]?.some(a => a.ok)));
  const qs = matching.filter(qOpen);
  const locked = matching.filter(q => !qOpen(q));
  $("#f-count").textContent = `${qs.length} question${qs.length === 1 ? "" : "s"}${locked.length ? ` · ${locked.length} locked` : ""}`;
  const list = $("#question-list");
  list.innerHTML = (qs.map((q, i) => questionCard(q, i + 1, attempts[q.id])).join("") ||
    (locked.length ? "" : `<p class="muted">No questions match. Try another filter.</p>`)) + lockedSummary(locked);
  renderMath(list);
  syncUrl();
}

// One line per premiere: how many questions it opens and which video to watch first.
function lockedSummary(locked) {
  const byTime = new Map();
  locked.forEach(q => { const t = unlockAt(q); byTime.set(t, [...(byTime.get(t) || []), q]); });
  return [...byTime].sort((a, b) => a[0] - b[0]).map(([t, qs]) => {
    const vids = DATA.concepts.filter(c => Date.parse(c.release) === t && qs.some(q => q.concepts.includes(c.id)));
    const when = premiere({ release: new Date(t).toISOString() });
    return `<div class="card locked-q"><span class="lock-icon">🔒</span><div>
      <b>${qs.length} question${qs.length === 1 ? "" : "s"} unlock ${esc(when)}</b>
      <p class="muted">Watch ${vids.map(c => esc(c.name)).join(" and ")} first, then come back to practise.</p></div></div>`;
  }).join("");
}

function questionCard(q, n, tries) {
  const meta = q.source !== "pyq" ? "Practice · original"
    : `${q.exam} ${q.year}${q.paper ? ` · Paper ${q.paper}` : ""}`;
  const multi = q.type === "multi_correct";
  const solvedBefore = tries?.some(a => a.ok);
  const inputs = q.type === "numerical"
    ? `<input class="num" type="text" inputmode="decimal" placeholder="Your answer" aria-label="Numerical answer">`
    : q.options.map(o => `<label class="opt"><input type="${multi ? "checkbox" : "radio"}" name="q-${esc(q.id)}" value="${esc(o.label)}">
        <span class="opt-label">${esc(o.label)}</span><span>${textToHtml(o.text)}</span></label>`).join("");
  return `<article class="card q" data-qid="${esc(q.id)}">
    <div class="card-head">
      <span class="muted">Q${n} · ${esc(meta)} · ${q.type === "numerical" ? "Numerical" : multi ? "One or more correct" : "Single correct"}</span>
      ${solvedBefore ? `<span class="pill good">Solved</span>` : tries?.length ? `<span class="pill weak">Retry</span>` : ""}
    </div>
    <div class="q-text">${textToHtml(q.question)}</div>
    ${q.images.map(src => `<img class="fig" src="${esc(src)}" alt="Figure for this question" loading="lazy">`).join("")}
    <div class="opts">${inputs}</div>
    <div class="row">
      <button class="btn check">Check answer</button>
      <span class="chips">${q.concepts.map(c => `<span class="chip">${esc(conceptById[c].name)}</span>`).join("")}</span>
    </div>
    <div class="feedback" hidden></div>
  </article>`;
}

function checkQuestion(card) {
  const q = DATA.questions.find(x => x.id === card.dataset.qid);
  const given = q.type === "numerical"
    ? $(".num", card).value.trim()
    : [...card.querySelectorAll("input:checked")].map(i => i.value);
  if (!given.length) return;
  const ok = isCorrect(q, given);
  recordAttempt(q.id, ok);
  const fb = $(".feedback", card);
  fb.hidden = false;
  fb.className = `feedback ${ok ? "ok" : "bad"}`;
  const solved = solvedInVideo(q.id);
  const walkthrough = solved ? `<div class="vid-link"><a href="${esc(ytLink(solved.c, solved.t))}" target="_blank" rel="noopener">
    ▶ Solved step by step in the video at ${esc(solved.t)}</a></div>` : "";
  const revise = ok ? "" : `<div class="revise"><b>Revise:</b>${q.concepts.map(id => reviseLine(conceptById[id])).join("")}</div>`;
  fb.innerHTML = `<b>${ok ? "Correct!" : "Not quite."}</b> Answer: <b>${esc(answerText(q))}</b>
    ${q.solution ? `<div class="sol">${textToHtml(q.solution)}</div>` : ""}${walkthrough}${revise}`;
  renderMath(fb);
}

// One concept to revise: jump to the exact moment in its video when we have one.
function reviseLine(c) {
  const watch = !c.video ? ""
    : !isLive(c) ? `<i class="muted">Video premieres ${esc(premiere(c))}</i>`
    : c.revise_at
      ? `<a href="${esc(ytLink(c, c.revise_at))}" target="_blank" rel="noopener">▶ Watch at ${esc(c.revise_at)}${c.revise_label ? `: ${esc(c.revise_label)}` : ""}</a>`
      : `<a href="${esc(ytLink(c))}" target="_blank" rel="noopener">▶ Watch the derivation</a>`;
  return `<div class="revise-row"><span>${esc(c.name)}</span>${watch}
    <button class="link-btn" data-goto-concept="${esc(c.id)}">More questions</button></div>`;
}

function renderProgress() {
  const attempts = loadAttempts();
  const ids = new Set(DATA.questions.map(q => q.id));
  const tried = Object.keys(attempts).filter(id => ids.has(id));
  const solved = tried.filter(id => attempts[id].some(a => a.ok));
  $("#progress-summary").innerHTML = `<div class="stats">
    <div><b>${tried.length}</b><span>tried</span></div>
    <div><b>${solved.length}</b><span>solved</span></div>
    <div><b>${DATA.questions.length}</b><span>in chapter</span></div></div>`;

  const rows = DATA.concepts.map(c => ({ c, s: conceptStats(c.id) }))
    // weakest first, untried last: the top of the list is "revise this next"
    .sort((a, b) => (a.s.score ?? 2) - (b.s.score ?? 2));
  $("#progress-list").innerHTML = `<h3>Concepts, weakest first</h3>` + rows.map(({ c, s }) => `
    <div class="prow">
      <div class="pname">${esc(c.name)}<span class="muted">${s.tried}/${s.total} tried</span></div>
      <div class="bar"><div class="fill ${s.label.cls}" style="width:${s.score === null ? 0 : Math.round(s.score * 100)}%"></div></div>
      <span class="pill ${s.label.cls}">${s.score === null ? s.label.text : `${Math.round(s.score * 100)}% · ${s.label.text}`}</span>
      ${released(c) ? `<button class="btn small" data-practice="${esc(c.id)}">Practise</button>` : lockedBtn(c)}
    </div>`).join("");
}

function show(view) {
  VIEW = view;
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.view === view));
  document.querySelectorAll(".view").forEach(v => v.hidden = v.id !== `view-${view}`);
  if (view === "concepts") renderConcepts();
  if (view === "practice") renderQuestions();
  if (view === "progress") renderProgress();
  if (view !== "practice") syncUrl();
  window.scrollTo(0, 0);
}

// Apply ?concept= / ?source= / ?view= / ?q= from the link the student arrived with.
function openFromUrl() {
  const concept = PARAMS.get("concept"), source = PARAMS.get("source"), qid = PARAMS.get("q");
  const view = PARAMS.get("view");
  if (concept && conceptById[concept]) $("#f-concept").value = concept;
  if (source && [...$("#f-source").options].some(o => o.value === source)) $("#f-source").value = source;
  const target = qid ? DATA.questions.find(q => q.id === qid) : null;
  if (target && $("#f-concept").value !== "all" && !target.concepts.includes($("#f-concept").value)) {
    $("#f-concept").value = "all";  // the question must be in the filtered list
  }
  const wantsPractice = concept || source || target || view === "practice";
  show(view === "progress" ? "progress" : wantsPractice ? "practice" : "concepts");
  if (target) {
    const card = document.querySelector(`[data-qid="${CSS.escape(target.id)}"]`);
    card?.scrollIntoView({ block: "start" });
    card?.classList.add("highlight");
  }
}

function practiseConcept(id) {
  $("#f-concept").value = id;
  $("#f-source").value = "all";
  show("practice");
}

// ---------- boot ----------
async function boot() {
  DATA = await (await fetch(`data/${CHAPTER}.json`)).json();
  conceptById = Object.fromEntries(DATA.concepts.map(c => [c.id, c]));
  document.title = `${DATA.chapter.title} · Class 11 & 12 Physics: JEE & NEET`;
  $("#chapter-title").textContent = DATA.chapter.title;
  $("#chapter-sub").textContent = `Class ${DATA.chapter.class} · ${DATA.chapter.ncert}`;
  $("#notes-link").href = `notes-${CHAPTER}.html`;
  $("#handbook-link").href = `handbook-${CHAPTER}.html`;
  document.querySelectorAll(".chapter-switch a").forEach(a =>
    a.classList.toggle("current", new URLSearchParams(a.search).get("chapter") === CHAPTER));
  $("#f-concept").innerHTML += DATA.concepts.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");

  // An open tab picks up each premiere without a reload: redraw just after the next one.
  const nextUnlock = Math.min(...DATA.concepts.map(c => Date.parse(c.release)).filter(t => t > Date.now()));
  if (Number.isFinite(nextUnlock)) setTimeout(() => location.reload(), Math.min(nextUnlock - Date.now() + 2000, 2 ** 31 - 1));

  document.querySelectorAll(".tab").forEach(t => t.addEventListener("click", () => show(t.dataset.view)));
  ["#f-source", "#f-concept", "#f-unsolved"].forEach(s => $(s).addEventListener("change", renderQuestions));
  document.addEventListener("click", e => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.classList.contains("check")) checkQuestion(t.closest(".q"));
    if (t.dataset.practice) practiseConcept(t.dataset.practice);
    if (t.dataset.gotoConcept) practiseConcept(t.dataset.gotoConcept);
    if (t.dataset.copyLink) {
      navigator.clipboard.writeText(conceptLink(t.dataset.copyLink))
        .then(() => { t.textContent = "Link copied ✓"; setTimeout(() => t.textContent = "Copy link for video description", 1500); })
        .catch(() => prompt("Copy this link:", conceptLink(t.dataset.copyLink)));
    }
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Enter" && e.target.classList?.contains("num")) checkQuestion(e.target.closest(".q"));
  });
  $("#reset").addEventListener("click", () => {
    if (confirm("Clear all your answers and progress for this site?")) { resetAttempts(); renderProgress(); }
  });

  // KaTeX loads with "defer"; wait for it before the first render.
  if (!window.renderMathInElement) await new Promise(r => window.addEventListener("load", r, { once: true }));
  openFromUrl();
}

boot().catch(err => {
  $("#chapter-title").textContent = "Could not load questions";
  $("#chapter-sub").textContent = `${err.message}. Open this site through a web server (see README), not as a file.`;
});
