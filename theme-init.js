(function () {
  var theme = "light";
  try {
    var consent = null;
    var rawConsent = localStorage.getItem("skool-consent");
    if (rawConsent === "accepted" || rawConsent === "refused") {
      consent = rawConsent;
    } else if (rawConsent) {
      var parsed = JSON.parse(rawConsent);
      if (parsed && (parsed.choice === "accepted" || parsed.choice === "refused")) {
        consent = parsed.choice;
      }
    }
    var stored = consent === "accepted" ? localStorage.getItem("skool-theme") : null;
    if (stored === "dark" || stored === "light") {
      theme = stored;
    } else if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
      theme = "dark";
    }
  } catch (error) {
    theme = "light";
  }
  document.documentElement.setAttribute("data-theme", theme);
  document.documentElement.classList.add("m-enter");
})();
