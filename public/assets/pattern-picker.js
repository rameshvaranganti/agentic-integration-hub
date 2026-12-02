(function () {
  var META = window.AIH_PATTERNS || { names: {}, summary: {}, controls: {} };
  var ORCH = ['workflow-led', 'supervisor', 'sequential-handoff', 'fan-out', 'choreography', 'maker-checker'];

  // s: score changes; add: integration patterns to add; why: reason shown in the result
  var QS = [
    { id: 'order', q: 'How fixed is the order of steps?', o: [
      { t: 'Always the same, and it must be', s: { 'workflow-led': 3, 'sequential-handoff': 2 }, why: 'A mandated sequence is best owned by a deterministic workflow.' },
      { t: 'Mostly the same, with exceptions', s: { 'workflow-led': 2, 'supervisor': 1, 'sequential-handoff': 1 }, why: 'A stable main path with exceptions suits a workflow backbone that calls an agent for the exceptions.' },
      { t: 'It depends on what we find', s: { 'supervisor': 3, 'workflow-led': -1 }, why: 'Findings-driven work needs an agent that can plan the next step.' } ] },
    { id: 'parallel', q: 'Can sub-tasks run independently at the same time?', o: [
      { t: 'Yes, several independent checks', s: { 'fan-out': 3 }, why: 'Independent checks can run in parallel and be aggregated.' },
      { t: 'Some of them', s: { 'fan-out': 1, 'supervisor': 1 } },
      { t: 'No, each step needs the previous one', s: { 'sequential-handoff': 1, 'workflow-led': 1, 'fan-out': -2 } } ] },
    { id: 'trigger', q: 'What starts the work?', o: [
      { t: 'A person asks (chat, request)', s: { 'supervisor': 1 } },
      { t: 'A business event in a system', s: { 'choreography': 1, 'workflow-led': 1 }, add: ['event-triggered-agent'], why: 'Event-started work should wake a scoped agent rather than have it poll.' },
      { t: 'A schedule or batch', s: { 'workflow-led': 2 } } ] },
    { id: 'owners', q: 'Who owns the domains involved?', o: [
      { t: 'One team', s: { 'workflow-led': 1, 'supervisor': 1 } },
      { t: 'Several teams, central coordination is fine', s: { 'supervisor': 1, 'sequential-handoff': 1 } },
      { t: 'Independent teams already on an event broker', s: { 'choreography': 3 }, why: 'Independent teams on an event broker can react to events without a central coordinator.' } ] },
    { id: 'external', q: 'Does the work involve another company or platform?', o: [
      { t: 'No, all internal', s: {} },
      { t: 'Yes, partners or other platforms', s: { 'supervisor': 1 }, add: ['a2a-delegation'], why: 'Cross-company steps should be delegated over A2A, not by sharing tools or credentials.' } ] },
    { id: 'volume', q: 'How many cases per day?', o: [
      { t: 'Low (under 100)', s: { 'supervisor': 1 } },
      { t: 'Medium (100 to 10,000)', s: {} },
      { t: 'High (over 10,000)', s: { 'workflow-led': 2, 'supervisor': -2, 'choreography': 1 }, why: 'At high volume, cost and predictability favour calling agents only for judgement steps.' } ] },
    { id: 'impact', q: 'What is the most impactful action at the end?', o: [
      { t: 'Read-only: answers or recommendations', s: {} },
      { t: 'Reversible writes (tickets, drafts, notes)', s: {}, add: ['safe-write'] },
      { t: 'Money, master data or anything irreversible', s: { 'workflow-led': 1 }, add: ['human-approval', 'safe-write'], why: 'Irreversible actions need an approval gate on the exact payload and idempotent writes.' } ] },
    { id: 'quality', q: 'Does the output need quality review before use?', o: [
      { t: 'Yes: code, mappings, letters, designs', s: { 'maker-checker': 3 }, why: 'Generated artefacts should pass objective checks and a reviewer before anyone uses them.' },
      { t: 'No, it is data or a decision input', s: {} } ] },
    { id: 'audit', q: 'How strict are audit and regulatory requirements?', o: [
      { t: 'Strict (finance, HR, pharma, public sector)', s: { 'workflow-led': 2, 'choreography': -2 }, why: 'Strict audit needs a clear end-to-end owner and state per case.' },
      { t: 'Normal', s: {} } ] }
  ];

  var qBox = document.getElementById('pkQs');
  var out = document.getElementById('pkOut');
  var form = document.getElementById('pkForm');
  var ans = {};

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  qBox.innerHTML = QS.map(function (q, i) {
    return '<fieldset class="pk-q"><legend><span class="pk-n">' + (i + 1) + '</span>' + esc(q.q) + '</legend>' +
      q.o.map(function (o, j) {
        return '<label class="pk-opt"><input type="radio" name="' + q.id + '" value="' + j + '"><span>' + esc(o.t) + '</span></label>';
      }).join('') + '</fieldset>';
  }).join('');

  function readHash() {
    var m = location.hash.match(/^#a=([0-9x]+)$/);
    if (!m) return;
    m[1].split('').forEach(function (c, i) {
      if (c === 'x' || !QS[i]) return;
      var el = form.querySelector('input[name="' + QS[i].id + '"][value="' + c + '"]');
      if (el) el.checked = true;
    });
  }

  function collect() {
    ans = {};
    QS.forEach(function (q) {
      var el = form.querySelector('input[name="' + q.id + '"]:checked');
      if (el) ans[q.id] = +el.value;
    });
  }

  function render() {
    collect();
    var n = Object.keys(ans).length;
    var code = QS.map(function (q) { return q.id in ans ? ans[q.id] : 'x'; }).join('');
    try { history.replaceState(null, '', n ? '#a=' + code : location.pathname); } catch (e) {}
    if (n < 3) {
      out.innerHTML = '<p class="small">Answer at least three questions to see a recommendation (' + n + ' of ' + QS.length + ' so far).</p>';
      return;
    }
    var score = {}, add = ['mcp-gateway', 'governed-tool-facade'], why = [];
    ORCH.forEach(function (p) { score[p] = 0; });
    QS.forEach(function (q) {
      if (!(q.id in ans)) return;
      var o = q.o[ans[q.id]];
      Object.keys(o.s).forEach(function (k) { score[k] += o.s[k]; });
      (o.add || []).forEach(function (a) { if (add.indexOf(a) < 0) add.push(a); });
      if (o.why) why.push(o.why);
    });
    var ranked = ORCH.slice().sort(function (a, b) { return score[b] - score[a]; });
    var top = ranked[0], second = ranked[1];
    if (score[top] <= 0) top = 'workflow-led';
    var max = Math.max(1, score[ranked[0]]);
    var bars = ranked.map(function (p) {
      var w = Math.max(0, Math.round(score[p] / max * 100));
      return '<li><a class="link" href="/patterns#' + p + '">' + esc(META.names[p] || p) + '</a><span class="pk-bar"><i style="width:' + w + '%"></i></span></li>';
    }).join('');
    var controls = [];
    [top].concat(add).forEach(function (p) { (META.controls[p] || []).forEach(function (c) { if (controls.indexOf(c) < 0) controls.push(c); }); });
    var combo = score[second] > 0 && score[second] >= score[ranked[0]] - 1 && second !== top;

    var html = '<div class="meta">Recommended orchestration</div><h2 class="toolhead">' + esc(META.names[top]) + '</h2>' +
      '<p>' + esc(META.summary[top] || '') + '</p>' +
      (combo ? '<p class="small"><strong>Close second:</strong> <a class="link" href="/patterns#' + second + '">' + esc(META.names[second]) + '</a>. Many teams combine the two, for example a workflow backbone with a supervisor agent for exceptions.</p>' : '') +
      '<h3>Fit across orchestration patterns</h3><ul class="pk-bars">' + bars + '</ul>' +
      '<h3>Combine with these integration patterns</h3><ul class="checklist">' +
      add.map(function (p) { return '<li><a class="link" href="/patterns#' + p + '">' + esc(META.names[p]) + '</a></li>'; }).join('') + '</ul>' +
      (why.length ? '<h3>Why</h3><ul>' + why.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>' : '') +
      '<h3>Controls to start with</h3><ul>' + controls.slice(0, 8).map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>' +
      '<div class="actions"><button type="button" class="btn" id="pkAdr">Download decision record (Markdown)</button><button type="button" class="btn secondary" id="pkCopy">Copy summary</button><button type="button" class="btn secondary" id="pkLink">Copy share link</button></div>' +
      '<p class="small" id="pkMsg"></p>' +
      (n < QS.length ? '<p class="small">' + (QS.length - n) + ' question(s) unanswered; the result may change.</p>' : '');
    out.innerHTML = html;

    var summary = 'Orchestration pattern picker (agenticintegrationhub.com)\n\nRecommended: ' + META.names[top] +
      (combo ? '\nClose second: ' + META.names[second] : '') +
      '\n\nCombine with:\n' + add.map(function (p) { return '- ' + META.names[p]; }).join('\n') +
      (why.length ? '\n\nWhy:\n' + why.map(function (w) { return '- ' + w; }).join('\n') : '') +
      '\n\nControls to start with:\n' + controls.slice(0, 8).map(function (c) { return '- ' + c; }).join('\n') +
      '\n\nDetails: https://agenticintegrationhub.com/patterns\nMy answers: ' + location.href;
    document.getElementById('pkCopy').onclick = function () { copy(summary, 'Summary copied.'); };
    var others = ranked.filter(function (p) { return p !== top; }).map(function (p) { return '- ' + META.names[p] + ' (fit score ' + score[p] + ')'; });
    var adr = '# ADR: Orchestration pattern for [process name]\n\n' +
      '- **Status:** Proposed\n- **Date:** ' + today() + '\n- **Deciders:** [names]\n\n' +
      '## Context\n\nAnswers that describe the process:\n\n' +
      QS.filter(function (q) { return q.id in ans; }).map(function (q) { return '- ' + q.q + ' **' + q.o[ans[q.id]].t + '**'; }).join('\n') +
      (n < QS.length ? '\n- ' + (QS.length - n) + ' question(s) not answered.' : '') +
      '\n\n## Decision\n\nUse **' + META.names[top] + '** as the orchestration pattern.' + (META.summary[top] ? ' ' + META.summary[top] : '') +
      (combo ? '\n\nConsider combining it with **' + META.names[second] + '**, which scored almost as high.' : '') +
      '\n\nCombine it with these integration patterns:\n\n' + add.map(function (p) { return '- ' + META.names[p] + ': https://agenticintegrationhub.com/patterns#' + p; }).join('\n') +
      (why.length ? '\n\n## Rationale\n\n' + why.map(function (w) { return '- ' + w; }).join('\n') : '') +
      '\n\n## Alternatives considered\n\n' + others.join('\n') +
      '\n\n## Consequences and required controls\n\n' + controls.slice(0, 8).map(function (c) { return '- [ ] ' + c; }).join('\n') +
      '\n\n## References\n\n- Pattern library: https://agenticintegrationhub.com/patterns\n- Reopen these answers: ' + location.href +
      '\n\n---\n_Generated with the Orchestration Pattern Picker at agenticintegrationhub.com. Review and adapt before approval._\n';
    document.getElementById('pkAdr').onclick = function () {
      document.getElementById('pkMsg').textContent = download('adr-orchestration-pattern.md', adr) ? 'Decision record downloaded. Fill in the process name and deciders.' : 'Download is not available in this browser.';
    };
    document.getElementById('pkLink').onclick = function () { copy(location.href, 'Link copied. It reopens the picker with your answers.'); };
  }


  function download(name, text, type) {
    try {
      var blob = new Blob([text], { type: (type || 'text/markdown') + ';charset=utf-8' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      return true;
    } catch (e) { return false; }
  }
  function today() { return new Date().toISOString().slice(0, 10); }

  function copy(text, msg) {
    var m = document.getElementById('pkMsg');
    function done() { m.textContent = msg; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { m.textContent = 'Copy failed; select and copy the text manually.'; });
    } else { m.textContent = 'Copy is not available in this browser.'; }
  }

  form.addEventListener('change', render);
  document.getElementById('pkReset').addEventListener('click', function () { form.reset(); render(); window.scrollTo(0, 0); });
  readHash();
  render();
})();
