/* Homepage "Live agent flow": animates each trace step along the matching path,
 * so the diagram and the trace tell the same story. Runs only on the homepage. */
(function () {
  "use strict";
  var svg = document.querySelector(".agentnet2");
  var tr = document.getElementById("agentFlowTrace");
  if (!svg || !tr) return;
  var NS = "http://www.w3.org/2000/svg";
  var lines = [].slice.call(tr.querySelectorAll(".trace-lines li"));
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) { lines.forEach(function (l) { l.classList.add("on"); }); return; }

  var C = { req: "#53e0b6", res: "#69a9ff", ext: "#b4a8ff", deny: "#ff7d6b", appr: "#ffd27a" };
  // Each step: trace line index, node to highlight, and legs of travel [pathId, reverse, colour]
  var STEPS = [
    { node: "nOrch", legs: [] },
    { node: "nProc", legs: [["pA", 0, C.req], ["pB", 0, C.req]] },
    { node: "nERP", legs: [["pE", 0, C.req], ["pG", 0, C.req], ["pG", 1, C.res], ["pE", 1, C.res], ["pB", 1, C.res], ["pA", 1, C.res]] },
    { node: "nPart", legs: [["pA", 0, C.ext], ["pD", 0, C.ext], ["pD", 1, C.ext], ["pA", 1, C.ext]] },
    { node: "nFin", legs: [["pA", 0, C.req], ["pC", 0, C.req]] },
    { node: "nMcp", legs: [["pF", 0, C.deny]], flash: "deny" },
    { node: "nAppr", legs: [["pF", 0, C.appr], ["pK", 0, C.appr]] },
    { node: "nFinSys", legs: [["pK", 1, C.appr], ["pJ", 0, C.req], ["pJ", 1, C.res], ["pF", 1, C.res], ["pC", 1, C.res], ["pA", 1, C.res]] },
    { node: "nMcp", legs: [], flash: "audit" }
  ];
  var LEG_MS = 420, GAP_MS = 380, END_MS = 3000;

  var dot = document.createElementNS(NS, "circle");
  dot.setAttribute("r", "5");
  dot.setAttribute("class", "fdot");
  dot.style.opacity = "0";
  svg.appendChild(dot);

  var paused = false, timers = [], raf = null, idx = 0;
  function later(fn, ms) { var t = setTimeout(fn, ms); timers.push(t); }
  function clearAll() { timers.forEach(clearTimeout); timers = []; if (raf) cancelAnimationFrame(raf); raf = null; }
  function hot(id, on, cls) { var el = document.getElementById(id); if (el) el.classList.toggle(cls || "hot", on); }

  function runLegs(legs, done) {
    if (!legs.length) { dot.style.opacity = "0"; done(); return; }
    var leg = legs[0], p = document.getElementById(leg[0]);
    if (!p) { runLegs(legs.slice(1), done); return; }
    var len = p.getTotalLength(), t0 = null;
    dot.setAttribute("fill", leg[2]);
    dot.style.filter = "drop-shadow(0 0 5px " + leg[2] + ")";
    dot.style.opacity = "1";
    p.classList.add("live");
    function frame(ts) {
      if (paused) { raf = requestAnimationFrame(frame); t0 = null; return; }
      if (t0 === null) t0 = ts;
      var k = Math.min((ts - t0) / LEG_MS, 1), d = leg[1] ? len * (1 - k) : len * k;
      var pt = p.getPointAtLength(d);
      dot.setAttribute("cx", pt.x); dot.setAttribute("cy", pt.y);
      if (k < 1) raf = requestAnimationFrame(frame);
      else { p.classList.remove("live"); runLegs(legs.slice(1), done); }
    }
    raf = requestAnimationFrame(frame);
  }

  function step() {
    if (paused) return;
    if (idx >= STEPS.length) {
      later(function () {
        lines.forEach(function (l) { l.classList.remove("on"); });
        idx = 0; step();
      }, END_MS);
      return;
    }
    var s = STEPS[idx];
    if (lines[idx]) lines[idx].classList.add("on");
    hot(s.node, true);
    runLegs(s.legs, function () {
      if (s.flash) { hot(s.node, true, s.flash); later(function () { hot(s.node, false, s.flash); }, 1100); }
      later(function () { hot(s.node, false); idx++; step(); }, s.flash ? 900 : GAP_MS);
    });
  }

  tr.classList.add("anim");
  later(step, 500);

  var top = document.querySelector(".aiviz-top");
  if (top) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "flowtoggle"; b.setAttribute("aria-pressed", "false"); b.textContent = "❚❚ Pause";
    b.addEventListener("click", function () {
      paused = !paused;
      b.setAttribute("aria-pressed", String(paused));
      b.textContent = paused ? "▶ Play" : "❚❚ Pause";
      if (paused) { lines.forEach(function (l) { l.classList.add("on"); }); }
      else {
        clearAll(); dot.style.opacity = "0";
        [].slice.call(svg.querySelectorAll(".hot,.deny,.audit")).forEach(function (n) { n.classList.remove("hot", "deny", "audit"); });
        [].slice.call(svg.querySelectorAll(".live")).forEach(function (n) { n.classList.remove("live"); });
        lines.forEach(function (l) { l.classList.remove("on"); });
        idx = 0; later(step, 300);
      }
    });
    var ml = top.querySelector(".mini-label");
    if (ml) ml.replaceWith(b); else top.appendChild(b);
  }
})();
