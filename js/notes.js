// Renders the maths on the notes and handbook pages.
// \M \L \T \I \K colour the base dimensions the same way the videos do (see css/notes.css).
const dim = (cls, sym) => `\\htmlClass{${cls}}{\\mathrm{${sym}}}`;

document.addEventListener("DOMContentLoaded", () => {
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
    const when = new Date(a.dataset.release).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
    const span = document.createElement("span");
    span.className = "muted";
    span.textContent = `${a.textContent} premieres ${when} IST`;
    a.replaceWith(span);
  });
  document.querySelector(".print-btn")?.addEventListener("click", () => window.print());
});
