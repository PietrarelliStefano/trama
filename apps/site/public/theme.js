/*
 * The site's theme (docs/BRAND.md §5, §13): graphite dark by default, paper light from the button, kept in this
 * browser. A classic script in the head, so the page never flashes the other theme.
 */
(function () {
  var KEY = "trama-site-theme";
  var root = document.documentElement;
  try {
    if (localStorage.getItem(KEY) === "light") root.dataset.theme = "light";
  } catch {
    /* storage blocked: stay dark */
  }
  document.addEventListener("click", function (event) {
    var button = event.target.closest && event.target.closest("[data-theme-toggle]");
    if (!button) return;
    var next = root.dataset.theme === "light" ? "dark" : "light";
    root.dataset.theme = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* not kept */
    }
  });
})();
