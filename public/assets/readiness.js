(function () {
  var DIMS = [
    { id: 'usecase', name: 'Use case and ownership', link: ['/articles/what-is-agentic-integration#start', 'How to start: six steps'],
      q: ['We have a first agent use case with a named business owner.',
          'We know how we will measure success (a baseline such as handling time or error rate).',
          'The process owner has agreed what the agent may do alone and what needs approval.'],
      next: 'Pick one read-only use case (order status, invoice status, leave balance) with a named owner and a baseline metric before building anything.' },
    { id: 'apis', name: 'APIs and integration', link: ['/articles/api-centric-patterns', 'API-centric integration patterns'],
      q: ['Managed APIs or integration flows exist for the business objects the agent needs.',
          'Those APIs have clear schemas and business-level documentation.',
          'Write operations are idempotent or let callers check the status of a request.'],
      next: 'Reuse or build managed APIs per business object first; agents should call the same governed paths as your applications, never the database or a broad technical endpoint.' },
    { id: 'identity', name: 'Identity and access', link: ['/articles/agent-identity-authorization', 'Agent identity and authorization'],
      q: ['The end user’s identity can be carried through to backend calls (no shared technical user).',
          'Each agent is registered with its own identity and an accountable owner.',
          'Access is least-privilege per tool and reviewed regularly.'],
      next: 'Set up token exchange so every call carries user, agent and service identity, and register each agent with an owner. This is the foundation every other control depends on.' },
    { id: 'governance', name: 'Governance and policy', link: ['/articles/policy-governed-agents', 'Governance and security policies'],
      q: ['Rules for what agents may do are written down and enforced outside the agent.',
          'High-impact actions require human approval of the exact payload.',
          'There is an approved list of MCP servers, external agents and models.'],
      next: 'Write policies as code at a gateway (allow, deny, approval required), start with default-deny, and keep an approved registry of servers and agents.' },
    { id: 'security', name: 'Security', link: ['/articles/owasp-agentic-top-10-integration-controls', 'OWASP Agentic Top 10 controls'],
      q: ['Tool outputs and retrieved content are treated as untrusted data, not instructions.',
          'We have tested agents against prompt injection and the OWASP agentic risks.',
          'We can disable any agent or tool immediately (kill switch).'],
      next: 'Map your design to the OWASP Top 10 for Agentic Applications, add an injection test set to your release process, and build a per-agent and per-tool kill switch.' },
    { id: 'ops', name: 'Observability and operations', link: ['/articles/mcp-gateway-basics', 'MCP gateway architecture'],
      q: ['One correlation ID follows a request across agent, gateway and integration flows.',
          'Every tool call produces an audit record that we retain.',
          'We have cost and usage budgets with alerts per agent.'],
      next: 'Route calls through a gateway that writes an audit record per tool call with a correlation ID, and set token and call budgets with alerts before going live.' },
    { id: 'people', name: 'People and process', link: ['/patterns', 'Pattern library'],
      q: ['Users know how to review and challenge agent output.',
          'Our incident process covers agent behaviour, not only system outages.',
          'The integration team has hands-on skills with MCP and A2A.'],
      next: 'Train reviewers and approvers, add agent misbehaviour to incident runbooks, and give the integration team time to build one MCP tool and one A2A exchange end to end.' }
  ];
  var OPTS = [['No', 0], ['Partly', 1], ['Yes', 2]];
  var qBox = document.getElementById('raQs'), out = document.getElementById('raOut'), form = document.getElementById('raForm');
  var n = 0;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  qBox.innerHTML = DIMS.map(function (d, di) {
    return '<fieldset class="ra-dim"><legend>' + (di + 1) + '. ' + esc(d.name) + '</legend>' + d.q.map(function (q, qi) {
      var name = d.id + qi; n++;
      return '<div class="ra-q"><p>' + esc(q) + '</p><div class="ra-opts" role="radiogroup" aria-label="' + esc(q) + '">' +
        OPTS.map(function (o) { return '<label><input type="radio" name="' + name + '" value="' + o[1] + '"><span>' + o[0] + '</span></label>'; }).join('') +
        '</div></div>';
    }).join('') + '</fieldset>';
  }).join('');


  function download(name, text, type) {
    try {
      var blob = new Blob([text], { type: (type || 'text/markdown') + ';charset=utf-8' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      return true;
    } catch (e) { return false; }
  }
  function today() { return new Date().toISOString().slice(0, 10); }

  function level(p) {
    if (p < 35) return ['Exploring', 'Prototype in a sandbox with sample data while you fix the foundations below.'];
    if (p < 60) return ['Pilot-ready', 'Run one read-only use case in production with a named owner, a gateway and full tracing.'];
    if (p < 85) return ['Production-ready', 'Add writes with idempotency and approval gates, then extend to a second domain.'];
    return ['Ready to scale', 'Extend across domains and into multi-agent orchestration; see the pattern library.'];
  }

  function readHash() {
    var m = location.hash.match(/^#r=([0-2x]+)$/);
    if (!m) return false;
    var i = 0;
    DIMS.forEach(function (d) { d.q.forEach(function (_, qi) {
      var c = m[1][i++];
      if (c && c !== 'x') { var el = form.querySelector('input[name="' + d.id + qi + '"][value="' + c + '"]'); if (el) el.checked = true; }
    }); });
    return true;
  }

  function show(noScroll) {
    var answered = 0, code = '', total = 0;
    var res = DIMS.map(function (d) {
      var s = 0;
      d.q.forEach(function (_, qi) {
        var el = form.querySelector('input[name="' + d.id + qi + '"]:checked');
        if (el) { s += +el.value; answered++; code += el.value; } else code += 'x';
      });
      total += s;
      return { d: d, s: s, pct: Math.round(s / 6 * 100) };
    });
    if (answered < n) {
      out.innerHTML = '<div class="notice">' + (n - answered) + ' of ' + n + ' questions are unanswered. Unanswered questions count as “No”.</div>';
    } else out.innerHTML = '';
    var pct = Math.round(total / (n * 2) * 100), lv = level(pct);
    try { history.replaceState(null, '', '#r=' + code); } catch (e) {}
    var gaps = res.slice().sort(function (a, b) { return a.s - b.s; }).filter(function (r) { return r.s < 5; }).slice(0, 3);
    out.innerHTML += '<div class="toolbox ra-result"><div class="ra-score"><div class="ra-ring" style="--p:' + pct + '"><b>' + pct + '%</b></div><div><div class="meta">Overall readiness</div><h2 class="toolhead">' + lv[0] + '</h2><p>' + lv[1] + '</p></div></div>' +
      '<h3>By area</h3><ul class="pk-bars ra-bars">' + res.map(function (r) {
        return '<li><span>' + esc(r.d.name) + ' <em>' + r.s + '/6</em></span><span class="pk-bar ' + (r.s <= 2 ? 'low' : r.s <= 4 ? 'mid' : '') + '"><i style="width:' + r.pct + '%"></i></span></li>';
      }).join('') + '</ul>' +
      (gaps.length ? '<h3>Your next steps</h3><ol class="ra-next">' + gaps.map(function (g) {
        return '<li><strong>' + esc(g.d.name) + '.</strong> ' + esc(g.d.next) + ' <a class="link" href="' + g.d.link[0] + '">' + esc(g.d.link[1]) + ' →</a></li>';
      }).join('') + '</ol>' : '<p>No major gaps. Focus on scaling patterns and multi-agent governance.</p>') +
      '<div class="actions"><button type="button" class="btn" id="raMd">Download scorecard (Markdown)</button><button type="button" class="btn secondary" id="raCopy">Copy results</button><button type="button" class="btn secondary" id="raPrint">Print or save as PDF</button></div><p class="small" id="raMsg">Share link: this page’s address now holds your answers.</p></div>';
    var txt = 'Agentic integration readiness (agenticintegrationhub.com)\nOverall: ' + pct + '% – ' + lv[0] + '\n\n' +
      res.map(function (r) { return '- ' + r.d.name + ': ' + r.s + '/6'; }).join('\n') +
      (gaps.length ? '\n\nNext steps:\n' + gaps.map(function (g, i) { return (i + 1) + '. ' + g.d.name + ': ' + g.d.next; }).join('\n') : '') +
      '\n\nAnswers: ' + location.href;
    document.getElementById('raCopy').onclick = function () {
      var m = document.getElementById('raMsg');
      if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { m.textContent = 'Results copied.'; }, function () { m.textContent = 'Copy failed.'; });
    };
    var LBL = ['No', 'Partly', 'Yes'];
    var md = '# Agentic integration readiness scorecard\n\n' +
      '- **Date:** ' + today() + '\n- **Overall:** ' + pct + '% (' + lv[0] + ')\n- **What it means:** ' + lv[1] + '\n' +
      (answered < n ? '- **Note:** ' + (n - answered) + ' unanswered question(s) were counted as No.\n' : '') +
      '\n## Score by area\n\n| Area | Score | |\n|---|---|---|\n' +
      res.map(function (r) { return '| ' + r.d.name + ' | ' + r.s + '/6 | ' + (r.s <= 2 ? 'Gap' : r.s <= 4 ? 'Partial' : 'Strong') + ' |'; }).join('\n') +
      (gaps.length ? '\n\n## Next steps\n\n' + gaps.map(function (g, i) { return (i + 1) + '. **' + g.d.name + ':** ' + g.d.next + ' Guide: https://agenticintegrationhub.com' + g.d.link[0]; }).join('\n') : '\n\nNo major gaps. Focus on scaling patterns and multi-agent governance.') +
      '\n\n## Answers\n\n' + DIMS.map(function (d) {
        return '### ' + d.name + '\n\n' + d.q.map(function (q, qi) {
          var el = form.querySelector('input[name="' + d.id + qi + '"]:checked');
          return '- ' + (el ? LBL[+el.value] : 'Not answered') + ': ' + q;
        }).join('\n');
      }).join('\n\n') +
      '\n\nReopen these answers: ' + location.href +
      '\n\n---\n_Generated with the Agentic Integration Readiness Assessment at agenticintegrationhub.com. A self-assessment, not an audit._\n';
    document.getElementById('raMd').onclick = function () {
      document.getElementById('raMsg').textContent = download('agentic-readiness-scorecard.md', md) ? 'Scorecard downloaded.' : 'Download is not available in this browser.';
    };
    document.getElementById('raPrint').onclick = function () { window.print(); };
    if (!noScroll) out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  document.getElementById('raShow').addEventListener('click', function () { show(false); });
  document.getElementById('raReset').addEventListener('click', function () {
    form.reset(); out.innerHTML = ''; try { history.replaceState(null, '', location.pathname); } catch (e) {} window.scrollTo(0, 0);
  });
  if (readHash()) show(true);
})();
