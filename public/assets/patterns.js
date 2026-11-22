(function () {
  var cards = [].slice.call(document.querySelectorAll('.pcard'));
  var rows = [].slice.call(document.querySelectorAll('.pl-index tbody tr'));
  var chips = [].slice.call(document.querySelectorAll('[data-f]'));
  var search = document.getElementById('plSearch');
  var count = document.getElementById('plCount');
  var empty = document.getElementById('plEmpty');
  if (!cards.length) return;
  var group = 'all';

  function apply() {
    var q = (search.value || '').trim().toLowerCase();
    var terms = q ? q.split(/\s+/) : [];
    var shown = 0;
    cards.forEach(function (c, i) {
      var okG = group === 'all' || c.dataset.group === group;
      var hay = c.dataset.search;
      var okQ = terms.every(function (t) { return hay.indexOf(t) !== -1; });
      var show = okG && okQ;
      c.classList.toggle('hide', !show);
      if (rows[i]) rows[i].classList.toggle('hide', !show);
      if (show) shown++;
    });
    count.textContent = 'Showing ' + shown + ' of ' + cards.length + ' patterns';
    empty.classList.toggle('hide', shown !== 0);
  }

  chips.forEach(function (ch) {
    ch.addEventListener('click', function () {
      group = ch.dataset.f;
      chips.forEach(function (o) {
        var on = o === ch;
        o.classList.toggle('on', on);
        o.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      apply();
    });
  });
  search.addEventListener('input', apply);

  // A link to a hidden pattern resets the filters so the target is visible.
  window.addEventListener('hashchange', function () {
    var t = document.getElementById(location.hash.slice(1));
    if (t && t.classList.contains('hide')) {
      search.value = '';
      chips[0].click();
      t.scrollIntoView();
    }
  });
  apply();
})();
