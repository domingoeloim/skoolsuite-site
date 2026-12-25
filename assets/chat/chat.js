(function () {
  "use strict";

  var API_BASE = document.documentElement.dataset.api || "";
  var STATUS_URL = API_BASE + "/api/chat/status";
  var CHAT_URL = API_BASE + "/api/chat";
  var PANEL_ID = "chat-panel";
  var TITLE_ID = "chat-title";

  var WELCOME_TEXT = "Bonjour. Je réponds à vos questions sur SKOOL et SKOOL BIBLIO : prix, installation, paiements, démo.";
  var NOTE_AI = "Assistant IA automatique. Il peut se tromper : les conditions qui font foi sont celles de votre devis daté. N'écrivez pas de données personnelles sensibles.";
  var NOTE_FAQ = "Réponses automatiques tirées de notre FAQ. Les conditions qui font foi sont celles de votre devis daté.";
  var EXPIRED_TEXT = "La conversation a expiré. Je repars de zéro : reposez votre question.";
  var RATE_LIMIT_TEXT = "Trop de messages. Réessayez dans quelques minutes.";
  var NETWORK_TEXT = "Connexion impossible. Réessayez.";
  var STREAM_TEXT = "La réponse a été interrompue. Réessayez.";

  var ACTION_LABELS = {
    devis: "Ouvrir le formulaire de devis",
    demo: "Réserver une démo",
    question: "Poser la question à l'équipe"
  };
  var FORM_IDS = {
    devis: "quote-form",
    demo: "demo-form",
    question: "contact-form"
  };
  var ALLOWED_FIELDS = {
    devis: ["school", "city", "country", "students", "with_biblio", "message"],
    demo: ["school", "city", "students", "slot"],
    question: ["message"]
  };
  var FORBIDDEN_FIELDS = { name: true, whatsapp: true, email: true, consent: true };

  var status = null;
  var maxLength = 800;
  var suggestions = [];
  var initialMode = "faq";
  var mode = "faq";
  var conversationId = null;
  var busy = false;
  var lastMessage = "";
  var controller = null;
  var panelOpen = false;
  var inerted = [];
  var mobileQuery = null;

  var launcher = null;
  var panel = null;
  var badgeEl = null;
  var modeNoteEl = null;
  var logEl = null;
  var inputEl = null;
  var sendBtn = null;
  var counterEl = null;

  var SVG_NS = "http://www.w3.org/2000/svg";

  function apiOptions(options) {
    if (API_BASE) options.credentials = "omit";
    return options;
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function createIcon(paths, size) {
    var svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(size || 20));
    svg.setAttribute("height", String(size || 20));
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.75");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    paths.forEach(function (d) {
      var path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("d", d);
      svg.appendChild(path);
    });
    return svg;
  }

  function createLauncher() {
    if (launcher) return;
    launcher = el("button", "chat-launcher");
    launcher.type = "button";
    launcher.id = "chat-launcher";
    launcher.setAttribute("aria-expanded", "false");
    launcher.setAttribute("aria-controls", PANEL_ID);
    launcher.appendChild(createIcon(["M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"], 20));
    launcher.appendChild(el("span", "chat-launcher-label", "Poser une question"));
    launcher.addEventListener("click", openPanel);
    document.body.appendChild(launcher);
  }

  function setMode(next) {
    mode = next === "ai" ? "ai" : "faq";
    if (!panel) return;
    if (badgeEl) badgeEl.textContent = mode === "ai" ? "IA" : "FAQ";
    if (modeNoteEl) modeNoteEl.textContent = mode === "ai" ? NOTE_AI : NOTE_FAQ;
    panel.classList.toggle("chat-mode-ai", mode === "ai");
    panel.classList.toggle("chat-mode-faq", mode === "faq");
  }

  function buildPanel() {
    panel = el("section", "chat-panel");
    panel.id = PANEL_ID;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-labelledby", TITLE_ID);
    panel.setAttribute("aria-modal", "false");

    var head = el("header", "chat-head");
    var headTop = el("div", "chat-head-top");
    var titleWrap = el("div", "chat-title-wrap");
    var title = el("h2", "chat-title", "Assistant SKOOL SUITE");
    title.id = TITLE_ID;
    badgeEl = el("span", "chat-badge", "FAQ");
    titleWrap.appendChild(title);
    titleWrap.appendChild(badgeEl);

    var closeBtn = el("button", "chat-close");
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Fermer l'assistant");
    closeBtn.appendChild(createIcon(["M18 6 6 18", "m6 6 12 12"], 20));
    closeBtn.addEventListener("click", function () { closePanel(true); });

    headTop.appendChild(titleWrap);
    headTop.appendChild(closeBtn);
    head.appendChild(headTop);

    var headTools = el("div", "chat-head-tools");
    var newBtn = el("button", "chat-new", "Nouvelle conversation");
    newBtn.type = "button";
    newBtn.addEventListener("click", newConversation);
    headTools.appendChild(newBtn);
    var whatsappLink = el("a", "chat-whatsapp");
    whatsappLink.setAttribute("href", "https://wa.me/41778130892");
    whatsappLink.setAttribute("target", "_blank");
    whatsappLink.setAttribute("rel", "noopener");
    whatsappLink.setAttribute("aria-label", "Écrire sur WhatsApp au +41 77 813 08 92 (nouvel onglet)");
    whatsappLink.appendChild(createIcon(["M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"], 16));
    whatsappLink.appendChild(el("span", null, "WhatsApp"));
    headTools.appendChild(whatsappLink);
    head.appendChild(headTools);
    panel.appendChild(head);

    var notice = el("div", "chat-notice");
    modeNoteEl = el("p", "chat-mode-note", "");
    var privacyBtn = el("button", "chat-privacy", "Confidentialité");
    privacyBtn.type = "button";
    privacyBtn.addEventListener("click", openPrivacy);
    notice.appendChild(modeNoteEl);
    notice.appendChild(privacyBtn);
    panel.appendChild(notice);

    logEl = el("div", "chat-log");
    logEl.setAttribute("role", "log");
    logEl.setAttribute("aria-live", "polite");
    logEl.setAttribute("aria-busy", "false");
    panel.appendChild(logEl);

    var formEl = el("form", "chat-compose");
    formEl.setAttribute("novalidate", "");
    var label = el("label", "chat-sr-only", "Votre question");
    label.setAttribute("for", "chat-input");
    formEl.appendChild(label);

    var row = el("div", "chat-input-row");
    inputEl = el("textarea", "chat-input");
    inputEl.id = "chat-input";
    inputEl.rows = 1;
    inputEl.setAttribute("maxlength", String(maxLength));
    inputEl.addEventListener("input", syncCounter);
    inputEl.addEventListener("keydown", function (event) {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        submitInput();
      }
    });

    sendBtn = el("button", "chat-send", "Envoyer");
    sendBtn.type = "submit";
    row.appendChild(inputEl);
    row.appendChild(sendBtn);
    formEl.appendChild(row);

    counterEl = el("p", "chat-counter", "");
    counterEl.id = "chat-counter";
    counterEl.setAttribute("aria-live", "polite");
    counterEl.hidden = true;
    formEl.appendChild(counterEl);

    formEl.addEventListener("submit", function (event) {
      event.preventDefault();
      submitInput();
    });
    panel.appendChild(formEl);
    setMode(mode);
  }

  function isMobile() {
    return !!(mobileQuery && mobileQuery.matches);
  }

  function applyInert() {
    removeInert();
    if (!panel) return;
    var children = document.body.children;
    for (var i = 0; i < children.length; i++) {
      var child = children[i];
      if (child === panel) continue;
      if (child.hasAttribute("inert")) continue;
      child.setAttribute("inert", "");
      inerted.push(child);
    }
  }

  function removeInert() {
    inerted.forEach(function (node) {
      node.removeAttribute("inert");
    });
    inerted = [];
  }

  function syncModalState() {
    if (!panelOpen || !panel) return;
    if (isMobile()) {
      panel.setAttribute("aria-modal", "true");
      applyInert();
    } else {
      panel.setAttribute("aria-modal", "false");
      removeInert();
    }
  }

  function openPanel() {
    if (panelOpen || !status) return;
    if (!panel) buildPanel();
    panelOpen = true;
    panel.setAttribute("aria-modal", "false");
    if (launcher) {
      launcher.hidden = true;
      launcher.setAttribute("aria-expanded", "true");
    }
    document.body.appendChild(panel);
    if (!logEl.firstChild) showWelcome();
    syncModalState();
    if (inputEl) inputEl.focus({ preventScroll: true });
    scrollLog();
  }

  function closePanel(restoreFocus) {
    if (!panelOpen) return;
    panelOpen = false;
    removeInert();
    if (panel && panel.parentNode === document.body) {
      document.body.removeChild(panel);
    }
    if (launcher) {
      launcher.hidden = false;
      launcher.setAttribute("aria-expanded", "false");
      if (restoreFocus) launcher.focus({ preventScroll: true });
    }
  }

  function openPrivacy() {
    closePanel(false);
    var link = document.querySelector('[data-legal="privacy"]');
    if (link) link.click();
  }

  function scrollLog() {
    if (!logEl) return;
    logEl.scrollTop = logEl.scrollHeight;
  }

  function clearInput() {
    if (!inputEl) return;
    inputEl.value = "";
    syncCounter();
  }

  function syncCounter() {
    if (!inputEl || !counterEl) return;
    var remaining = Math.max(0, maxLength - inputEl.value.length);
    if (remaining < 100) {
      counterEl.hidden = false;
      counterEl.textContent = remaining === 1
        ? "1 caractère restant"
        : remaining + " caractères restants";
    } else {
      counterEl.hidden = true;
      counterEl.textContent = "";
    }
  }

  function updateBusy() {
    if (sendBtn) sendBtn.disabled = busy;
    if (logEl) logEl.setAttribute("aria-busy", busy ? "true" : "false");
  }

  function submitInput() {
    if (busy || !inputEl) return;
    var value = inputEl.value;
    if (!value.trim()) return;
    sendMessage(value.trim());
  }

  function resetState() {
    if (controller) {
      var current = controller;
      controller = null;
      try { current.abort(); } catch (error) { /* ignore */ }
    }
    busy = false;
    conversationId = null;
    lastMessage = "";
    updateBusy();
    setMode(initialMode);
  }

  function newConversation() {
    resetState();
    clearInput();
    showWelcome();
    if (inputEl && panelOpen) inputEl.focus({ preventScroll: true });
  }

  function removeSuggestions() {
    if (!logEl) return;
    var list = logEl.querySelector(".chat-suggestions");
    if (list && list.parentNode) list.parentNode.removeChild(list);
  }

  function showWelcome() {
    if (!logEl) return;
    while (logEl.firstChild) logEl.removeChild(logEl.firstChild);
    var wrap = el("div", "chat-msg chat-msg-assistant chat-welcome");
    wrap.appendChild(el("p", "chat-welcome-text", WELCOME_TEXT));
    if (suggestions.length) {
      var list = el("ul", "chat-suggestions");
      suggestions.forEach(function (suggestion) {
        if (typeof suggestion !== "string" || !suggestion.trim()) return;
        var li = document.createElement("li");
        var btn = el("button", "chat-suggestion", suggestion);
        btn.type = "button";
        btn.addEventListener("click", function () {
          if (busy) return;
          sendMessage(suggestion);
        });
        li.appendChild(btn);
        list.appendChild(li);
      });
      if (list.children.length) wrap.appendChild(list);
    }
    logEl.appendChild(wrap);
    scrollLog();
  }

  function addUserMessage(text) {
    if (!logEl) return null;
    var node = el("div", "chat-msg chat-msg-user", text);
    logEl.appendChild(node);
    scrollLog();
    return node;
  }

  function addAssistantMessage() {
    var root = el("div", "chat-msg chat-msg-assistant");
    var textEl = el("div", "chat-msg-text");
    textEl.hidden = true;
    var notesEl = el("div", "chat-notes");
    var actionsEl = el("div", "chat-actions");
    root.appendChild(textEl);
    root.appendChild(notesEl);
    root.appendChild(actionsEl);
    if (logEl) logEl.appendChild(root);
    scrollLog();
    return {
      root: root,
      textEl: textEl,
      notesEl: notesEl,
      actionsEl: actionsEl,
      text: ""
    };
  }

  function appendInline(parent, text) {
    var parts = String(text).split(/(\*\*[^*]+\*\*)/g);
    parts.forEach(function (part) {
      if (!part) return;
      if (part.length >= 4 && part.slice(0, 2) === "**" && part.slice(-2) === "**") {
        var strong = document.createElement("strong");
        strong.textContent = part.slice(2, -2);
        parent.appendChild(strong);
      } else {
        parent.appendChild(document.createTextNode(part));
      }
    });
  }

  function renderRichText(text, container) {
    var lines = String(text).replace(/\r\n?/g, "\n").split("\n");
    var paragraphLines = [];
    var list = null;

    function flushParagraph() {
      if (!paragraphLines.length) return;
      var p = document.createElement("p");
      paragraphLines.forEach(function (line, index) {
        if (index > 0) p.appendChild(document.createElement("br"));
        appendInline(p, line);
      });
      container.appendChild(p);
      paragraphLines = [];
    }

    lines.forEach(function (line) {
      if (/^\s*$/.test(line)) {
        flushParagraph();
        list = null;
        return;
      }
      var match = line.match(/^\s*-\s+(.*)$/);
      if (match) {
        flushParagraph();
        if (!list) {
          list = document.createElement("ul");
          container.appendChild(list);
        }
        var li = document.createElement("li");
        appendInline(li, match[1]);
        list.appendChild(li);
        return;
      }
      list = null;
      paragraphLines.push(line);
    });
    flushParagraph();
  }

  function finalizeMessageText(msg) {
    if (!msg || !msg.textEl) return;
    if (!msg.text || !msg.text.trim()) {
      msg.textEl.textContent = "";
      msg.textEl.hidden = true;
      return;
    }
    msg.textEl.hidden = false;
    msg.textEl.classList.remove("is-streaming");
    while (msg.textEl.firstChild) msg.textEl.removeChild(msg.textEl.firstChild);
    renderRichText(msg.text, msg.textEl);
    scrollLog();
  }

  function addNotice(msg, text) {
    if (!msg || !msg.notesEl || typeof text !== "string" || !text) return;
    msg.notesEl.appendChild(el("p", "chat-note", text));
    scrollLog();
  }

  function addErrorNote(msg, text) {
    if (!msg || !msg.notesEl) return;
    msg.notesEl.appendChild(el("p", "chat-note chat-note-error", text));
    scrollLog();
  }

  function addActionButton(msg, action) {
    if (!msg || !msg.actionsEl || !action || typeof action !== "object") return;
    var label = typeof action.label === "string" && action.label.trim()
      ? action.label
      : ACTION_LABELS[action.type];
    if (!label) return;
    var btn = el("button", "chat-action", label);
    btn.type = "button";
    btn.addEventListener("click", function () { performAction(action); });
    msg.actionsEl.appendChild(btn);
    scrollLog();
  }

  function addCustomAction(msg, label, handler) {
    if (!msg || !msg.actionsEl) return;
    var btn = el("button", "chat-action", label);
    btn.type = "button";
    btn.addEventListener("click", handler);
    msg.actionsEl.appendChild(btn);
    scrollLog();
  }

  function addErrorMessage(text) {
    var msg = addAssistantMessage();
    addErrorNote(msg, text);
    return msg;
  }

  function normalizeText(value) {
    return String(value === undefined || value === null ? "" : value)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim()
      .replace(/\s+/g, " ");
  }

  function fieldIsEmpty(control) {
    if (!control) return true;
    var type = (control.type || "").toLowerCase();
    if (type === "checkbox" || type === "radio") return !control.checked;
    if (control.tagName.toLowerCase() === "select") return control.value === "";
    return control.value === "";
  }

  function dispatchFieldEvents(control) {
    control.dispatchEvent(new Event("input", { bubbles: true }));
    control.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function fillFormField(control, value, fieldName) {
    if (!control || FORBIDDEN_FIELDS[fieldName]) return false;
    var tag = control.tagName.toLowerCase();
    var type = (control.type || "").toLowerCase();
    if (tag === "select") {
      var chosen = control.options[control.selectedIndex];
      var untouchedDefault = chosen && chosen.defaultSelected && control.dataset.chatUserSet !== "1";
      if (control.value !== "" && !untouchedDefault) return false;
      if (typeof value !== "string" && typeof value !== "number") return false;
      var wanted = normalizeText(value);
      var matched = null;
      for (var i = 0; i < control.options.length; i++) {
        var option = control.options[i];
        if (normalizeText(option.value) === wanted || normalizeText(option.textContent) === wanted) {
          matched = option;
          break;
        }
      }
      if (!matched) return false;
      control.value = matched.value;
      dispatchFieldEvents(control);
      return true;
    }
    if (type === "checkbox") {
      if (value === true && !control.checked) {
        control.checked = true;
        dispatchFieldEvents(control);
        return true;
      }
      return false;
    }
    if (type === "radio") return false;
    if (control.value !== "") return false;
    if (typeof value !== "string" && typeof value !== "number") return false;
    control.value = String(value);
    dispatchFieldEvents(control);
    return true;
  }

  function performAction(action) {
    if (!action || typeof action !== "object") return;
    var type = action.type;
    var formId = FORM_IDS[type];
    closePanel(false);
    if (!formId) return;
    var form = document.getElementById(formId);
    if (!form) return;

    var allowed = ALLOWED_FIELDS[type] || [];
    var fields = action.fields && typeof action.fields === "object" ? action.fields : {};
    Object.keys(fields).forEach(function (name) {
      if (allowed.indexOf(name) === -1 || FORBIDDEN_FIELDS[name]) return;
      var control = form.querySelector('[name="' + name + '"]');
      if (!control) return;
      fillFormField(control, fields[name], name);
    });

    var reduce = false;
    try { reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (error) { /* ignore */ }
    if (form.scrollIntoView) {
      form.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }

    var focusTarget = null;
    var required = form.querySelectorAll("[required]");
    for (var i = 0; i < required.length; i++) {
      if (fieldIsEmpty(required[i])) {
        focusTarget = required[i];
        break;
      }
    }
    if (!focusTarget) {
      focusTarget = form.querySelector('button[type="submit"], input[type="submit"], button:not([type])');
    }
    if (focusTarget && typeof focusTarget.focus === "function") {
      focusTarget.focus({ preventScroll: true });
    }
  }

  function handleFaqResponse(data) {
    if (!data || typeof data !== "object" || typeof data.reply !== "string") {
      addErrorMessage(NETWORK_TEXT);
      return;
    }
    conversationId = null;
    setMode("faq");
    var msg = addAssistantMessage();
    msg.text = data.reply;
    finalizeMessageText(msg);
    if (Array.isArray(data.actions)) {
      data.actions.forEach(function (action) { addActionButton(msg, action); });
    }
  }

  function restoreInputMessage(text) {
    if (!inputEl) return;
    inputEl.value = text;
    syncCounter();
    var len = inputEl.value.length;
    inputEl.setSelectionRange(len, len);
  }

  function handleStreamError(msg, text, sentMessage) {
    addErrorNote(msg, text);
    if (inputEl && inputEl.value === "") {
      restoreInputMessage(sentMessage);
    }
  }

  async function consumeSSE(res, msg, sentMessage) {
    var reader = res.body && res.body.getReader ? res.body.getReader() : null;
    if (!reader) {
      handleStreamError(msg, STREAM_TEXT, sentMessage);
      return;
    }
    var decoder = new TextDecoder();
    var buffer = "";
    var finished = null;
    var hasAction = false;
    var pendingEvent = null;
    var pendingData = [];

    function handleEvent(name, payload) {
      if (finished) return;
      if (name === "start") {
        if (payload && typeof payload.conversation_id === "string" && payload.conversation_id) {
          conversationId = payload.conversation_id;
        }
        if (payload && (payload.mode === "ai" || payload.mode === "faq")) {
          setMode(payload.mode);
        }
      } else if (name === "delta") {
        if (payload && typeof payload.text === "string" && payload.text) {
          msg.text += payload.text;
          msg.textEl.hidden = false;
          msg.textEl.classList.add("is-streaming");
          msg.textEl.textContent = msg.text;
          scrollLog();
        }
      } else if (name === "notice") {
        if (payload && typeof payload.message === "string") {
          addNotice(msg, payload.message);
        }
      } else if (name === "action") {
        if (payload && typeof payload === "object") {
          addActionButton(msg, payload);
          hasAction = true;
        }
      } else if (name === "done") {
        finished = "done";
        // Le modèle peut appeler l'outil sans écrire de phrase : pas de bouton seul.
        if (hasAction && !msg.text) {
          msg.text = "Voici la suite, avec les informations que vous avez données :";
          msg.textEl.hidden = false;
          msg.textEl.textContent = msg.text;
        }
        finalizeMessageText(msg);
      } else if (name === "error") {
        finished = "error";
        var text = payload && typeof payload.message === "string" && payload.message
          ? payload.message
          : STREAM_TEXT;
        handleStreamError(msg, text, sentMessage);
      }
    }

    function dispatch() {
      if (!pendingEvent && !pendingData.length) return;
      var eventName = pendingEvent || "message";
      var dataText = pendingData.join("\n");
      pendingEvent = null;
      pendingData = [];
      if (!dataText) return;
      var payload;
      try {
        payload = JSON.parse(dataText);
      } catch (error) {
        if (!finished) {
          finished = "error";
          handleStreamError(msg, STREAM_TEXT, sentMessage);
        }
        return;
      }
      handleEvent(eventName, payload);
    }

    function processLine(line) {
      if (line === "") {
        dispatch();
        return;
      }
      if (line.charAt(0) === ":") return;
      var index = line.indexOf(":");
      var field;
      var value;
      if (index === -1) {
        field = line;
        value = "";
      } else {
        field = line.slice(0, index);
        value = line.slice(index + 1);
        if (value.charAt(0) === " ") value = value.slice(1);
      }
      if (field === "event") pendingEvent = value;
      else if (field === "data") pendingData.push(value);
    }

    function drainLines(final) {
      while (buffer.length) {
        var index = -1;
        var skip = 1;
        for (var i = 0; i < buffer.length; i++) {
          var ch = buffer.charAt(i);
          if (ch === "\n") {
            index = i;
            skip = 1;
            break;
          }
          if (ch === "\r") {
            if (i === buffer.length - 1 && !final) return;
            index = i;
            skip = buffer.charAt(i + 1) === "\n" ? 2 : 1;
            break;
          }
        }
        if (index === -1) break;
        var line = buffer.slice(0, index);
        buffer = buffer.slice(index + skip);
        processLine(line);
      }
      if (final) {
        if (buffer.length) {
          processLine(buffer);
          buffer = "";
        }
        dispatch();
      }
    }

    try {
      while (true) {
        var chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        drainLines(false);
      }
      buffer += decoder.decode();
      drainLines(true);
    } catch (error) {
      if (error && error.name === "AbortError") throw error;
      if (!finished) {
        finished = "error";
        handleStreamError(msg, NETWORK_TEXT, sentMessage);
      }
      return;
    }
    if (!finished) {
      finished = "error";
      handleStreamError(msg, STREAM_TEXT, sentMessage);
    }
  }

  function errorTextFrom(data, fallback) {
    if (data && typeof data.error === "string" && data.error) return data.error;
    return fallback;
  }

  async function readErrorBody(res) {
    var raw = "";
    try { raw = await res.text(); } catch (error) { return {}; }
    if (!raw) return {};
    try {
      var data = JSON.parse(raw);
      return data && typeof data === "object" ? data : {};
    } catch (error) {
      return {};
    }
  }

  function handleHttpError(statusCode, data, sentMessage) {
    if (statusCode === 410) {
      resetState();
      showWelcome();
      addErrorMessage(EXPIRED_TEXT);
      if (inputEl) {
        restoreInputMessage(sentMessage);
        if (panelOpen) inputEl.focus({ preventScroll: true });
      }
      return;
    }
    if (statusCode === 429) {
      addErrorMessage(RATE_LIMIT_TEXT);
      return;
    }
    if (statusCode === 409 && data && data.code === "turn_limit") {
      var limitText = errorTextFrom(data, "Cette conversation a atteint sa limite. Commencez-en une nouvelle ou utilisez les formulaires.");
      var msg = addAssistantMessage();
      addErrorNote(msg, limitText);
      addCustomAction(msg, "Nouvelle conversation", newConversation);
      addCustomAction(msg, ACTION_LABELS.devis, function () {
        performAction({ type: "devis", label: ACTION_LABELS.devis, fields: {} });
      });
      addCustomAction(msg, ACTION_LABELS.question, function () {
        performAction({ type: "question", label: ACTION_LABELS.question, fields: {} });
      });
      return;
    }
    if (statusCode === 503 || statusCode === 400) {
      addErrorMessage(errorTextFrom(data, NETWORK_TEXT));
      return;
    }
    var fallback = statusCode === 409 ? "Une réponse est en cours." : NETWORK_TEXT;
    addErrorMessage(errorTextFrom(data, fallback));
  }

  async function executeRequest(sentMessage, ctrl) {
    var assistant = null;
    try {
      var res = await fetch(CHAT_URL, apiOptions({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversation_id: conversationId, message: sentMessage }),
        signal: ctrl.signal
      }));
      if (!res.ok) {
        var errData = await readErrorBody(res);
        if (ctrl.signal.aborted) return;
        handleHttpError(res.status, errData, sentMessage);
        return;
      }
      var contentType = (res.headers.get("content-type") || "").toLowerCase();
      if (contentType.indexOf("text/event-stream") !== -1) {
        assistant = addAssistantMessage();
        await consumeSSE(res, assistant, sentMessage);
      } else if (contentType.indexOf("application/json") !== -1) {
        var data;
        try {
          data = await res.json();
        } catch (error) {
          if (ctrl.signal.aborted) return;
          addErrorMessage(NETWORK_TEXT);
          return;
        }
        if (ctrl.signal.aborted) return;
        handleFaqResponse(data);
      } else {
        addErrorMessage(NETWORK_TEXT);
      }
    } catch (error) {
      if (error && error.name === "AbortError") return;
      if (ctrl.signal.aborted) return;
      if (assistant) addErrorNote(assistant, NETWORK_TEXT);
      else addErrorMessage(NETWORK_TEXT);
    } finally {
      if (controller === ctrl) {
        controller = null;
        busy = false;
        updateBusy();
      }
    }
  }

  function sendMessage(text) {
    var message = String(text === undefined || text === null ? "" : text).trim();
    if (!message || busy || !status) return;
    busy = true;
    updateBusy();
    removeSuggestions();
    addUserMessage(message);
    clearInput();
    lastMessage = message;
    var ctrl = new AbortController();
    controller = ctrl;
    executeRequest(message, ctrl);
  }

  function loadStatus() {
    fetch(STATUS_URL, apiOptions({ headers: { Accept: "application/json" }, cache: "no-store" }))
      .then(function (res) {
        if (!res.ok) throw new Error("status");
        return res.json();
      })
      .then(function (data) {
        if (!data || data.enabled !== true) return;
        status = data;
        initialMode = data.mode === "ai" ? "ai" : "faq";
        mode = initialMode;
        maxLength = typeof data.max_message_length === "number" && data.max_message_length > 0
          ? Math.floor(data.max_message_length)
          : 800;
        suggestions = Array.isArray(data.suggestions)
          ? data.suggestions.filter(function (item) {
              return typeof item === "string" && item.trim() !== "";
            })
          : [];
        mobileQuery = window.matchMedia ? window.matchMedia("(max-width: 599px)") : null;
        if (mobileQuery) {
          if (mobileQuery.addEventListener) mobileQuery.addEventListener("change", syncModalState);
          else if (mobileQuery.addListener) mobileQuery.addListener(syncModalState);
        }
        createLauncher();
      })
      .catch(function () { /* assistant stays hidden */ });
  }

  document.addEventListener("keydown", function (event) {
    if (!panelOpen) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closePanel(true);
    }
  });

  var quoteForm = document.getElementById("quote-form");
  if (quoteForm) {
    quoteForm.addEventListener("change", function (event) {
      if (!event.isTrusted) return;
      var target = event.target;
      if (target && target.dataset) target.dataset.chatUserSet = "1";
    });
  }

  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(loadStatus, { timeout: 3000 });
  } else {
    window.setTimeout(loadStatus, 1500);
  }
})();
