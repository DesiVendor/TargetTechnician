(function () {
  "use strict";

  var DATA = window.TT_DATA;
  var I18N = window.TT_I18N;
  var shops = DATA.shops;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var state = {
    lang: pickLang(),
    selected: null,
    distances: null, // { shopId: km }
    closest: null,
    user: null,
  };

  // ---------- analytics (Google Tag Manager dataLayer) ----------
  // Events carry no personal details: only shop, device, issue and request type.
  function track(event, params) {
    window.dataLayer = window.dataLayer || [];
    var o = { event: event };
    if (params) Object.keys(params).forEach(function (k) { o[k] = params[k]; });
    window.dataLayer.push(o);                                 // for Tag Manager triggers
    if (typeof window.gtag === "function") window.gtag("event", event, params || {}); // straight to GA4
  }

  // ---------- helpers ----------
  function $(sel, root) { return (root || document).querySelector(sel); }
  function el(tag, attrs, html) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (html != null) n.innerHTML = html;
    return n;
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function t(key, vars) {
    var s = (I18N[state.lang] && I18N[state.lang][key]) || I18N.en[key] || key;
    if (vars) Object.keys(vars).forEach(function (k) { s = s.split("{" + k + "}").join(vars[k]); });
    return s;
  }
  function pickLang() {
    try { var saved = localStorage.getItem("tt-lang"); if (saved) return saved; } catch (e) {}
    return (navigator.language || "en").toLowerCase().indexOf("fr") === 0 ? "fr" : "en";
  }
  function shopById(id) { return shops.filter(function (s) { return s.id === id; })[0]; }
  function directionsUrl(s) {
    return "https://www.google.com/maps/dir/?api=1&destination=" +
      encodeURIComponent(s.street + ", " + s.city);
  }
  function km(a, b) {
    var R = 6371, toRad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * toRad, dLng = (b.lng - a.lng) * toRad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function fmtKm(v) { return v < 10 ? v.toFixed(1).replace(".", state.lang === "fr" ? "," : ".") : String(Math.round(v)); }
  function stars(r) {
    return '<span class="stars" aria-hidden="true">★</span> ' + r.toFixed(1).replace(".", state.lang === "fr" ? "," : ".");
  }

  // ---------- map ----------
  var MONTREAL = [45.5017, -73.5673];
  var map = L.map("map", {
    zoomControl: false,
    scrollWheelZoom: false, // page scroll stays predictable; pinch/buttons still zoom
    attributionControl: true,
  });
  L.control.zoom({ position: "bottomright" }).addTo(map);
  // Map tiles. CARTO now requires a key: with CARTO_API_KEY set in Vercel,
  // /api/config returns it and CARTO Voyager tiles are used. Without a key
  // (local runs, previews without the variable) the map falls back to
  // OpenStreetMap's standard tiles so it is never blank or watermarked.
  var OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
  function addTiles(cartoKey) {
    var layer = cartoKey
      ? L.tileLayer("https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=" + encodeURIComponent(cartoKey), {
          maxZoom: 19, attribution: OSM_ATTR + ' &copy; <a href="https://carto.com/attributions">CARTO</a>',
        })
      : L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: OSM_ATTR });
    // If CARTO refuses the key (wrong key or domain not allowed), switch to OSM.
    var failures = 0;
    layer.on("tileerror", function () {
      if (cartoKey && ++failures === 4) { map.removeLayer(layer); addTiles(null); }
    });
    layer.addTo(map);
  }
  fetch("/api/config", { headers: { Accept: "application/json" } })
    .then(function (r) { return r.ok ? r.json() : {}; })
    .catch(function () { return {}; })
    .then(function (cfg) { addTiles(cfg && cfg.cartoKey); });
  // Let wheel-zoom work once the person has clicked into the map.
  map.on("focus click", function () { map.scrollWheelZoom.enable(); });
  map.on("blur", function () { map.scrollWheelZoom.disable(); });

  // A quiet label for downtown Montréal, for orientation.
  L.marker(MONTREAL, {
    interactive: false, keyboard: false,
    icon: L.divIcon({ className: "city-label", html: "<span>Montréal</span>", iconSize: null }),
  }).addTo(map);

  var allBounds = L.latLngBounds(shops.map(function (s) { return [s.lat, s.lng]; }).concat([MONTREAL]));
  function showAll() {
    map.closePopup();
    map.flyToBounds(allBounds, { padding: [48, 48], duration: reduceMotion ? 0 : 0.8, animate: !reduceMotion });
    setSelected(null);
  }
  map.fitBounds(allBounds, { padding: [48, 48] });

  var markers = {};
  shops.forEach(function (s) {
    var m = L.marker([s.lat, s.lng], {
      title: "Target Technician " + s.name,
      alt: "Target Technician " + s.name,
      riseOnHover: true,
      icon: pinIcon(s, false),
    }).addTo(map);
    m.on("click", function () { select(s.id, { from: "map" }); });
    m.on("keypress", function (e) { if (e.originalEvent.key === "Enter") select(s.id, { from: "map" }); });
    markers[s.id] = m;
  });

  function pinIcon(s, active) {
    return L.divIcon({
      className: "pin" + (s.labelSide === "left" ? " pin--left" : "") + (active ? " pin--active" : "") + (state.closest === s.id ? " pin--closest" : ""),
      html: '<span class="pin__dot"></span><span class="pin__label">' + esc(s.name) + "</span>",
      iconSize: [22, 22],
      iconAnchor: [11, 11],
      popupAnchor: [0, -14],
    });
  }

  var userMarker = null;
  function showUser(lat, lng) {
    if (userMarker) map.removeLayer(userMarker);
    userMarker = L.marker([lat, lng], {
      interactive: false, keyboard: false,
      icon: L.divIcon({ className: "you", html: '<span class="you__dot"></span>', iconSize: [18, 18], iconAnchor: [9, 9] }),
    }).addTo(map);
  }

  function popupHtml(s) {
    var d = state.distances ? '<span class="popup__dist">' + t("shop.away", { km: fmtKm(state.distances[s.id]) }) + "</span>" : "";
    return '<div class="popup">' +
      "<strong>Target Technician " + esc(s.name) + "</strong>" + d +
      "<p>" + esc(s.street) + "<br>" + esc(s.city) + "</p>" +
      '<p class="popup__meta">' + stars(s.rating) + " · " + t("shop.reviews", { n: s.reviews }) + "</p>" +
      '<div class="popup__actions">' +
      '<a class="btn btn--small btn--primary" href="#request" data-book="' + s.id + '">' + t("shop.book") + "</a>" +
      '<a class="btn btn--small btn--ghost" href="tel:' + s.phone + '">' + t("shop.call") + "</a>" +
      "</div></div>";
  }

  var isNarrow = window.matchMedia("(max-width: 899px)");
  function openPopup(s, force) {
    markers[s.id].bindPopup(popupHtml(s), { closeButton: true, autoPan: true, maxWidth: 280 });
    if (force || !isNarrow.matches) markers[s.id].openPopup();
  }

  // ---------- shop list ----------
  function renderList() {
    var list = $("#shopList");
    list.innerHTML = "";
    var order = shops.slice();
    if (state.distances) order.sort(function (a, b) { return state.distances[a.id] - state.distances[b.id]; });

    order.forEach(function (s) {
      var isSel = state.selected === s.id;
      var isClosest = state.closest === s.id;
      var li = el("li", { class: "shop" + (isSel ? " shop--open" : "") + (isClosest ? " shop--closest" : "") });
      var dist = state.distances ? '<span class="shop__dist">' + t("shop.away", { km: fmtKm(state.distances[s.id]) }) + "</span>" : "";
      var badge = isClosest ? '<span class="badge">' + t("shop.closest") + "</span>" : "";
      var svc = s.services.map(function (k) { return "<li>" + t("svc." + k) + "</li>"; }).join("");

      li.innerHTML =
        '<button type="button" class="shop__head" aria-expanded="' + isSel + '" aria-controls="shop-' + s.id + '">' +
          '<span class="shop__title">' + esc(s.name) + badge + "</span>" +
          '<span class="shop__addr">' + esc(s.street) + ", " + esc(s.city.split(",")[0]) + "</span>" +
          '<span class="shop__meta">' + stars(s.rating) + ' <span class="muted">(' + s.reviews + ")</span>" + dist + "</span>" +
          '<svg class="shop__chev" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
        "</button>" +
        '<div class="shop__body" id="shop-' + s.id + '"' + (isSel ? "" : " hidden") + ">" +
          '<p class="shop__full">' + esc(s.street) + "<br>" + esc(s.city) + "<br>" +
            '<a href="tel:' + s.phone + '">' + s.phoneDisplay + "</a></p>" +
          '<p class="shop__svc-title">' + t("shop.services") + "</p>" +
          '<ul class="shop__svc">' + svc + "</ul>" +
          '<div class="shop__actions">' +
            '<a class="btn btn--primary btn--small" href="#request" data-book="' + s.id + '">' + t("shop.book") + "</a>" +
            '<a class="btn btn--ghost btn--small" href="tel:' + s.phone + '">' + t("shop.call") + "</a>" +
            '<a class="btn btn--ghost btn--small" href="' + directionsUrl(s) + '" target="_blank" rel="noopener">' + t("shop.directions") + "</a>" +
          "</div>" +
        "</div>";

      $(".shop__head", li).addEventListener("click", function () {
        if (state.selected === s.id) showAll(); else select(s.id, { from: "list" });
      });
      list.appendChild(li);
    });
  }

  function setSelected(id) {
    state.selected = id;
    shops.forEach(function (s) { markers[s.id].setIcon(pinIcon(s, s.id === id)); });
    renderList();
    $("#mapReset").hidden = !id && !state.user;
  }

  function select(id, opts) {
    var s = shopById(id);
    track("shop_select", { shop: id, source: (opts && opts.from) || "list" });
    setSelected(id);
    var target = [s.lat, s.lng];
    map.flyTo(target, 15, { duration: reduceMotion ? 0 : 1.1, animate: !reduceMotion });
    map.once("moveend", function () { openPopup(s, opts && opts.from === "map"); });
    if (opts && opts.from === "map") {
      var head = document.querySelector('[aria-controls="shop-' + id + '"]');
      if (head && !isNarrow.matches) head.focus({ preventScroll: true });
    }
  }

  // Calls and directions: whichever link on the page is used.
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a) return;
    var href = a.getAttribute("href");
    var num = href.indexOf("tel:") === 0 ? href.slice(4) : null;
    var shop = num && shops.filter(function (x) { return x.phone === num; })[0];
    if (num) track("click_to_call", { shop: shop ? shop.id : "unknown" });
    else if (href.indexOf("google.com/maps/dir") > -1) track("get_directions", { shop: state.selected || "unknown" });
  });

  // "Request repair here" links anywhere on the page preselect the shop.
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("[data-book]");
    if (!a) return;
    $("#shop").value = a.getAttribute("data-book");
    updateShopHint();
    setTimeout(function () { $("#brand").focus({ preventScroll: true }); }, reduceMotion ? 0 : 500);
  });

  $("#mapReset").addEventListener("click", showAll);

  // ---------- nearest shop ----------
  var status = $("#finderStatus");
  function setStatus(msg, isError) {
    status.textContent = msg || "";
    status.classList.toggle("is-error", !!isError);
  }

  function useLocation(lat, lng) {
    state.user = { lat: lat, lng: lng };
    state.distances = {};
    shops.forEach(function (s) { state.distances[s.id] = km(state.user, s); });
    state.closest = shops.slice().sort(function (a, b) { return state.distances[a.id] - state.distances[b.id]; })[0].id;
    var c = shopById(state.closest);
    track("find_nearest_shop", { shop: c.id, distance_km: Math.round(state.distances[c.id]) });
    showUser(lat, lng);
    setStatus(t("finder.result", { shop: c.name, km: fmtKm(state.distances[c.id]) }));
    setSelected(c.id);
    map.flyToBounds(L.latLngBounds([[lat, lng], [c.lat, c.lng]]), {
      padding: [70, 70], maxZoom: 14, duration: reduceMotion ? 0 : 1.1, animate: !reduceMotion,
    });
    map.once("moveend", function () { openPopup(c); });
    $("#shop").value = c.id;
    buildShopSelect();
    updateShopHint();
  }

  $("#locateBtn").addEventListener("click", function () {
    if (!navigator.geolocation) { setStatus(t("finder.denied"), true); $("#addressInput").focus(); return; }
    setStatus(t("finder.locating"));
    navigator.geolocation.getCurrentPosition(
      function (pos) { useLocation(pos.coords.latitude, pos.coords.longitude); },
      function () { setStatus(t("finder.denied"), true); $("#addressInput").focus(); },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
    );
  });

  $("#finder").addEventListener("submit", function (e) {
    e.preventDefault();
    var q = $("#addressInput").value.trim();
    if (!q) { $("#addressInput").focus(); return; }
    setStatus(t("finder.searching"));
    geocode(q).then(function (p) {
      if (p) useLocation(p.lat, p.lng); else setStatus(t("finder.notFound"), true);
    }).catch(function () { setStatus(t("finder.notFound"), true); });
  });

  // OpenStreetMap's free geocoder, limited to Québec around Montréal.
  function geocode(q) {
    var url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=ca" +
      "&viewbox=-75.0,46.0,-72.8,44.9&bounded=0&accept-language=" + state.lang +
      "&q=" + encodeURIComponent(/qc|québec|quebec/i.test(q) ? q : q + ", QC");
    return fetch(url, { headers: { Accept: "application/json" } })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) {
        return rows && rows[0] ? { lat: parseFloat(rows[0].lat), lng: parseFloat(rows[0].lon) } : null;
      });
  }

  // ---------- form ----------
  var ISSUES = ["screen", "battery", "port", "backglass", "water", "data", "other"];

  function buildShopSelect() {
    var sel = $("#shop"), cur = sel.value;
    sel.innerHTML = "";
    var order = shops.slice();
    if (state.distances) order.sort(function (a, b) { return state.distances[a.id] - state.distances[b.id]; });
    order.forEach(function (s) {
      var label = s.name + " · " + s.street;
      if (state.distances) label += " (" + t("shop.away", { km: fmtKm(state.distances[s.id]) }) + ")";
      sel.appendChild(el("option", { value: s.id }, esc(label)));
    });
    if (cur) sel.value = cur;
  }
  function updateShopHint() {
    var s = shopById($("#shop").value);
    $("#shopHint").innerHTML = s
      ? (state.closest === s.id ? '<span class="badge">' + t("form.nearest") + "</span> " : "") +
        esc(s.city) + ' · <a href="tel:' + s.phone + '">' + s.phoneDisplay + "</a>"
      : "";
  }
  $("#shop").addEventListener("change", updateShopHint);

  function buildIssues() {
    var box = $("#issueChips");
    var checked = Array.prototype.map.call(box.querySelectorAll("input:checked"), function (i) { return i.value; });
    box.innerHTML = "";
    ISSUES.forEach(function (k) {
      var lab = el("label", { class: "chip" });
      lab.innerHTML = '<input type="checkbox" name="issue" value="' + k + '"' + (checked.indexOf(k) > -1 ? " checked" : "") +
        "><span>" + t("svc." + k) + "</span>";
      box.appendChild(lab);
    });
  }

  var form = $("#repairForm");

  // ----- inquiry vs appointment -----
  function isAppt() { return form.type.value === "appointment"; }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function isoDate(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function buildTimes() {
    var sel = $("#apptTime"), cur = sel.value;
    sel.innerHTML = '<option value="">' + esc(t("form.pickTime")) + "</option>";
    for (var m = 10 * 60; m <= 17 * 60; m += 30) {
      var v = pad(Math.floor(m / 60)) + ":" + pad(m % 60);
      sel.appendChild(el("option", { value: v }, fmtTime(v)));
    }
    sel.value = cur;
  }
  function fmtTime(v) {
    var h = +v.slice(0, 2), mm = v.slice(3);
    if (state.lang === "fr") return h + " h " + mm;
    return (h % 12 || 12) + ":" + mm + (h < 12 ? " AM" : " PM");
  }
  function fmtWhen(dateStr, timeStr, lang) {
    var p = dateStr.split("-"), d = new Date(+p[0], +p[1] - 1, +p[2]);
    var day = d.toLocaleDateString(lang === "fr" ? "fr-CA" : "en-CA", { weekday: "long", month: "long", day: "numeric" });
    var saved = state.lang; state.lang = lang; var tm = fmtTime(timeStr); state.lang = saved;
    return day + (lang === "fr" ? " à " : " at ") + tm;
  }
  function updateType() {
    var appt = isAppt();
    $("#apptFields").hidden = !appt;
    $("#typeHint").textContent = t(appt ? "type.appointmentHint" : "type.inquiryHint");
    $("#shopLabel").textContent = t(appt ? "form.shopAppt" : "form.shop");
    $("#submitBtn").textContent = t(appt ? "form.submitAppt" : "form.submit");
    $("#apptDate").required = appt;
    $("#apptTime").required = appt;
  }
  (function initDate() {
    var today = new Date(), max = new Date();
    max.setDate(max.getDate() + 60);
    $("#apptDate").min = isoDate(today);
    $("#apptDate").max = isoDate(max);
  })();
  Array.prototype.forEach.call(form.querySelectorAll('input[name="type"]'), function (r) {
    r.addEventListener("change", updateType);
  });

  // Clear an error mark as soon as the field is changed.
  form.addEventListener("input", function (e) { if (e.target.getAttribute("aria-invalid") === "true") e.target.setAttribute("aria-invalid", "false"); });
  form.addEventListener("change", function (e) { if (e.target.getAttribute("aria-invalid") === "true") e.target.setAttribute("aria-invalid", "false"); });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var err = $("#formError");
    err.textContent = "";
    var missing = [];
    ["brand", "model", "name", "phone"].forEach(function (id) {
      var input = $("#" + id);
      var bad = !input.value.trim() || (id === "phone" && input.value.replace(/\D/g, "").length < 10);
      input.setAttribute("aria-invalid", bad ? "true" : "false");
      if (bad) missing.push(document.querySelector('label[for="' + id + '"]').textContent.toLowerCase());
    });
    var email = $("#email");
    if (email.value && !email.checkValidity()) { email.setAttribute("aria-invalid", "true"); missing.push(t("form.email").toLowerCase()); }
    var appt = isAppt();
    var dateIn = $("#apptDate"), timeIn = $("#apptTime");
    [dateIn, timeIn].forEach(function (i) { i.setAttribute("aria-invalid", "false"); });
    if (appt) {
      var badDate = !dateIn.value || dateIn.value < dateIn.min || dateIn.value > dateIn.max;
      if (badDate) { dateIn.setAttribute("aria-invalid", "true"); missing.unshift(t("form.pickDate")); }
      if (!timeIn.value) { timeIn.setAttribute("aria-invalid", "true"); missing.splice(badDate ? 1 : 0, 0, t("form.pickSlot")); }
    }
    var issues = Array.prototype.map.call(form.querySelectorAll('input[name="issue"]:checked'), function (i) { return i.value; });
    if (!issues.length) missing.push(t("form.pickIssue"));
    if (missing.length) {
      err.textContent = t("form.missing", { fields: missing.join(", ") });
      var firstBad = form.querySelector('[aria-invalid="true"]');
      (firstBad || form.querySelector('input[name="issue"]')).focus();
      return;
    }

    var s = shopById($("#shop").value);
    var payload = {
      type: appt ? "appointment" : "inquiry",
      apptDate: appt ? dateIn.value : "",
      apptTime: appt ? timeIn.value : "",
      apptLabel: appt ? fmtWhen(dateIn.value, timeIn.value, "en") : "",
      shop: s.id,
      device: form.device.value,
      brand: $("#brand").value.trim(),
      model: $("#model").value.trim(),
      issues: issues.map(function (k) { return I18N.en["svc." + k]; }),
      details: $("#details").value.trim(),
      name: $("#name").value.trim(),
      phone: $("#phone").value.trim(),
      email: email.value.trim(),
      company: form.company.value, // spam trap
      lang: state.lang,
    };

    var btn = $("#submitBtn");
    btn.disabled = true;
    btn.textContent = t("form.sending");

    fetch("/api/repair-request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
      .then(function (r) { if (!r.ok) throw new Error("status " + r.status); return r.json(); })
      .then(function () { done(s, payload, "sent"); })
      .catch(function () { openMail(s, payload); done(s, payload, "mail"); })
      .then(function () { btn.disabled = false; updateType(); });
  });

  // Fallback while no email service is set up: prefill the customer's own email app.
  function openMail(s, p) {
    var appt = p.type === "appointment";
    var body = [
      appt ? "APPOINTMENT REQUEST: " + p.apptLabel : "REPAIR INQUIRY",
      "Shop: " + s.name + " (" + s.street + ")",
      "Device: " + p.device + " · " + p.brand + " " + p.model,
      "Issue: " + p.issues.join(", "),
      p.details ? "Details: " + p.details : "",
      "",
      "Name: " + p.name,
      "Phone: " + p.phone,
      p.email ? "Email: " + p.email : "",
    ].filter(function (l, i) { return l || i === 5; }).join("\n");
    var subject = (appt ? "Appointment request, " + p.apptLabel + ": " : "Repair inquiry: ") +
      p.brand + " " + p.model + " (" + s.name + ")";
    window.location.href = "mailto:" + DATA.brand.email + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
  }

  function done(s, p, how) {
    track(p.type === "appointment" ? "appointment_request" : "repair_inquiry", {
      shop: s.id, device: p.device, issues: p.issues.join(", "), delivery: how === "sent" ? "email_sent" : "email_app",
    });
    form.hidden = true;
    var box = $("#formSuccess");
    var appt = p.type === "appointment";
    var first = p.name.split(" ")[0];
    $("#formSuccess h3").textContent = t(appt ? "success.apptTitle" : "success.title");
    $("#successText").textContent = how !== "sent"
      ? t("success.mail", { shop: s.name })
      : appt
        ? t("success.apptSent", { name: first, shop: s.name, when: fmtWhen(p.apptDate, p.apptTime, state.lang), phone: p.phone })
        : t("success.sent", { name: first, shop: s.name, phone: p.phone });
    var call = $("#successCall");
    call.href = "tel:" + s.phone;
    call.textContent = t("success.call", { shop: s.name, phone: s.phoneDisplay });
    box.hidden = false;
    box.focus();
  }

  // ---------- intro: trust row and what we fix ----------
  var FIX_ICONS = {
    screen: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M9 7l3 4-2 2 4 4"/>',
    battery: '<rect x="3" y="7" width="16" height="10" rx="2"/><path d="M21 10.5v3M7 12h6"/>',
    port: '<path d="M8 3v5M16 3v5M6 8h12v4a6 6 0 0 1-12 0V8zM12 18v3"/>',
    backglass: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><circle cx="10" cy="7" r="1.5"/><path d="M14 13l-3 5"/>',
    data: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
    laptop: '<rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M2.5 19h19"/>',
  };
  function renderIntro() {
    var ratings = shops.map(function (s) { return s.rating; });
    var total = shops.reduce(function (n, s) { return n + s.reviews; }, 0);
    var dec = function (v) { return v.toFixed(1).replace(".", state.lang === "fr" ? "," : "."); };
    $("#trust").innerHTML = [
      t("trust.rating", { min: dec(Math.min.apply(null, ratings)), max: dec(Math.max.apply(null, ratings)) }),
      t("trust.reviews", { n: total }),
      t("trust.shops"),
      t("trust.sameday"),
    ].map(function (h) { return "<li>" + h + "</li>"; }).join("");
    $("#fixes").innerHTML = Object.keys(FIX_ICONS).map(function (k) {
      return '<li><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        FIX_ICONS[k] + "</svg>" + t("fix." + k) + "</li>";
    }).join("");
  }

  // ---------- reviews & footer ----------
  function renderReviews() {
    var total = shops.reduce(function (n, s) { return n + s.reviews; }, 0);
    $("#reviewsLead").textContent = t("reviews.lead", { total: total });
    var grid = $("#reviewGrid");
    grid.innerHTML = "";
    DATA.reviews.forEach(function (r) {
      var s = shopById(r.shop);
      var fig = el("figure", { class: "review card" });
      fig.innerHTML = '<div class="review__stars" aria-hidden="true">★★★★★</div>' +
        "<blockquote><p>" + esc(r.text) + "</p></blockquote>" +
        "<figcaption><strong>" + esc(r.author) + "</strong><span>" + esc(s.name) + " · " + esc(r.source) + "</span></figcaption>";
      grid.appendChild(fig);
    });
  }

  function renderFooter() {
    var ul = $("#footerShops");
    ul.innerHTML = "";
    shops.forEach(function (s) {
      ul.appendChild(el("li", null,
        "<strong>" + esc(s.name) + "</strong><br>" + esc(s.street) + "<br>" + esc(s.city) +
        '<br><a href="tel:' + s.phone + '">' + s.phoneDisplay + "</a>"));
    });
    var mail = $("#footerEmail");
    mail.href = "mailto:" + DATA.brand.email;
    mail.textContent = DATA.brand.email;
    $("#fbLink").href = DATA.brand.facebook;
    $("#igLink").href = DATA.brand.instagram;
    $("#year").textContent = new Date().getFullYear();
  }

  // ---------- language ----------
  function applyLang() {
    document.documentElement.lang = state.lang;
    document.querySelectorAll("[data-i18n]").forEach(function (n) { n.textContent = t(n.getAttribute("data-i18n")); });
    document.querySelectorAll("[data-i18n-placeholder]").forEach(function (n) { n.placeholder = t(n.getAttribute("data-i18n-placeholder")); });
    var other = state.lang === "fr" ? "en" : "fr";
    var btn = $("#langToggle");
    btn.textContent = other.toUpperCase();
    btn.setAttribute("lang", other);
    btn.setAttribute("aria-label", t("lang.switch"));
    renderList();
    buildShopSelect();
    updateShopHint();
    buildIssues();
    buildTimes();
    updateType();
    renderReviews();
    renderIntro();
    if (state.user) {
      var c = shopById(state.closest);
      setStatus(t("finder.result", { shop: c.name, km: fmtKm(state.distances[c.id]) }));
    }
    if (state.selected) markers[state.selected].setPopupContent && markers[state.selected].getPopup() &&
      markers[state.selected].setPopupContent(popupHtml(shopById(state.selected)));
  }
  $("#langToggle").addEventListener("click", function () {
    state.lang = state.lang === "fr" ? "en" : "fr";
    try { localStorage.setItem("tt-lang", state.lang); } catch (e) {}
    applyLang();
  });

  // ---------- consent ----------
  function setConsent(granted) {
    try { localStorage.setItem("tt-consent", granted ? "granted" : "denied"); } catch (e) {}
    if (typeof window.gtag === "function") window.gtag("consent", "update", { analytics_storage: granted ? "granted" : "denied" });
    $("#consent").hidden = true;
  }
  $("#consentYes").addEventListener("click", function () { setConsent(true); });
  $("#consentNo").addEventListener("click", function () { setConsent(false); });
  $("#consentOpen").addEventListener("click", function () { $("#consent").hidden = false; $("#consentYes").focus(); });
  (function () {
    var saved = null;
    try { saved = localStorage.getItem("tt-consent"); } catch (e) {}
    if (!saved) $("#consent").hidden = false;
  })();

  // ---------- start ----------
  renderFooter();
  applyLang();
  $("#mapReset").hidden = true;
})();
