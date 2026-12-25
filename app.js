/* SKOOL SUITE — comportements de la page (module unique, sans dépendance) */
(function () {
  "use strict";

  var root = document.documentElement;
  var API_BASE = document.documentElement.dataset.api || "";
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  var desktop = window.matchMedia("(min-width: 960px)");
  var systemDark = window.matchMedia("(prefers-color-scheme: dark)");
  var THEME_KEY = "skool-theme";
  var CONSENT_KEY = "skool-consent";

  function $(selector, scope) {
    return (scope || document).querySelector(selector);
  }

  function $$(selector, scope) {
    return Array.prototype.slice.call((scope || document).querySelectorAll(selector));
  }

  function apiUrl(path) {
    return API_BASE + path;
  }

  function apiOptions(options) {
    if (API_BASE) options.credentials = "omit";
    return options;
  }

  function postMetric(payload) {
    if (!window.fetch) return;
    fetch(apiUrl("/api/metric"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      credentials: "omit",
      keepalive: true
    }).catch(function () {});
  }

  function onMediaChange(media, handler) {
    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", handler);
    } else if (typeof media.addListener === "function") {
      media.addListener(handler);
    }
  }

  function readConsent() {
    try {
      var raw = window.localStorage.getItem(CONSENT_KEY);
      if (raw === "accepted" || raw === "refused") return raw;
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      var choice = parsed && parsed.choice;
      return choice === "accepted" || choice === "refused" ? choice : null;
    } catch (error) {
      return null;
    }
  }

  function storeConsent(choice) {
    try {
      window.localStorage.setItem(
        CONSENT_KEY,
        JSON.stringify({
          choice: choice,
          date: new Date().toISOString(),
          measure: choice === "accepted"
        })
      );
    } catch (error) {
      /* stockage indisponible : le choix vaut pour cette visite */
    }
  }

  /* L'accord donné avec l'ancien bandeau ne parlait pas de comptage :
     sans « measure », il ne vaut que pour le thème. */
  function readMeasureConsent() {
    try {
      var parsed = JSON.parse(window.localStorage.getItem(CONSENT_KEY));
      return Boolean(parsed) && parsed.choice === "accepted" && parsed.measure === true;
    } catch (error) {
      return false;
    }
  }

  function readStoredTheme() {
    try {
      return window.localStorage.getItem(THEME_KEY);
    } catch (error) {
      return null;
    }
  }

  function removeStoredTheme() {
    try {
      window.localStorage.removeItem(THEME_KEY);
    } catch (error) {
      /* stockage indisponible : rien à supprimer */
    }
  }

  function storeTheme(theme) {
    if (consent !== "accepted") return;
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch (error) {
      /* stockage indisponible : le thème reste appliqué pour la session */
    }
  }

  /* 1. Thème --------------------------------------------------------------- */
  var consent = readConsent();
  var measureAllowed = readMeasureConsent();
  var themeToggle = $("[data-theme-toggle]");
  var storedTheme = consent === "accepted" ? readStoredTheme() : null;
  if (consent !== "accepted") removeStoredTheme();
  var userChosen = consent === "accepted" && (storedTheme === "dark" || storedTheme === "light");
  var switchingTimer = 0;

  function currentTheme() {
    return root.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }

  function syncSpotlight() {
    root.classList.toggle(
      "spotlight-on",
      root.getAttribute("data-theme") === "dark" && finePointer.matches && !reduceMotion.matches
    );
  }

  function applyTheme(theme, animate) {
    if (animate) {
      root.classList.add("theme-switching");
      window.clearTimeout(switchingTimer);
      switchingTimer = window.setTimeout(function () {
        root.classList.remove("theme-switching");
      }, 260);
    }
    root.setAttribute("data-theme", theme);

    if (themeToggle) {
      var dark = theme === "dark";
      themeToggle.setAttribute("aria-pressed", dark ? "true" : "false");
      themeToggle.setAttribute("aria-label", dark ? "Activer le mode clair" : "Activer le mode sombre");
    }
    syncSpotlight();
  }

  if (themeToggle) {
    applyTheme(root.getAttribute("data-theme") === "dark" ? "dark" : "light", false);

    themeToggle.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      userChosen = true;
      storeTheme(next);
      applyTheme(next, true);
    });
  }

  onMediaChange(systemDark, function (event) {
    if (userChosen) return;
    applyTheme(event.matches ? "dark" : "light", true);
  });

  /* 1b. Consentement ------------------------------------------------------- */
  var consentBanner = $("#cookie-banner");
  var consentSource = null;

  function syncBannerSpace() {
    if (!consentBanner || consentBanner.hidden) {
      root.style.removeProperty("--cookie-banner-space");
      return;
    }
    root.style.setProperty(
      "--cookie-banner-space",
      Math.ceil(consentBanner.getBoundingClientRect().height + 24) + "px"
    );
  }

  function setConsentBanner(visible) {
    if (!consentBanner) return;
    consentBanner.hidden = !visible;
    syncBannerSpace();
  }

  if (consentBanner && !consent) setConsentBanner(true);

  if (consentBanner && "ResizeObserver" in window) {
    new ResizeObserver(syncBannerSpace).observe(consentBanner);
  } else {
    window.addEventListener("resize", syncBannerSpace);
  }

  function showConsentBanner(trigger) {
    if (!consentBanner) return;
    consentSource = trigger || null;
    setConsentBanner(true);
    var accept = $("[data-consent='accepted']", consentBanner);
    if (accept) accept.focus({ preventScroll: true });
  }

  $$("[data-consent]").forEach(function (button) {
    button.addEventListener("click", function () {
      var choice = button.getAttribute("data-consent");
      if (choice !== "accepted" && choice !== "refused") return;
      storeConsent(choice);
      consent = choice;
      measureAllowed = choice === "accepted";
      if (choice === "accepted") {
        if (userChosen) storeTheme(currentTheme());
      } else {
        removeStoredTheme();
      }
      setConsentBanner(false);
      if (consentSource && document.contains(consentSource)) {
        consentSource.focus({ preventScroll: true });
      } else {
        var main = $("#contenu");
        if (main) {
          if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
          main.focus({ preventScroll: true });
        }
      }
      consentSource = null;
    });
  });

  $$("[data-consent-manage]").forEach(function (link) {
    link.addEventListener("click", function (event) {
      if (!consentBanner) return;
      event.preventDefault();
      showConsentBanner(link);
    });
  });

  /* 2. En-tête au défilement ---------------------------------------------- */
  var header = $("[data-header]");
  var scrollQueued = false;

  function updateHeader() {
    if (header) header.classList.toggle("is-scrolled", window.scrollY > 8);
    scrollQueued = false;
  }

  if (header) {
    window.addEventListener(
      "scroll",
      function () {
        if (scrollQueued) return;
        scrollQueued = true;
        window.requestAnimationFrame(updateHeader);
      },
      { passive: true }
    );
    updateHeader();
  }

  /* 3. Scrollspy ----------------------------------------------------------- */
  var navLinks = $$(".nav-list > li > a[href^='#']");
  var spySections = navLinks
    .map(function (link) {
      var id = link.getAttribute("href").slice(1);
      return { link: link, section: id ? document.getElementById(id) : null };
    })
    .filter(function (entry) {
      return entry.section;
    });

  function markCurrent(id) {
    spySections.forEach(function (entry) {
      if (entry.section.id === id) {
        entry.link.setAttribute("aria-current", "true");
      } else {
        entry.link.removeAttribute("aria-current");
      }
    });
  }

  function updateSpy() {
    if (!spySections.length) return;
    var probe = window.innerHeight * 0.35;
    var current = null;
    spySections.forEach(function (entry) {
      if (entry.section.getBoundingClientRect().top <= probe) current = entry.section.id;
    });
    markCurrent(current);
  }

  if (spySections.length && "IntersectionObserver" in window) {
    var spyObserver = new IntersectionObserver(updateSpy, {
      rootMargin: "-35% 0px -60% 0px",
      threshold: 0
    });
    spySections.forEach(function (entry) {
      spyObserver.observe(entry.section);
    });
    updateSpy();
  }

  /* 4. Menu Solutions + panneau mobile ------------------------------------ */
  var navPanel = $("#nav-panel");
  var navSolutions = $(".nav-solutions");
  var solutionsBtn = $(".nav-solutions-btn");
  var solutionsMenu = $("#solutions-menu");
  var solutionsItems = solutionsMenu ? $$("a[href]", solutionsMenu) : [];
  var burger = $(".nav-burger");
  var menuOpen = false;
  var openTimer = 0;
  var closeTimer = 0;
  var navOpen = false;

  function openMenu() {
    if (!solutionsMenu || !solutionsBtn || menuOpen) return;
    window.clearTimeout(closeTimer);
    solutionsMenu.hidden = false;
    solutionsBtn.setAttribute("aria-expanded", "true");
    menuOpen = true;
  }

  function closeMenu(restoreFocus) {
    window.clearTimeout(openTimer);
    window.clearTimeout(closeTimer);
    if (!solutionsMenu || !solutionsBtn || !menuOpen) {
      if (restoreFocus && solutionsBtn) solutionsBtn.focus();
      return;
    }
    menuOpen = false;
    solutionsMenu.hidden = true;
    solutionsBtn.setAttribute("aria-expanded", "false");
    if (restoreFocus) solutionsBtn.focus();
  }

  function closeNav(restoreFocus) {
    if (!navOpen) return;
    navOpen = false;
    root.classList.remove("nav-open");
    if (burger) {
      burger.setAttribute("aria-expanded", "false");
      burger.setAttribute("aria-label", "Ouvrir le menu");
    }
    if (solutionsMenu && solutionsBtn) {
      solutionsMenu.hidden = true;
      solutionsBtn.setAttribute("aria-expanded", "false");
    }
    if (restoreFocus && burger) burger.focus();
  }

  function openNav() {
    if (!navPanel || !burger || navOpen) return;
    navOpen = true;
    root.classList.add("nav-open");
    burger.setAttribute("aria-expanded", "true");
    burger.setAttribute("aria-label", "Fermer le menu");
    solutionsMenu.hidden = true;
    solutionsBtn.setAttribute("aria-expanded", "false");
    var first = navPanel.querySelector("a[href], button:not([disabled])");
    if (first) window.setTimeout(function () { first.focus(); }, 0);
  }

  if (solutionsBtn && solutionsMenu && navSolutions) {
    solutionsBtn.addEventListener("click", function () {
      if (desktop.matches) {
        if (menuOpen) closeMenu(false);
        else openMenu();
      } else {
        var expanded = solutionsBtn.getAttribute("aria-expanded") === "true";
        solutionsMenu.hidden = expanded;
        solutionsBtn.setAttribute("aria-expanded", expanded ? "false" : "true");
      }
    });

    solutionsItems.forEach(function (link) {
      link.addEventListener("click", function () {
        closeMenu(false);
      });
    });

    navSolutions.addEventListener("mouseenter", function () {
      if (!desktop.matches || !finePointer.matches) return;
      window.clearTimeout(closeTimer);
      if (!menuOpen) {
        window.clearTimeout(openTimer);
        openTimer = window.setTimeout(openMenu, 120);
      }
    });

    navSolutions.addEventListener("mouseleave", function () {
      if (!desktop.matches || !finePointer.matches) return;
      window.clearTimeout(openTimer);
      if (menuOpen) closeTimer = window.setTimeout(function () { closeMenu(false); }, 200);
    });

    navSolutions.addEventListener("focusout", function (event) {
      if (!menuOpen) return;
      var next = event.relatedTarget;
      if (next && navSolutions.contains(next)) return;
      window.setTimeout(function () {
        if (!navSolutions.contains(document.activeElement)) closeMenu(false);
      }, 0);
    });

    navSolutions.addEventListener("keydown", function (event) {
      if (!desktop.matches) return;

      if (event.key === "Escape" && menuOpen) {
        event.preventDefault();
        closeMenu(true);
        return;
      }

      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (!menuOpen) openMenu();
        if (!solutionsItems.length) return;
        var index = solutionsItems.indexOf(document.activeElement);
        var nextIndex;
        if (event.key === "ArrowDown") {
          nextIndex = index < 0 ? 0 : (index + 1) % solutionsItems.length;
        } else {
          nextIndex = index < 0 ? solutionsItems.length - 1 : (index - 1 + solutionsItems.length) % solutionsItems.length;
        }
        solutionsItems[nextIndex].focus();
        return;
      }

      if (event.key === "Tab" && menuOpen) {
        var stops = [solutionsBtn].concat(solutionsItems);
        var position = stops.indexOf(document.activeElement);
        if (!event.shiftKey && position === stops.length - 1) closeMenu(false);
        if (event.shiftKey && position === 0) closeMenu(false);
      }
    });
  }

  document.addEventListener("pointerdown", function (event) {
    if (menuOpen && navSolutions && !navSolutions.contains(event.target)) closeMenu(false);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && menuOpen) closeMenu(true);
  });

  if (burger && navPanel) {
    burger.addEventListener("click", function () {
      if (navOpen) closeNav(true);
      else openNav();
    });

    navPanel.addEventListener("click", function (event) {
      if (!navOpen) return;
      var link = event.target.closest ? event.target.closest("a[href]") : null;
      if (!link) return;
      var hash = link.getAttribute("href");
      closeNav(false);
      if (!hash || hash.charAt(0) !== "#" || hash.length < 2) return;
      var target = document.getElementById(hash.slice(1));
      if (!target) return;
      var heading = target.querySelector("h1, h2, h3") || target;
      heading.setAttribute("tabindex", "-1");
      window.setTimeout(function () {
        heading.focus({ preventScroll: true });
      }, 0);
    });

    navPanel.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeNav(true);
        return;
      }
      if (event.key !== "Tab") return;
      var focusables = $$("a[href], button:not([disabled])", navPanel).filter(function (el) {
        return el.offsetParent !== null;
      });
      if (!focusables.length) return;
      var first = focusables[0];
      var last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  onMediaChange(desktop, function () {
    closeMenu(false);
    if (desktop.matches) closeNav(false);
  });

  /* 5. Boutons magnétiques ------------------------------------------------- */
  var magnets = $$("[data-magnetic]");
  var magnetPointerX = 0;
  var magnetPointerY = 0;
  var magnetFrame = 0;
  var magnetActive = new Map();

  function setMagnet(element, x, y) {
    element.style.transition = "transform 90ms linear";
    element.style.transform = "translate(" + x + "px, " + y + "px)";
    magnetActive.set(element, true);
  }

  function relaxMagnet(element) {
    if (!magnetActive.get(element)) return;
    element.style.transition = "transform 300ms cubic-bezier(.2,.7,.2,1)";
    element.style.transform = "translate(0, 0)";
    magnetActive.set(element, false);
    window.setTimeout(function () {
      if (!magnetActive.get(element)) {
        element.style.transform = "";
        element.style.transition = "";
      }
    }, 320);
  }

  function updateMagnets() {
    magnetFrame = 0;
    if (!finePointer.matches || reduceMotion.matches) {
      magnets.forEach(relaxMagnet);
      return;
    }
    magnets.forEach(function (element) {
      var rect = element.getBoundingClientRect();
      var inside =
        magnetPointerX >= rect.left - 80 &&
        magnetPointerX <= rect.right + 80 &&
        magnetPointerY >= rect.top - 80 &&
        magnetPointerY <= rect.bottom + 80;
      if (!inside) {
        relaxMagnet(element);
        return;
      }
      var x = Math.max(-6, Math.min(6, (magnetPointerX - (rect.left + rect.width / 2)) * 0.3));
      var y = Math.max(-6, Math.min(6, (magnetPointerY - (rect.top + rect.height / 2)) * 0.3));
      setMagnet(element, x, y);
    });
  }

  if (magnets.length) {
    document.addEventListener(
      "pointermove",
      function (event) {
        if (event.pointerType !== "mouse") return;
        magnetPointerX = event.clientX;
        magnetPointerY = event.clientY;
        if (magnetFrame) return;
        magnetFrame = window.requestAnimationFrame(updateMagnets);
      },
      { passive: true }
    );

    var relaxAllMagnets = function () {
      magnets.forEach(relaxMagnet);
    };

    document.addEventListener("pointerleave", relaxAllMagnets);
    window.addEventListener("scroll", relaxAllMagnets, { passive: true });
    onMediaChange(finePointer, function () {
      if (!finePointer.matches) relaxAllMagnets();
    });
    onMediaChange(reduceMotion, function () {
      if (reduceMotion.matches) relaxAllMagnets();
    });
  }

  /* 6. Cursor Spotlight ---------------------------------------------------- */
  var pointerX = 0;
  var pointerY = 0;
  var spotlightFrame = 0;

  document.addEventListener(
    "pointermove",
    function (event) {
      if (!root.classList.contains("spotlight-on")) return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (spotlightFrame) return;
      spotlightFrame = window.requestAnimationFrame(function () {
        root.style.setProperty("--mx", pointerX + "px");
        root.style.setProperty("--my", pointerY + "px");
        spotlightFrame = 0;
      });
    },
    { passive: true }
  );

  $$("[data-spot]").forEach(function (card) {
    card.addEventListener(
      "pointermove",
      function (event) {
        if (!root.classList.contains("spotlight-on")) return;
        var rect = card.getBoundingClientRect();
        card.style.setProperty("--lx", event.clientX - rect.left + "px");
        card.style.setProperty("--ly", event.clientY - rect.top + "px");
      },
      { passive: true }
    );
  });

  onMediaChange(finePointer, syncSpotlight);
  onMediaChange(reduceMotion, syncSpotlight);

  /* 7. Hero + scroll reveal ------------------------------------------------ */
  if (!reduceMotion.matches && "IntersectionObserver" in window) {
    root.classList.add("js-reveal");

    var hero = $(".hero");
    if (hero) {
      $$("[data-hero]", hero).forEach(function (element, index) {
        element.style.transitionDelay = index * 70 + "ms";
      });
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(function () {
          hero.classList.add("is-entered");
        });
      });
    }

    var revealObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        });
      },
      { threshold: 0.15 }
    );

    $$("[data-reveal]").forEach(function (element) {
      revealObserver.observe(element);
    });
  }

  /* 8. Défilé des pays ----------------------------------------------------- */
  var marquee = $("[data-marquee]");
  var marqueeToggle = $("[data-marquee-toggle]");
  var marqueeLabel = $("[data-marquee-label]");

  if (marquee && marqueeToggle && marqueeLabel) {
    marqueeToggle.addEventListener("click", function () {
      var paused = marquee.classList.toggle("is-paused");
      marqueeToggle.setAttribute("aria-pressed", paused ? "true" : "false");
      marqueeLabel.textContent = paused ? "Reprendre le défilement" : "Mettre en pause le défilement";
    });
  }

  /* 9. FAQ : une seule réponse ouverte ------------------------------------- */
  var faqItems = $$(".faq-list details");
  faqItems.forEach(function (item) {
    item.addEventListener("toggle", function () {
      if (!item.open) return;
      faqItems.forEach(function (other) {
        if (other !== item) other.open = false;
      });
    });
  });

  /* 10. Mentions légales --------------------------------------------------- */
  var legalDialog = $("#legal");
  var legalTitle = $("#legal-title");
  var legalPanels = $$("[data-legal-panel]");
  var LEGAL_TITLES = {
    privacy: "Politique de confidentialité",
    mentions: "Mentions légales",
    cookies: "Cookies et stockage local",
    terms: "Conditions d'utilisation",
  };

  function openLegal(kind) {
    if (!legalDialog || !legalTitle || !legalPanels.length) return;
    legalTitle.textContent = LEGAL_TITLES[kind] || LEGAL_TITLES.privacy;
    legalPanels.forEach(function (panel) {
      panel.hidden = panel.getAttribute("data-legal-panel") !== kind;
    });
    if (legalDialog.open) return;
    if (typeof legalDialog.showModal === "function") {
      legalDialog.showModal();
    } else {
      legalDialog.setAttribute("open", "");
    }
  }

  $$("[data-legal]").forEach(function (link) {
    link.addEventListener("click", function (event) {
      event.preventDefault();
      openLegal(link.getAttribute("data-legal"));
    });
  });

  if (legalDialog) {
    legalDialog.addEventListener("click", function (event) {
      // Un lien vers la page (formulaire de contact) referme la fenêtre.
      var anchor = event.target.closest('a[href^="#"]:not([data-legal])');
      if (event.target === legalDialog || anchor) legalDialog.close();
    });
  }

  /* 11. Année courante ----------------------------------------------------- */
  var year = String(new Date().getFullYear());
  $$("[data-year]").forEach(function (element) {
    element.textContent = year;
  });

  /* 12. Formulaires -------------------------------------------------------- */
  var EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  var NETWORK_MESSAGE = "La demande n'est pas partie. Vérifiez votre connexion et réessayez.";
  var WHATSAPP_MESSAGE =
    "L'envoi n'a pas abouti. Votre demande est déjà rédigée : envoyez-la par WhatsApp.";
  var WHATSAPP_URL = "https://wa.me/41778130892";

  function digits(value) {
    return (value || "").replace(/\D/g, "");
  }

  var validators = {
    name: function (value) {
      return value.trim() ? "" : "Indiquez votre nom.";
    },
    school: function (value) {
      return value.trim() ? "" : "Indiquez le nom de l'établissement.";
    },
    city: function (value) {
      return value.trim() ? "" : "Indiquez la ville.";
    },
    students: function (value) {
      var number = Number(value);
      return Number.isInteger(number) && number >= 1 && number <= 20000
        ? ""
        : "Indiquez un nombre d'élèves entre 1 et 20 000.";
    },
    whatsapp: function (value) {
      var count = digits(value).length;
      return count >= 8 && count <= 15
        ? ""
        : "Indiquez un numéro WhatsApp avec l'indicatif, par exemple +228 et 8 chiffres.";
    },
    emailOptional: function (value) {
      return !value.trim() || EMAIL_RE.test(value.trim()) ? "" : "Cette adresse email n'est pas valide.";
    },
    emailRequired: function (value) {
      return value.trim() && EMAIL_RE.test(value.trim()) ? "" : "Cette adresse email n'est pas valide.";
    },
    slot: function (value) {
      return value ? "" : "Choisissez un créneau.";
    },
    consent: function (value, field) {
      return field.checked ? "" : "Cochez cette case pour que nous puissions vous répondre.";
    },
    messageRequired: function (value) {
      return value.trim() ? "" : "Écrivez votre question.";
    }
  };

  var formConfigs = [
    {
      id: "quote-form",
      endpoint: "/api/quote",
      rules: {
        name: "name",
        school: "school",
        city: "city",
        students: "students",
        whatsapp: "whatsapp",
        email: "emailOptional",
        consent: "consent"
      },
      successTitle: "Demande de devis envoyée.",
      greeting: "Bonjour, je souhaite un devis SKOOL SUITE.",
      link: { href: "#demo", label: "Réserver aussi une démonstration →" }
    },
    {
      id: "demo-form",
      endpoint: "/api/demo",
      rules: {
        name: "name",
        school: "school",
        city: "city",
        students: "students",
        whatsapp: "whatsapp",
        slot: "slot",
        consent: "consent"
      },
      successTitle: "Demande de démonstration envoyée.",
      greeting: "Bonjour, je souhaite une démo SKOOL SUITE.",
      link: null
    },
    {
      id: "contact-form",
      endpoint: "/api/contact",
      rules: {
        name: "name",
        email: "emailRequired",
        message: "messageRequired"
      },
      successTitle: null,
      greeting: "Bonjour,",
      link: null
    }
  ];

  function fieldErrorElement(form, name) {
    return form.querySelector('[data-error-for="' + name + '"]');
  }

  function showFieldError(form, name, message) {
    var error = fieldErrorElement(form, name);
    var field = form.elements[name];
    if (error) {
      error.textContent = message;
      error.hidden = false;
    }
    if (field && field.setAttribute) field.setAttribute("aria-invalid", "true");
  }

  function clearFieldError(form, name) {
    var error = fieldErrorElement(form, name);
    var field = form.elements[name];
    if (error) {
      error.hidden = true;
      error.textContent = "";
    }
    if (field && field.removeAttribute) field.removeAttribute("aria-invalid");
  }

  function showFormAlert(form, message, action) {
    var alert = form.querySelector(".form-alert");
    if (!alert) return;
    alert.textContent = message;
    if (action) {
      alert.appendChild(document.createTextNode(" "));
      alert.appendChild(action);
    }
    alert.hidden = false;
    alert.setAttribute("tabindex", "-1");
    alert.focus();
  }

  function hideFormAlert(form) {
    var alert = form.querySelector(".form-alert");
    if (!alert) return;
    alert.hidden = true;
    alert.textContent = "";
  }

  function fieldIsVisible(field) {
    if (field.hidden || field.type === "hidden") return false;
    if (!window.getComputedStyle) {
      var inlineNode = field;
      while (inlineNode && inlineNode.nodeType === 1) {
        if (inlineNode.hidden) return false;
        if (inlineNode.getAttribute && inlineNode.getAttribute("aria-hidden") === "true") return false;
        if (inlineNode.style && (inlineNode.style.display === "none" || inlineNode.style.visibility === "hidden")) {
          return false;
        }
        inlineNode = inlineNode.parentElement;
      }
      return true;
    }
    var node = field;
    while (node && node.nodeType === 1) {
      if (node.hidden) return false;
      if (node.getAttribute && node.getAttribute("aria-hidden") === "true") return false;
      if (node.style && (node.style.display === "none" || node.style.visibility === "hidden")) return false;
      try {
        var style = window.getComputedStyle(node);
        if (style && (style.display === "none" || style.visibility === "hidden")) return false;
      } catch (error) {
        /* style indisponible : on continue avec les attributs */
      }
      node = node.parentElement;
    }
    return true;
  }

  function isHoneypotField(field) {
    if (field.getAttribute("data-honeypot") !== null) return true;
    var marker =
      (field.name || "") +
      " " +
      (field.id || "") +
      " " +
      (typeof field.className === "string" ? field.className : "");
    return /honeypot|gotcha|anti[-_ ]?robot|anti[-_ ]?spam|(^|[-_ ])(bot|trap|piege|piège)([-_ ]|$)/i.test(
      marker
    );
  }

  function fieldLabel(field) {
    var label = null;
    if (field.labels && field.labels.length) {
      label = field.labels[0];
    } else if (field.id) {
      var labels = document.getElementsByTagName("label");
      for (var i = 0; i < labels.length; i++) {
        if (labels[i].htmlFor === field.id) {
          label = labels[i];
          break;
        }
      }
    }
    if (!label && field.closest) label = field.closest("label");
    var text = label ? String(label.textContent || "") : "";
    text = text.replace(/\s+/g, " ").trim();
    return text || field.name;
  }

  function buildWhatsAppText(form, config) {
    var lines = [config.greeting];
    Array.prototype.forEach.call(form.elements, function (field) {
      var tag = field.tagName ? field.tagName.toLowerCase() : "";
      if (tag !== "input" && tag !== "select" && tag !== "textarea") return;
      if (!field.name || field.name === "consent") return;
      if (field.disabled) return;
      if (field.type === "hidden" || isHoneypotField(field) || !fieldIsVisible(field)) return;

      var value = "";
      if (field.type === "checkbox") {
        if (!field.checked) return;
        value = "Oui";
      } else if (field.type === "radio") {
        if (!field.checked) return;
        value = field.value;
      } else if (tag === "select") {
        if (!field.value) return;
        var option =
          field.options && field.selectedIndex >= 0 ? field.options[field.selectedIndex] : null;
        value = option ? String(option.textContent || "") : String(field.value || "");
      } else {
        value = String(field.value || "");
      }

      value = value.replace(/\s+/g, " ").trim();
      if (!value) return;
      value = value.slice(0, 500);
      lines.push(fieldLabel(field) + " : " + value);
    });
    return lines.join("\n");
  }

  function buildWhatsAppLink(form, config) {
    var link = document.createElement("a");
    link.className = "btn btn-primary form-alert-action";
    link.href = WHATSAPP_URL + "?text=" + encodeURIComponent(buildWhatsAppText(form, config));
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "Envoyer par WhatsApp";
    return link;
  }

  function buildSuccess(config, message) {
    var box = document.createElement("div");
    box.className = "form-success";
    box.setAttribute("role", "status");
    box.setAttribute("tabindex", "-1");

    var icon = document.createElement("span");
    icon.className = "success-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.innerHTML =
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
    box.appendChild(icon);

    if (config.successTitle) {
      var title = document.createElement("h3");
      title.textContent = config.successTitle;
      box.appendChild(title);
    }

    if (message) {
      var text = document.createElement("p");
      text.textContent = message;
      box.appendChild(text);
    }

    if (config.link) {
      var link = document.createElement("a");
      link.href = config.link.href;
      link.textContent = config.link.label;
      box.appendChild(link);
    }

    return box;
  }

  /* Compte un formulaire commencé : son nom seulement, rien de ce qui est saisi.
     Un échec est ignoré, il ne doit jamais gêner l'envoi de la demande. */
  function countFormStart(name) {
    postMetric({ event: "form_start", form: name });
  }

  /* Vitrine séparée de l'API : le serveur ne voit pas ces pages, donc le
     navigateur signale la visite et l'ouverture de la prise de rendez-vous.
     Sans base, le serveur les compte lui-même pour éviter tout doublon. */
  if (API_BASE) {
    postMetric({ event: "visit" });

    var bookingLink = function (event) {
      var target = event.target;
      return target && target.closest ? target.closest('a[href="/rendez-vous"]') : null;
    };
    var bookingKeyHandled = false;
    var bookingKeyTimer = 0;
    var trackBookingOpen = function (event) {
      if (event.type === "auxclick" && event.button !== 1) return;
      if (event.type === "click" && bookingKeyHandled) {
        bookingKeyHandled = false;
        window.clearTimeout(bookingKeyTimer);
        return;
      }
      if (bookingLink(event)) postMetric({ event: "booking_open" });
    };
    document.addEventListener("click", trackBookingOpen);
    document.addEventListener("auxclick", trackBookingOpen);
    document.addEventListener("keydown", function (event) {
      if (event.repeat || event.key !== "Enter") return;
      if (!bookingLink(event)) return;
      bookingKeyHandled = true;
      window.clearTimeout(bookingKeyTimer);
      bookingKeyTimer = window.setTimeout(function () {
        bookingKeyHandled = false;
      }, 250);
      postMetric({ event: "booking_open" });
    });
  }

  formConfigs.forEach(function (config) {
    var form = document.getElementById(config.id);
    if (!form) return;
    var startCounted = false;

    form.addEventListener("input", function (event) {
      var target = event.target;
      if (target && target.name) clearFieldError(form, target.name);
      hideFormAlert(form);
      if (measureAllowed && !startCounted) {
        startCounted = true;
        countFormStart(config.id.replace("-form", ""));
      }
    });

    form.addEventListener("change", function (event) {
      var target = event.target;
      if (target && target.name) clearFieldError(form, target.name);
    });

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      hideFormAlert(form);

      var firstInvalid = null;
      Object.keys(config.rules).forEach(function (name) {
        clearFieldError(form, name);
        var field = form.elements[name];
        if (!field) return;
        var message = validators[config.rules[name]](field.value, field);
        if (message) {
          showFieldError(form, name, message);
          if (!firstInvalid) firstInvalid = field;
        }
      });

      if (firstInvalid) {
        firstInvalid.focus();
        return;
      }

      var submit = form.querySelector('button[type="submit"]');
      var label = submit ? submit.querySelector("[data-btn-label]") : null;
      var originalLabel = label ? label.textContent : "";

      if (submit) submit.disabled = true;
      form.setAttribute("aria-busy", "true");
      if (label) label.textContent = "Envoi…";

      var payload = {};
      Array.prototype.forEach.call(form.elements, function (field) {
        if (!field.name) return;
        if (field.type === "checkbox") {
          payload[field.name] = field.checked;
        } else if (field.name === "students") {
          payload[field.name] = Number(field.value);
        } else {
          payload[field.name] = field.value.trim();
        }
      });

      var controller = typeof AbortController === "function" ? new AbortController() : null;
      var timedOut = false;
      var timeoutId = 0;

      function restore() {
        if (!form.isConnected) return;
        if (submit) submit.disabled = false;
        form.removeAttribute("aria-busy");
        if (label) label.textContent = originalLabel;
      }

      function fallBackToWhatsApp() {
        if (!form.isConnected) return;
        showFormAlert(form, WHATSAPP_MESSAGE, buildWhatsAppLink(form, config));
        restore();
      }

      var options = {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload)
      };
      apiOptions(options);
      if (controller) {
        options.signal = controller.signal;
        timeoutId = window.setTimeout(function () {
          timedOut = true;
          controller.abort();
        }, 15000);
      }

      fetch(apiUrl(config.endpoint), options)
        .then(function (response) {
          return response.json().then(
            function (body) {
              return { status: response.status, body: body };
            },
            function () {
              return { status: response.status, body: null };
            }
          );
        })
        .then(function (result) {
          var body = result.body || {};

          if (result.status === 201) {
            var success = buildSuccess(config, body.message || "");
            form.replaceWith(success);
            success.focus();
            return;
          }

          if (timedOut || result.status >= 500 || !result.body) {
            fallBackToWhatsApp();
            return;
          }

          if (result.status === 400) {
            if (body.field && form.elements[body.field]) {
              showFieldError(form, body.field, body.error || NETWORK_MESSAGE);
              form.elements[body.field].focus();
            } else {
              showFormAlert(form, body.error || NETWORK_MESSAGE);
            }
            restore();
            return;
          }

          if (result.status === 429) {
            showFormAlert(form, body.error || NETWORK_MESSAGE);
            restore();
            return;
          }

          showFormAlert(form, body.error || NETWORK_MESSAGE);
          restore();
        })
        .catch(function () {
          if (!form.isConnected) return;
          fallBackToWhatsApp();
        })
        .then(
          function () {
            window.clearTimeout(timeoutId);
          },
          function () {
            window.clearTimeout(timeoutId);
          }
        );
    });
  });
  /* 13. Vérification d'un reçu (démonstration locale) ---------------------- */
  var receiptForm = $("#receipt-form");
  if (receiptForm) {
    receiptForm.hidden = false;
    var receiptNumber = $("#receipt-number", receiptForm);
    var receiptResult = $(".receipt-result", receiptForm);
    var RECEIPTS = {
      "SK-2026-0142": {
        amount: "25 000 FCFA",
        student: "Kossi A. · 6e A",
        date: "14/10/2026 à 09:42",
        detail: "Scolarité 1er trimestre · Espèces · Caisse principale · Reste 50 000 FCFA"
      }
    };

    function normalizeReceipt(value) {
      return String(value || "").replace(/\s+/g, "").toUpperCase();
    }

    function clearReceiptResult() {
      if (!receiptResult) return;
      while (receiptResult.firstChild) receiptResult.removeChild(receiptResult.firstChild);
    }

    function appendReceiptLine(text, className) {
      if (!receiptResult) return;
      var line = document.createElement("p");
      if (className) line.className = className;
      line.textContent = text;
      receiptResult.appendChild(line);
    }

    function showReceiptResult(kind, number) {
      if (!receiptResult) return;
      clearReceiptResult();
      receiptResult.className = "receipt-result " + kind;
      if (kind === "is-ok") {
        var receipt = RECEIPTS[number];
        appendReceiptLine("Reçu vérifié", "receipt-result-title");
        appendReceiptLine("Montant : " + receipt.amount);
        appendReceiptLine("Élève : " + receipt.student);
        appendReceiptLine("Date : " + receipt.date);
        appendReceiptLine(receipt.detail);
        return;
      }
      if (kind === "is-error") {
        appendReceiptLine("Reçu introuvable", "receipt-result-title");
        appendReceiptLine("Aucun reçu ne porte ce numéro. Dans SKOOL, un faux numéro est signalé de la même façon.");
        return;
      }
      appendReceiptLine("Saisissez un numéro de reçu.", "receipt-result-title");
    }

    if (receiptNumber) {
      receiptNumber.addEventListener("input", function () {
        receiptNumber.removeAttribute("aria-invalid");
      });
    }

    receiptForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var number = normalizeReceipt(receiptNumber ? receiptNumber.value : "");
      if (!number) {
        if (receiptNumber) receiptNumber.setAttribute("aria-invalid", "true");
        showReceiptResult("is-empty", "");
        return;
      }
      if (receiptNumber) receiptNumber.removeAttribute("aria-invalid");
      if (Object.prototype.hasOwnProperty.call(RECEIPTS, number)) {
        showReceiptResult("is-ok", number);
      } else {
        showReceiptResult("is-error", number);
      }
    });
  }
})();
