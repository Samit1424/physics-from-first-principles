// Progress is stored only in the student's browser (localStorage): free, no login.
// Shape: { "<questionId>": [ { ok: true|false, t: <ms timestamp> }, ... ] }
const STORE_KEY = "pfr.attempts.v1";

export function loadAttempts() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; }
  catch { return {}; }
}

export function recordAttempt(qid, ok) {
  const all = loadAttempts();
  (all[qid] ||= []).push({ ok, t: Date.now() });
  localStorage.setItem(STORE_KEY, JSON.stringify(all));
}

export function resetAttempts() {
  localStorage.removeItem(STORE_KEY);
}

/**
 * How strong is a student on ONE concept?
 *
 * @param {Array<{qid:string, attempts:Array<{ok:boolean,t:number}>}>} history
 *        one entry per question tagged with this concept that the student has
 *        tried at least once; attempts are in time order.
 * @param {number} totalQuestions  how many questions this concept has in all.
 * @returns {number|null}  0..1 strength, or null if there is not enough evidence yet.
 *
 * This number decides which concepts the site tells students to revise, so it is
 * the heart of the "what needs revision" feature.
 */
export function masteryScore(history, totalQuestions) {
  // TODO(you): replace this simple rule with your own teaching judgement.
  // Right now: share of questions whose LATEST attempt was correct.
  if (history.length === 0) return null;
  const solved = history.filter(h => h.attempts.at(-1).ok).length;
  return solved / history.length;
}

// Labels shown on the progress page.
export function strengthLabel(score) {
  if (score === null) return { text: "Not started", cls: "none" };
  if (score >= 0.75) return { text: "Strong", cls: "good" };
  if (score >= 0.5) return { text: "Getting there", cls: "mid" };
  return { text: "Needs revision", cls: "weak" };
}
