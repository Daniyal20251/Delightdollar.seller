/* Delightpk Seller - Order Notifications (Push + Email)
   Kisi bhi page mein <script src="/notifications.js"></script> lagayen. */
(function () {
  const API_BASE = "https://delight-lilac.vercel.app";
  const token = () => localStorage.getItem("token");
  const seller = () => { try { return JSON.parse(localStorage.getItem("seller")) || null; } catch { return null; } };

  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

  function urlBase64ToUint8Array(b64) {
    const pad = "=".repeat((4 - (b64.length % 4)) % 4);
    const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
  }

  async function api(path, opts = {}) {
    const res = await fetch(API_BASE + path, {
      ...opts,
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token(), ...(opts.headers || {}) },
    });
    return res.json();
  }

  async function enable() {
    if (!supported) throw new Error("Is browser mein notifications support nahi. Chrome use karein ya app install karein.");
    if (!token()) throw new Error("Pehle login karein.");
    const perm = await Notification.requestPermission();
    if (perm !== "granted") throw new Error("Notification permission block hai. Browser/phone settings mein allow karein.");

    const reg = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;

    const k = await fetch(API_BASE + "/push/public-key").then((r) => r.json());
    if (!k.success) throw new Error("Server par notifications abhi configure nahi hain.");

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(k.key),
      });
    }
    const out = await api("/push/subscribe", { method: "POST", body: JSON.stringify({ subscription: sub.toJSON() }) });
    if (!out.success) throw new Error(out.message || "Subscribe fail");
    localStorage.setItem("pushEnabled", "1");
    return true;
  }

  async function disable() {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && (await reg.pushManager.getSubscription());
    if (sub) {
      await api("/push/unsubscribe", { method: "POST", body: JSON.stringify({ endpoint: sub.endpoint }) });
      await sub.unsubscribe();
    }
    localStorage.removeItem("pushEnabled");
  }

  // ---- Chota UI card (settings jaisa) ----
  function injectStyles() {
    if (document.getElementById("dpk-notif-css")) return;
    const s = document.createElement("style");
    s.id = "dpk-notif-css";
    s.textContent = `
    .dpk-n{position:fixed;left:12px;right:12px;bottom:72px;z-index:9999;max-width:460px;margin:auto;background:#fff;color:#222;border-radius:16px;box-shadow:0 10px 40px rgba(0,0,0,.25);padding:16px;font-family:Poppins,system-ui,sans-serif;animation:dpkUp .35s ease}
    [data-theme="dark"] .dpk-n{background:#1e1e3a;color:#eee}
    @keyframes dpkUp{from{transform:translateY(30px);opacity:0}to{transform:none;opacity:1}}
    .dpk-n h4{margin:0 0 4px;font-size:15px}.dpk-n p{margin:0 0 12px;font-size:12.5px;opacity:.75;line-height:1.5}
    .dpk-n input{width:100%;padding:10px 12px;border:1px solid #ddd;border-radius:10px;font-size:14px;margin-bottom:10px;background:transparent;color:inherit}
    .dpk-n .row{display:flex;gap:8px}.dpk-n button{flex:1;border:0;border-radius:10px;padding:11px;font-weight:600;font-size:14px;cursor:pointer}
    .dpk-n .go{background:#ff6b00;color:#fff}.dpk-n .no{background:rgba(128,128,128,.15);color:inherit}
    .dpk-n .msg{margin-top:8px;font-size:12px;min-height:14px}
    `;
    document.head.appendChild(s);
  }

  function showPrompt(force) {
    if (!supported || !token() || document.querySelector(".dpk-n")) return;
    const already = Notification.permission === "granted" && localStorage.getItem("pushEnabled");
    if (!force && (already || localStorage.getItem("pushDismissed") || Notification.permission === "denied")) return;
    injectStyles();
    const s = seller() || {};
    const box = document.createElement("div");
    box.className = "dpk-n";
    box.innerHTML = `
      <h4>🔔 Naye order ka alert payen</h4>
      <p>Order aate hi aapke phone ki notification bar mein alert aayega, app band ho tab bhi.</p>
      <input type="email" id="dpkEmail" placeholder="Email (optional) - order ki email bhi milegi" value="${s.email || ""}">
      <div class="row"><button class="no" id="dpkNo">Baad mein</button><button class="go" id="dpkGo">Alerts Chalu Karein</button></div>
      <div class="msg" id="dpkMsg"></div>`;
    document.body.appendChild(box);
    const msg = (t, ok) => { const m = box.querySelector("#dpkMsg"); m.textContent = t; m.style.color = ok ? "#16a34a" : "#dc2626"; };
    box.querySelector("#dpkNo").onclick = () => { localStorage.setItem("pushDismissed", "1"); box.remove(); };
    box.querySelector("#dpkGo").onclick = async () => {
      const btn = box.querySelector("#dpkGo"); btn.disabled = true; btn.textContent = "Please wait...";
      try {
        const email = box.querySelector("#dpkEmail").value.trim();
        await enable();
        if (email) {
          const r = await api("/seller/notification-email", { method: "PUT", body: JSON.stringify({ email }) });
          if (!r.success) throw new Error(r.message);
          const cur = seller() || {}; cur.email = email; localStorage.setItem("seller", JSON.stringify(cur));
        }
        await api("/push/test", { method: "POST" });
        msg("✅ Ho gaya! Test notification bhej di hai.", true);
        setTimeout(() => box.remove(), 2200);
      } catch (e) {
        msg(e.message, false); btn.disabled = false; btn.textContent = "Dobara Try Karein";
      }
    };
  }

  window.DPKNotify = { enable, disable, showPrompt, supported };

  // Page load par: pehle se allowed ho to chupke se subscription refresh karo, warna prompt dikhao
  window.addEventListener("load", () => {
    if (!supported || !token()) return;
    if (Notification.permission === "granted" && localStorage.getItem("pushEnabled")) {
      enable().catch(() => {});
    } else {
      setTimeout(() => showPrompt(false), 2500);
    }
  });
})();
