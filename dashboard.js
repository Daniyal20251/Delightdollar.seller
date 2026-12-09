/* dashboard.js - Delight Seller dashboard: view routing, summary stats, premium gates */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var statsTimer = null;

  function getSellerSafe() {
    try { var s = JSON.parse(localStorage.getItem("seller") || "null"); return s && s.phone ? s : null; } catch (e) { return null; }
  }
  function premiumActive() {
    var p = (typeof sellerPlan !== "undefined") ? sellerPlan : null;
    return !!(p && (p.plan === "premium" || p.plan === "yearly") && !p.isExpired);
  }

  /* ---------- views: #home (dashboard) / #settings ---------- */
  function route() {
    var settings = location.hash === "#settings";
    $("viewHome").hidden = settings;
    $("viewSettings").hidden = !settings;
    document.body.dataset.view = settings ? "settings" : "home";
    document.title = (settings ? "Settings" : "Dashboard") + " - Delight Seller";
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);

  /* ---------- hero ---------- */
  function greeting() {
    var h = new Date().getHours();
    return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  }
  function renderHero() {
    var s = getSellerSafe();
    var input = $("storeName");
    var name = (input && input.value.trim()) || (s && s.name) || "Your store";
    $("homeStoreName").textContent = name;
    $("homeGreeting").textContent = greeting() + (s && s.name ? ", " + String(s.name).split(" ")[0] : "");
    var img = $("profile-img"), av = $("homeAvatar");
    if (img && img.getAttribute("src") && img.style.display !== "none") {
      av.innerHTML = ""; var i = document.createElement("img"); i.alt = ""; i.src = img.src; av.appendChild(i);
    } else {
      av.textContent = name.trim().charAt(0).toUpperCase() || "D";
    }
  }

  /* ---------- premium gates ---------- */
  function applyLocks() {
    var on = premiumActive();
    document.querySelectorAll(".tile[data-premium]").forEach(function (t) { t.classList.toggle("locked", !on); });
  }
  window.tileGate = function (e, el) {
    if (premiumActive()) return true;
    e.preventDefault();
    if (typeof showToast === "function") showToast("Premium feature", "Upgrade to Premium to use this feature.", "fa-lock");
    setTimeout(function () { location.href = "subscription.html"; }, 1200);
    return false;
  };

  /* ---------- summary stats ---------- */
  function setNum(id, v, hot) { var el = $(id); if (el) el.textContent = (v === null || v === undefined) ? "-" : String(v); }
  function setBadge(id, n) { var el = $(id); if (!el) return; el.textContent = n > 99 ? "99+" : n; el.classList.toggle("on", n > 0); }
  function hiddenThreadIds(phone) {
    try { return JSON.parse(localStorage.getItem("hiddenThreads_" + phone) || "{}"); } catch (e) { return {}; }
  }
  function getJSON(url) {
    var c = new AbortController(); var t = setTimeout(function () { c.abort(); }, 9000);
    return fetch(url, { signal: c.signal }).then(function (r) { clearTimeout(t); return r.json(); });
  }
  function loadStats() {
    var s = getSellerSafe(); if (!s) return;
    getJSON(API_BASE + "/seller-orders/" + s.phone).then(function (orders) {
      if (!Array.isArray(orders)) return;
      var pending = orders.filter(function (o) { return o.status === "Pending"; }).length;
      setNum("statPending", pending); setNum("statOrders", orders.length); setBadge("tileOrderBadge", pending);
    }).catch(function () {});
    getJSON(API_BASE + "/products/" + s.phone).then(function (d) {
      var list = Array.isArray(d) ? d : (d && d.products) || [];
      setNum("statProducts", list.length);
    }).catch(function () {});
    getJSON(API_BASE + "/seller/chat/" + s.phone).then(function (d) {
      if (!d || !Array.isArray(d.threads)) return;
      var hidden = hiddenThreadIds(s.phone);
      var unread = d.threads.reduce(function (sum, t) {
        var id = String(t.threadId || t._id || t.id || "");
        var at = hidden[id];
        var last = new Date((t.lastMessage && t.lastMessage.createdAt) || 0).getTime();
        if (at && last <= at) return sum;                 // deleted conversation
        return sum + (t.unreadCount || 0);
      }, 0);
      setNum("statChats", unread); setBadge("tileChatBadge", unread);
      if (typeof updateChatBadge === "function") updateChatBadge(unread);   // keep bottom-nav badge identical
    }).catch(function () {});
  }

  window.onDashboardReady = function () {
    var s = getSellerSafe();
    if (s) localStorage.setItem("sellerPhone", s.phone);     // used by the theme name lookup and other pages
    renderHero(); applyLocks(); loadStats();
    clearInterval(statsTimer); statsTimer = setInterval(loadStats, 30000);
  };

  // re-render hero/locks whenever the plan UI updates or the profile is saved
  var _upd = window.updateUIForPlan;
  if (typeof _upd === "function") {
    window.updateUIForPlan = function (p) { _upd(p); applyLocks(); };
  }
  var _save = window.updateProfile;
  if (typeof _save === "function") {
    window.updateProfile = async function () { var r = await _save.apply(this, arguments); renderHero(); return r; };
  }

  /* ---------- email + push notifications (settings) ---------- */
  function setMsg(text, ok) {
    var m = $("notifMsg"); if (!m) return;
    m.textContent = text || ""; m.className = "notif-msg" + (text ? (ok ? " ok" : " err") : "");
  }
  function pushIsOn() {
    return "Notification" in window && Notification.permission === "granted" && !!localStorage.getItem("pushEnabled");
  }
  function renderPush() {
    var t = $("pushToggle"), txt = $("pushStatusText"); if (!t || !txt) return;
    var N = window.DPKNotify;
    if (!N || !N.supported) {
      t.checked = false; t.disabled = true;
      txt.textContent = "Not supported in this browser. Use Chrome or install the app.";
      return;
    }
    if ("Notification" in window && Notification.permission === "denied") {
      t.checked = false; t.disabled = true;
      txt.textContent = "Blocked. Allow notifications in your phone or browser settings.";
      return;
    }
    t.disabled = false; t.checked = pushIsOn();
    txt.textContent = t.checked ? "On - you get an alert as soon as an order arrives" : "Off - turn on to get instant order alerts";
  }
  function initNotifications() {
    var t = $("pushToggle"), email = $("notifEmail"), save = $("notifEmailSave");
    if (!t || !email || !save) return;
    var s = getSellerSafe(); if (s && s.email) email.value = s.email;
    renderPush();
    t.addEventListener("change", function () {
      var want = t.checked; t.disabled = true; setMsg("", true);
      (want ? window.DPKNotify.enable() : window.DPKNotify.disable()).then(function () {
        if (want) localStorage.removeItem("pushDismissed");
        setMsg(want ? "Order alerts turned on." : "Order alerts turned off.", true);
      }).catch(function (e) {
        setMsg(e && e.message ? e.message : "Could not change alerts.", false);
      }).then(function () { renderPush(); });
    });
    save.addEventListener("click", function () {
      var v = email.value.trim();
      if (!v || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { setMsg("Please enter a valid email address.", false); return; }
      var token = localStorage.getItem("token");
      if (!token) { setMsg("Please log in again.", false); return; }
      save.disabled = true; setMsg("", true);
      fetch(API_BASE + "/seller/notification-email", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ email: v })
      }).then(function (r) { return r.json(); }).then(function (r) {
        if (!r || !r.success) throw new Error((r && r.message) || "Could not save email.");
        var cur = getSellerSafe() || {}; cur.email = v; localStorage.setItem("seller", JSON.stringify(cur));
        setMsg("Email saved. Order emails will go to " + v, true);
      }).catch(function (e) { setMsg(e.message || "Could not save email.", false); })
        .then(function () { save.disabled = false; });
    });
  }
  initNotifications();
  document.addEventListener("visibilitychange", function () { if (!document.hidden) loadStats(); });
  route();
})();
