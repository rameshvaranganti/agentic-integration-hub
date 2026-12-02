/* MCP authorization checker - Agentic Integration Hub
 * Runs entirely in the browser. Nothing is sent or stored.
 * Checks OAuth Protected Resource Metadata (RFC 9728), Authorization Server
 * Metadata (RFC 8414 / OIDC discovery) and client redirect URIs against the
 * MCP authorization profile and common OAuth mistakes.
 */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var prmEl = $("macPrm"), asEl = $("macAs"), redEl = $("macRedirects"), out = $("macOut");
  if (!prmEl || !asEl || !out) return;

  var EXAMPLES = {
    good: {
      prm: {
        resource: "https://mcp.example.com/hr",
        authorization_servers: ["https://login.example.com"],
        scopes_supported: ["leave.read", "employee.read"],
        bearer_methods_supported: ["header"]
      },
      as: {
        issuer: "https://login.example.com",
        authorization_endpoint: "https://login.example.com/oauth2/authorize",
        token_endpoint: "https://login.example.com/oauth2/token",
        revocation_endpoint: "https://login.example.com/oauth2/revoke",
        response_types_supported: ["code"],
        grant_types_supported: ["authorization_code", "refresh_token"],
        code_challenge_methods_supported: ["S256"],
        token_endpoint_auth_methods_supported: ["private_key_jwt", "none"],
        client_id_metadata_document_supported: true,
        authorization_response_iss_parameter_supported: true,
        dpop_signing_alg_values_supported: ["ES256"],
        scopes_supported: ["leave.read", "employee.read"]
      },
      redirects: "https://agent.example.com/oauth/callback\nhttp://127.0.0.1/callback"
    },
    bad: {
      prm: {
        resource: "http://mcp.example.com/",
        authorization_servers: [],
        scopes_supported: ["all"],
        bearer_methods_supported: ["header", "query"]
      },
      as: {
        issuer: "https://idp.example.net",
        authorization_endpoint: "https://idp.example.net/authorize",
        token_endpoint: "http://idp.example.net/token",
        registration_endpoint: "https://idp.example.net/register",
        response_types_supported: ["code", "token"],
        grant_types_supported: ["authorization_code", "implicit", "password"],
        code_challenge_methods_supported: ["plain"],
        scopes_supported: ["read", "write", "admin"]
      },
      redirects: "https://*.example.com/callback\nhttp://agent.example.com/cb\nhttps://agent.example.com/cb#done"
    }
  };

  function parse(el, label, findings, required) {
    var raw = (el.value || "").trim();
    if (!raw) {
      if (required) findings.push(f("error", label, "Nothing pasted", "Paste the JSON document to check it."));
      return null;
    }
    try {
      var obj = JSON.parse(raw);
      if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw new Error("not an object");
      return obj;
    } catch (e) {
      findings.push(f("error", label, "Not valid JSON", "The text could not be parsed as a JSON object. Paste the raw response body, not headers or HTML."));
      return null;
    }
  }

  function f(level, area, title, detail) { return { level: level, area: area, title: title, detail: detail }; }

  function isHttps(u) {
    try { return new URL(u).protocol === "https:"; } catch (e) { return false; }
  }
  function isUrl(u) { try { new URL(u); return true; } catch (e) { return false; } }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function has(list, v) { return arr(list).indexOf(v) !== -1; }
  var BROAD = ["*", "all", "admin", "full", "full_access", "write", "root", "superuser", "offline_access"];
  function broadScopes(list) {
    return arr(list).filter(function (s) {
      var x = String(s).toLowerCase();
      return BROAD.indexOf(x) !== -1 || /(^|[:._])(all|admin|\*)$/.test(x);
    });
  }
  function norm(u) { return String(u || "").replace(/\/+$/, ""); }

  function checkPrm(p, F) {
    var A = "Protected resource metadata";
    if (!p.resource) F.push(f("error", A, "Missing resource", "The resource field identifies the MCP server. Clients use it as the RFC 8707 resource indicator so tokens are issued for this server only."));
    else if (!isUrl(p.resource)) F.push(f("error", A, "resource is not a URL", "Use the absolute https URL of the MCP server."));
    else {
      if (!isHttps(p.resource)) F.push(f("error", A, "resource is not https", "MCP servers reached over the network must use https; tokens and data would otherwise travel in clear text."));
      if (String(p.resource).indexOf("#") !== -1) F.push(f("error", A, "resource contains a fragment", "Resource identifiers must not contain a fragment."));
      if (isHttps(p.resource) && String(p.resource).indexOf("#") === -1) F.push(f("ok", A, "resource is a valid https identifier", p.resource));
    }
    var as = arr(p.authorization_servers);
    if (!as.length) F.push(f("error", A, "No authorization_servers", "MCP clients discover where to get tokens from this list. Without it, discovery fails."));
    else {
      var bad = as.filter(function (u) { return !isHttps(u); });
      if (bad.length) F.push(f("error", A, "Non-https authorization server", bad.join(", ")));
      else F.push(f("ok", A, "Authorization server(s) declared over https", as.join(", ")));
      if (as.length > 1) F.push(f("info", A, "More than one authorization server", "Allowed, but every listed server must be one you trust to issue tokens for this resource. Remove test or legacy servers."));
    }
    var bm = arr(p.bearer_methods_supported);
    if (has(bm, "query")) F.push(f("error", A, "Tokens accepted in the URL query", "bearer_methods_supported includes query. Tokens in URLs end up in logs, proxies and browser history. Accept the Authorization header only."));
    else if (has(bm, "body")) F.push(f("warn", A, "Tokens accepted in the request body", "Prefer the Authorization header only."));
    else if (bm.length) F.push(f("ok", A, "Tokens accepted in the header only", ""));
    var sc = arr(p.scopes_supported);
    if (!sc.length) F.push(f("info", A, "No scopes_supported", "Optional, but publishing narrow, task-shaped scopes (for example leave.read) helps clients ask for least privilege."));
    else {
      var br = broadScopes(sc);
      if (br.length) F.push(f("warn", A, "Broad scopes advertised", br.join(", ") + ". Prefer narrow scopes per task, and read-only scopes separate from write scopes."));
      else F.push(f("ok", A, "Scopes look task-shaped", sc.join(", ")));
    }
    return as;
  }

  function checkAs(a, prmServers, F) {
    var A = "Authorization server metadata";
    if (!a.issuer) F.push(f("error", A, "Missing issuer", "Clients must validate the issuer to prevent mix-up attacks."));
    else {
      if (!isHttps(a.issuer)) F.push(f("error", A, "issuer is not https", a.issuer));
      if (prmServers && prmServers.length) {
        var match = prmServers.some(function (u) { return norm(u) === norm(a.issuer); });
        if (!match) F.push(f("warn", A, "issuer does not match the resource's authorization_servers", "issuer " + a.issuer + " is not listed by the MCP server (" + prmServers.join(", ") + "). Check you pasted the right document; a mismatch makes clients reject the server."));
        else F.push(f("ok", A, "issuer matches the MCP server's authorization server", a.issuer));
      }
    }
    ["authorization_endpoint", "token_endpoint"].forEach(function (k) {
      if (!a[k]) F.push(f("error", A, "Missing " + k, "Required for the authorization code flow."));
      else if (!isHttps(a[k])) F.push(f("error", A, k + " is not https", a[k]));
    });
    var pk = arr(a.code_challenge_methods_supported);
    if (!pk.length) F.push(f("error", A, "PKCE support not advertised", "code_challenge_methods_supported is missing. The MCP authorization profile requires PKCE, and MCP clients are expected to refuse servers that do not advertise it."));
    else if (!has(pk, "S256")) F.push(f("error", A, "PKCE S256 not supported", "Only " + pk.join(", ") + " advertised. S256 is required; plain offers no protection if the code is intercepted."));
    else {
      F.push(f("ok", A, "PKCE with S256 supported", ""));
      if (has(pk, "plain")) F.push(f("warn", A, "PKCE plain also allowed", "Disable plain so a client cannot be downgraded."));
    }
    var rt = arr(a.response_types_supported);
    if (rt.length && !has(rt, "code")) F.push(f("error", A, "Authorization code flow not offered", "response_types_supported should include code."));
    var implicitRt = rt.filter(function (r) { return /(^|\s)token(\s|$)/.test(r); });
    if (implicitRt.length) F.push(f("error", A, "Implicit flow enabled", "response_types_supported includes " + implicitRt.join(", ") + ". OAuth 2.1 removes the implicit flow; tokens returned in the redirect are easy to steal."));
    var gt = arr(a.grant_types_supported);
    if (has(gt, "implicit")) F.push(f("error", A, "Implicit grant enabled", "Remove the implicit grant; it is not part of OAuth 2.1."));
    if (has(gt, "password")) F.push(f("error", A, "Password grant enabled", "The resource owner password grant hands user passwords to clients and is removed in OAuth 2.1. Agents must never collect passwords."));
    if (gt.length && !has(gt, "implicit") && !has(gt, "password") && !implicitRt.length) F.push(f("ok", A, "No implicit or password grant", gt.join(", ")));

    if (a.registration_endpoint) F.push(f("warn", A, "Open client registration may be enabled", "registration_endpoint is advertised (Dynamic Client Registration). Open self-registration gives any app a client identity without trust, which was a root cause in the December 2026 OAuth findings. Require an initial access token or an allow-list, or switch to Client ID Metadata Documents for known clients."));
    if (a.client_id_metadata_document_supported === true) F.push(f("ok", A, "Client ID Metadata Documents supported", "Clients are identified by an https URL you can allow-list, which MCP prefers over Dynamic Client Registration."));
    else F.push(f("info", A, "Client ID Metadata Documents not advertised", "MCP prefers Client ID Metadata Documents (client_id_metadata_document_supported: true) so you can allow-list known agent clients instead of accepting self-registration."));
    if (!a.registration_endpoint && a.client_id_metadata_document_supported !== true) F.push(f("info", A, "No automatic registration", "Clients must be pre-registered. That is the safest option for a closed set of known agents."));

    if (a.authorization_response_iss_parameter_supported === true) F.push(f("ok", A, "iss returned in authorization responses", "RFC 9207 mix-up protection is available; clients should validate it."));
    else F.push(f("warn", A, "iss not returned in authorization responses", "Set authorization_response_iss_parameter_supported to true (RFC 9207) so clients can detect mix-up attacks when they talk to several authorization servers."));

    var auth = arr(a.token_endpoint_auth_methods_supported);
    if (has(auth, "client_secret_post") || has(auth, "client_secret_basic")) F.push(f("info", A, "Shared client secrets accepted", "Fine for server-side clients, but prefer private_key_jwt or mTLS for agents, and never put secrets in agent configuration files."));
    if (has(auth, "private_key_jwt") || has(auth, "tls_client_auth") || has(auth, "self_signed_tls_client_auth")) F.push(f("ok", A, "Key-based client authentication available", ""));
    if (arr(a.dpop_signing_alg_values_supported).length || a.tls_client_certificate_bound_access_tokens === true) F.push(f("ok", A, "Sender-constrained tokens available", "DPoP or mTLS-bound tokens make a stolen token much less useful."));
    else F.push(f("info", A, "No sender-constrained tokens advertised", "Consider DPoP or mTLS-bound tokens for agents that run unattended, so a leaked token cannot be replayed from elsewhere."));
    if (!a.revocation_endpoint) F.push(f("info", A, "No revocation endpoint", "A revocation endpoint (RFC 7009) lets you cut off an agent quickly during an incident."));
    var br = broadScopes(a.scopes_supported);
    if (br.length) F.push(f("warn", A, "Broad scopes available", br.join(", ") + ". Make sure agent clients cannot request them."));
  }

  function checkRedirects(text, F) {
    var A = "Redirect URIs";
    var lines = text.split(/[\n,]+/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (!lines.length) return;
    var okCount = 0;
    lines.forEach(function (u) {
      if (u.indexOf("*") !== -1) { F.push(f("error", A, "Wildcard redirect", u + ": wildcards let codes reach addresses you did not register. Register each redirect URI in full and match it exactly.")); return; }
      var url;
      try { url = new URL(u); } catch (e) { F.push(f("error", A, "Not a valid URI", u)); return; }
      if (u.indexOf("#") !== -1) { F.push(f("error", A, "Redirect contains a fragment", u + ": fragments are not allowed in redirect URIs.")); return; }
      var loop = url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]";
      if (url.protocol === "http:" && !loop) { F.push(f("error", A, "Plain http redirect", u + ": authorization codes would travel unencrypted. Use https, or a loopback address for local tools.")); return; }
      if (url.protocol === "http:" && url.hostname === "localhost") F.push(f("info", A, "localhost redirect", u + ": prefer 127.0.0.1 or [::1]; localhost can be resolved to another address."));
      if (url.protocol !== "http:" && url.protocol !== "https:") F.push(f("info", A, "Custom scheme redirect", u + ": acceptable for native apps, but another app can claim the same scheme. Rely on PKCE and prefer claimed https links where possible."));
      if (url.search) F.push(f("warn", A, "Redirect with query parameters", u + ": make sure the server matches the full string exactly, including the query, and does not accept extra parameters."));
      if (/\/(redirect|goto|next|return)\b/i.test(url.pathname) || /[?&](url|next|return|redirect)=/i.test(url.search)) F.push(f("warn", A, "Looks like an open redirector", u + ": a redirect URI that forwards elsewhere can leak codes. Point it at a page that only handles the callback."));
      okCount++;
    });
    if (okCount && okCount === lines.length) F.push(f("ok", A, "All redirect URIs are well-formed", okCount + " checked. The server must still compare them by exact string match."));
  }

  var ORDER = { error: 0, warn: 1, info: 2, ok: 3 };
  var LABEL = { error: "Fix", warn: "Review", info: "Note", ok: "Pass" };

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function run() {
    var F = [];
    var p = parse(prmEl, "Protected resource metadata", F, false);
    var a = parse(asEl, "Authorization server metadata", F, false);
    if (!p && !a && !(redEl.value || "").trim()) {
      out.innerHTML = '<p class="lint-warn"><b>Paste at least one document,</b> or load an example.</p>';
      return;
    }
    var servers = null;
    if (p) servers = checkPrm(p, F);
    if (a) checkAs(a, servers, F);
    if (redEl) checkRedirects(redEl.value || "", F);
    F.sort(function (x, y) { return ORDER[x.level] - ORDER[y.level]; });
    var counts = { error: 0, warn: 0, info: 0, ok: 0 };
    F.forEach(function (x) { counts[x.level]++; });
    var verdict = counts.error ? "Not ready: fix the items marked Fix before agents use this server." :
      counts.warn ? "Mostly sound: review the items marked Review." :
      "No problems found in the published metadata. Now confirm the server-side checks below.";
    var html = '<h4>' + esc(verdict) + '</h4><p class="small">' + counts.error + ' to fix · ' + counts.warn + ' to review · ' + counts.info + ' notes · ' + counts.ok + ' passed</p>';
    var groups = {};
    F.forEach(function (x) { (groups[x.area] = groups[x.area] || []).push(x); });
    Object.keys(groups).forEach(function (area) {
      html += "<h4>" + esc(area) + "</h4><ul>";
      groups[area].forEach(function (x) {
        html += '<li class="lint-' + x.level + '"><b>' + LABEL[x.level] + ':</b> ' + esc(x.title) + (x.detail ? ' <span class="small">' + esc(x.detail) + "</span>" : "") + "</li>";
      });
      html += "</ul>";
    });
    out.innerHTML = html;
    out.dataset.report = F.map(function (x) { return "[" + LABEL[x.level] + "] " + x.area + ": " + x.title + (x.detail ? " - " + x.detail : ""); }).join("\n");
  }

  function load(name) {
    var ex = EXAMPLES[name];
    prmEl.value = JSON.stringify(ex.prm, null, 2);
    asEl.value = JSON.stringify(ex.as, null, 2);
    if (redEl) redEl.value = ex.redirects;
    run();
  }

  $("macRun").addEventListener("click", run);
  $("macGood").addEventListener("click", function () { load("good"); });
  $("macBad").addEventListener("click", function () { load("bad"); });
  $("macClear").addEventListener("click", function () {
    prmEl.value = ""; asEl.value = ""; if (redEl) redEl.value = "";
    out.innerHTML = ""; delete out.dataset.report;
  });
  var copy = $("macCopy");
  if (copy) copy.addEventListener("click", function () {
    var t = out.dataset.report;
    if (!t) return;
    try {
      navigator.clipboard.writeText("MCP authorization check (agenticintegrationhub.com/mcp-auth-checker)\n" + t).then(function () {
        copy.textContent = "Copied"; setTimeout(function () { copy.textContent = "Copy report"; }, 1500);
      });
    } catch (e) { /* clipboard unavailable */ }
  });
})();
