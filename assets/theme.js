// Spúšťa sa v <head> pred vykreslením, aby stránka nebliklá. Tmavý režim je predvolený.
(function () {
  var root = document.documentElement;
  var t = 'dark';
  try { t = localStorage.getItem('skola.theme') || 'dark'; } catch (e) {}
  function apply(v) {
    root.setAttribute('data-theme', v);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', v === 'light' ? '#f6f4ef' : '#0b0b0d');
    var b = document.getElementById('themeBtn');
    if (b) b.setAttribute('aria-label', v === 'light' ? 'Prepnúť na tmavý režim' : 'Prepnúť na svetlý režim');
  }
  apply(t);
  document.addEventListener('DOMContentLoaded', function () {
    apply(root.getAttribute('data-theme'));
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('#themeBtn');
      if (!b) return;
      var n = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      try { localStorage.setItem('skola.theme', n); } catch (x) {}
      apply(n);
    });
  });
})();
