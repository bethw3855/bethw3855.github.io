/* лоадер: держит пиксельного бота на экране, потом отдаёт старт приложению */
(function () {
  var box = document.getElementById('loader');
  if (!box) {
    document.dispatchEvent(new CustomEvent('qhaton:ready'));
    return;
  }
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var min = reduce ? 800 : 2600; // минимум на экране
  var start = Date.now();
  var pageReady = document.readyState === 'complete';

  window.addEventListener('load', function () {
    pageReady = true;
  });

  function hide() {
    var wait = Math.max(0, min - (Date.now() - start));
    setTimeout(function () {
      box.classList.add('done');
      document.dispatchEvent(new CustomEvent('qhaton:ready'));
      setTimeout(function () {
        if (box.parentNode) box.parentNode.removeChild(box);
      }, 600);
    }, wait);
  }

  // страница загрузилась — уходим; иначе не позже 4.5 c
  var guard = setTimeout(hide, 4500);
  (function poll() {
    if (pageReady) {
      clearTimeout(guard);
      hide();
    } else {
      setTimeout(poll, 80);
    }
  })();
})();
