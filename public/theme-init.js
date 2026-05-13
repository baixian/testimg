(function () {
  try {
    var KEY = "ai-image-theme";
    var LEGACY_KEY = "tutujin-theme";
    var stored = null;
    try {
      stored = window.localStorage.getItem(KEY);
      if (stored === null) {
        var legacyStored = window.localStorage.getItem(LEGACY_KEY);
        if (legacyStored !== null) {
          window.localStorage.setItem(KEY, legacyStored);
          stored = legacyStored;
        }
      }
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
