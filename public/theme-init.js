(function () {
  try {
    var KEY = "tutujin-theme";
    var stored = null;
    try {
      stored = window.localStorage.getItem(KEY);
    } catch (error) {
      stored = null;
    }

    var mode =
      stored === "light" || stored === "dark" || stored === "system"
        ? stored
        : "dark";

    var isLight =
      mode === "light" ||
      (mode === "system" &&
        window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: light)").matches);

    var root = document.documentElement;
    root.classList.toggle("light", isLight);
    root.style.colorScheme = isLight ? "light" : "dark";
  } catch (error) {
    document.documentElement.style.colorScheme = "dark";
  }
})();
