/* Shared helpers — LMU Nurse Anesthesia Program teaching simulators */
(function (global) {
  "use strict";

  // Tiny element builder: h("div", {class:"x", onclick:fn}, child, "text", ...)
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null || v === false) return;
        if (k === "class") el.className = v;
        else if (k === "html") el.innerHTML = v;
        else if (k.slice(0, 2) === "on" && typeof v === "function") el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? "" : v);
      });
    }
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { append(el, x); }); return; }
    el.appendChild(typeof c === "object" ? c : document.createTextNode(String(c)));
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // Vital-signs monitor. spec: [{key, label, unit, cls}]
  function Monitor(root, spec) {
    this.root = root; this.cells = {};
    root.classList.add("monitor");
    var self = this;
    spec.forEach(function (s) {
      var v = h("div", { class: "vv" }, "--");
      var cell = h("div", { class: "vital " + (s.cls || "") },
        h("div", { class: "vl" }, s.label), v, h("div", { class: "vu" }, s.unit || ""));
      self.cells[s.key] = { cell: cell, v: v };
      root.appendChild(cell);
    });
  }
  // values: {hr: 88, bp: "120/70", ...}; alarms: {spo2:true}
  Monitor.prototype.set = function (values, alarms) {
    var self = this; alarms = alarms || {};
    Object.keys(self.cells).forEach(function (k) {
      var c = self.cells[k];
      if (values && values[k] != null) c.v.textContent = values[k];
      c.cell.classList.toggle("alarm", !!alarms[k]);
    });
  };

  function Modal() {
    this.back = h("div", { class: "modal-back" });
    this.box = h("div", { class: "modal", role: "dialog", "aria-modal": "true" });
    this.back.appendChild(this.box);
    var self = this;
    this.back.addEventListener("click", function (e) { if (e.target === self.back) self.close(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") self.close(); });
    document.body.appendChild(this.back);
  }
  Modal.prototype.open = function (content) {
    clear(this.box); append(this.box, content);
    append(this.box, h("div", { style: "margin-top:1rem;text-align:right" },
      h("button", { class: "btn primary", onclick: this.close.bind(this) }, "Close")));
    this.back.classList.add("on");
  };
  Modal.prototype.close = function () { this.back.classList.remove("on"); };

  function callout(kind, title, body, cite) {
    return h("div", { class: "callout " + (kind || "") },
      title ? h("b", null, title + " ") : null,
      typeof body === "string" ? h("span", { html: body }) : body,
      cite ? h("span", { class: "cite" }, cite) : null);
  }

  function fmt(n, d) { return Number(n).toFixed(d == null ? 0 : d); }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

  global.Sims = { h: h, $: $, $all: $all, clear: clear, shuffle: shuffle, Monitor: Monitor, Modal: Modal, callout: callout, fmt: fmt, clamp: clamp };
})(window);
