// Demo page helpers (kept out of the HTML so the page works under a strict CSP).
document.addEventListener('click', function (e) {
  var btn = e.target.closest('[data-ask]');
  if (btn && window.SiteSage) window.SiteSage.ask(btn.getAttribute('data-ask'));
});
