// Loads the real widget with the options from the address, for the Setup page.
(function () {
  var script = document.createElement('script');
  new URLSearchParams(location.search).forEach(function (value, key) {
    if (/^[a-z]+$/i.test(key)) script.dataset[key] = value;
  });
  script.dataset.open = 'true';
  script.src = '/widget.js';
  document.body.appendChild(script);
})();
