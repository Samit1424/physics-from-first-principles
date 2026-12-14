// Renders the maths on the notes and handbook pages.
// \M \L \T \I \K colour the base dimensions the same way the videos do (see css/notes.css).
const dim = (cls, sym) => `\\htmlClass{${cls}}{\\mathrm{${sym}}}`;

const ist = iso => new Date(iso).toLocaleString("en-IN", {
  timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) + " IST";

// Content released alongside a video stays locked until that video premieres.
// The text is still in the page source: this is a nudge to watch first, not access control.
function lockUnreleased() {
  document.querySelectorAll("[data-unlock]").forEach(el => {
    if (Date.now() >= Date.parse(el.dataset.unlock)) return;
    const head = el.matches("section") ? el.querySelector("h2") : el.querySelector(":scope > b");
    const card = document.createElement("div");
    card.className = "locked";
    card.innerHTML = `<span class="lock-icon">🔒</span><div><b></b><p></p></div>`;
    card.querySelector("b").textContent = `Unlocks ${ist(el.dataset.unlock)}`;
    card.querySelector("p").textContent = `Watch ${el.dataset.label} first, then come back for the notes.`;
    el.replaceChildren(...(head ? [head] : []), card);
    if (!el.matches("section")) el.classList.add("is-locked");
  });
  // Re-check at the next unlock so an open tab updates without a reload.
  const next = [...document.querySelectorAll("[data-unlock]")].map(e => Date.parse(e.dataset.unlock)).filter(t => t > Date.now());
  if (next.length) setTimeout(() => location.reload(), Math.min(Math.min(...next) - Date.now() + 2000, 2 ** 31 - 1));
}

document.addEventListener("DOMContentLoaded", () => {
  lockUnreleased();
  window.renderMathInElement(document.body, {
    delimiters: [
      { left: "$$", right: "$$", display: true },
      { left: "$", right: "$", display: false },
    ],
    macros: {
      "\\M": dim("dM", "M"), "\\L": dim("dL", "L"), "\\T": dim("dT", "T"),
      "\\I": dim("dI", "I"), "\\K": dim("dK", "K"),
    },
    trust: ctx => ctx.command === "\\htmlClass",  // only the colour classes, nothing else
    throwOnError: false,
  });
  // Scheduled videos are private until they premiere: show the date instead of a dead link.
  document.querySelectorAll("a[data-release]").forEach(a => {
    if (Date.now() >= Date.parse(a.dataset.release)) return;
    const span = document.createElement("span");
    span.className = "muted";
    span.textContent = `${a.textContent} premieres ${ist(a.dataset.release)}`;
    a.replaceWith(span);
  });
  document.querySelector(".print-btn")?.addEventListener("click", () => window.print());
});
