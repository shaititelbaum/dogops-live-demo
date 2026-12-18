/* ==========================================================================
   DogOps Interactive Live Demo Shim (1 + 3 Hybrid Architecture)
   - Intercepts /api/* calls for zero-friction interactive UX
   - Instant localStorage persistence + real AWS DynamoDB (il-central-1, 7d TTL)
     per-session cloud sync (isolated SESSION#<id> partitions — zero vandalism)
   - Live Open-Meteo weather ($0, no API key) + contextual Hebrew AI Trainer demo
   ========================================================================== */
(() => {
  const ORIGINAL_FETCH = window.fetch.bind(window);
  const API_BASE = ((window.DOGOPS_DEMO_CONFIG && window.DOGOPS_DEMO_CONFIG.apiBaseUrl) || "").replace(/\/$/, "");
  const SHAI_API_BASE = ((window.DOGOPS_DEMO_CONFIG && window.DOGOPS_DEMO_CONFIG.shaiApiBaseUrl) || "").replace(/\/$/, "");
  const STORAGE_KEY = "dogops_demo_state_v1";
  const SESSION_KEY = "dogops_demo_session_id";

  function getOrCreateSessionId() {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get("session");
    if (fromUrl && /^[a-zA-Z0-9_-]{6,48}$/.test(fromUrl)) {
      localStorage.setItem(SESSION_KEY, fromUrl);
      return fromUrl;
    }
    let sid = localStorage.getItem(SESSION_KEY);
    if (!sid || !/^[a-zA-Z0-9_-]{6,48}$/.test(sid)) {
      sid = "dog-" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
      localStorage.setItem(SESSION_KEY, sid);
    }
    return sid;
  }

  const SESSION_ID = getOrCreateSessionId();

  function defaultState() {
    const now = new Date();
    const today = now.toISOString().split("T")[0];
    const yesterday = new Date(now.getTime() - 86400000).toISOString().split("T")[0];
    const nextYear = new Date(now.getTime() + 300 * 86400000).toISOString().split("T")[0];
    const soonDate = new Date(now.getTime() + 21 * 86400000).toISOString().split("T")[0];

    return {
      profile: {
        owner_first_name: "אורח",
        email: "demo@dogops.co",
        auth_provider: "demo",
        name: "לונה",
        breed: "רועה אוסטרלי",
        city: "יבנה",
        dob: "2024-06-15",
        gender: "נקבה",
        status: "מעוקרת",
        weight: "21",
        chip: "982000405123456",
        allergies: "אין ידועות",
        image_url: "",
      },
      todos: [
        {
          id: 101,
          title: "🟢 הליכה רגועה ברצועה רפויה 25 דקות בפארק",
          priority: null,
          due_date: null,
          location: "פארק הנחל, יבנה",
          gps_link: null,
          created_at: `${today}T08:15:00Z`,
        },
        {
          id: 102,
          title: "🟢 קריאה אליי (Recall) מהממת מול גירוי של כלבים אחרים",
          priority: null,
          due_date: null,
          location: "גינת הכלבים",
          gps_link: null,
          created_at: `${today}T11:30:00Z`,
        },
        {
          id: 103,
          title: "🔴 משיכה קלה ברצועה כשעבר שליח על אופנוע",
          priority: "בינונית",
          due_date: today,
          location: "רחוב הדרור",
          gps_link: null,
          created_at: `${yesterday}T17:45:00Z`,
        },
        {
          id: 104,
          title: "🟢 תרגול 'הישאר' (Stay) 3 דקות לפני ארוחת ערב",
          priority: null,
          due_date: null,
          location: "בית",
          gps_link: null,
          created_at: `${yesterday}T19:10:00Z`,
        },
      ],
      vaccines: [
        { id: 201, type: "חיסון כלבת", given_date: yesterday, expiry_date: nextYear },
        { id: 202, type: "חיסון משושה", given_date: "2026-01-10", expiry_date: soonDate },
        { id: 203, type: "תולעת הפארק", given_date: today, expiry_date: soonDate },
      ],
      summaries: [
        {
          id: 301,
          date: yesterday,
          is_auto: true,
          text: "יום אילוף מצוין עם לונה! נרשמה הצלחה יפה בתרגול 'הישאר' בבית לצד נקודה לשיפור מול אופנועים בחוץ. מומלץ לחזק קשר עין מראש ממרחק בטוח עם חטיף איכותי.",
        },
      ],
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    const init = defaultState();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(init));
    return init;
  }

  let syncTimer = null;
  function updateSyncBadge(text, color) {
    const el = document.getElementById("dogops-cloud-status");
    if (!el) return;
    el.textContent = text;
    el.style.color = color || "#34d399";
  }

  function saveState(state, syncCloud = true) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    if (!syncCloud || !API_BASE) return;
    updateSyncBadge("☁️ מסנכרן ל-AWS DynamoDB...", "#fbbf24");
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      ORIGINAL_FETCH(`${API_BASE}/session/${SESSION_ID}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state }),
      })
        .then((r) => {
          if (r.ok) updateSyncBadge("☁️ נשמר ב-AWS DynamoDB (il-central-1 · 7d TTL)", "#34d399");
          else updateSyncBadge("💾 נשמר מקומית בדפדפן", "#94a3b8");
        })
        .catch(() => updateSyncBadge("💾 נשמר מקומית בדפדפן", "#94a3b8"));
    }, 350);
  }

  function jsonResp(data, status = 200) {
    return new Response(JSON.stringify(data), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  }

  function buildAiReply(prompt, dogName) {
    const p = (prompt || "").toLowerCase();
    const name = dogName || "הכלב שלך";
    if (p.includes("משיכ") || p.includes("רצועה") || p.includes("הליכה")) {
      return `🐾 טיפ מעולה להליכה עם ${name}:\n1. עצור מיד ברגע שהרצועה נמתחת (אל תמשוך חזרה).\n2. תגמל בחטיף ברגע ש${name} מסתובב אליך ויוצר קשר עין.\n3. התחל לתרגל במקום שקט 5 דקות לפני מעבר לאזורים עם גירויים.\n\n(מצב הדגמה חי — בסביבת ה-EKS המלאה העוזר מחובר ל-Gemini API מאובטח דרך AWS Secrets Manager + ESO.)`;
    }
    if (p.includes("נביח") || p.includes("דלת") || p.includes("אורח")) {
      return `🐾 טיפול בנביחות עם ${name}:\n1. זהה את הטריגר (רעש מחדר המדרגות / חלון) והפחת חשיפה בשלב הראשון.\n2. למד פקודת 'למקום' על מיטה עם חטיף מתמשך (ליק-מאט / קונג) בזמן דפיקה בדלת.\n3. תגמל שקט מיידית — לעולם אל תצעק בחזרה (כלבים מפרשים צעקה כנביחה משותפת).`;
    }
    if (p.includes("נשיכ") || p.includes("גור") || p.includes("צרכי")) {
      return `🐾 עבודה עם גורים / נשכנות (${name}):\n1. החלף תמיד יד בצעצוע לעיסה מתאים (הסטת תשומת לב + חיזוק חיובי).\n2. ודא שעות שינה מספיקות (גורים זקוקים ל-18 שעות שינה — עייפות יתר מגבירה נשכנות!).\n3. בצרכים: הוצאה כל שעתיים + מיד אחרי שינה, משחק ואוכל, עם חיזוק מיידי בחוץ.`;
    }
    return `🐾 היי! בדקתי את הפרופיל של ${name} והיסטוריית האימונים שלכם.\nההמלצה להיום: שמרו על סשנים קצרים של 5–7 דקות עם חיזוק חיובי מיידי (קליקר + חטיף איכותי) והעלו רמת קושי בהדרגה.\n\n💡 שאלו אותי על "משיכות ברצועה", "נביחות בדלת", או "גורים ונשכנות"!\n(Live Demo Mode · $0/mo Static Edge + AWS DynamoDB TTL)`;
  }

  async function fetchLiveWeather(lat, lon) {
    const safeLat = Number(lat) || 31.878;
    const safeLon = Number(lon) || 34.739;
    try {
      const r = await ORIGINAL_FETCH(
        `https://api.open-meteo.com/v1/forecast?latitude=${safeLat}&longitude=${safeLon}&current=temperature_2m,wind_speed_10m,weather_code`
      );
      if (r.ok) {
        const d = await r.json();
        const cur = d.current || {};
        const temp = Math.round(cur.temperature_2m ?? 22);
        const wind = Math.round(cur.wind_speed_10m ?? 12);
        const code = cur.weather_code ?? 0;
        let emoji = "☀️", desc = "בהיר ונעים", tip = "מזג אוויר מושלם לטיול ואילוף בחוץ! אל תשכח מים וחטיפים 🐾";
        if (code >= 61) { emoji = "🌧️"; desc = "גשום"; tip = "יום נהדר לתרגול משמעת ומשחקי הרחה בבית!"; }
        else if (code >= 1 && code <= 3) { emoji = "⛅"; desc = "מעונן חלקית"; tip = "תנאים אידיאליים להליכה ארוכה ותרגול קריאה אליי!"; }
        if (temp >= 28) { emoji = "🥵"; tip = "חם בחוץ! בדוק את חום האספלט עם גב כף היד לפני הטיול וקח מים קרים."; }
        return jsonResp({ emoji, temp, description: desc, wind_speed: wind, tip });
      }
    } catch {}
    return jsonResp({
      emoji: "⛅",
      temp: 22,
      description: "נעים (יבנה / מרכז)",
      wind_speed: 14,
      tip: "תנאים נהדרים לטיול אימון בפארק! 🐾",
    });
  }

  // Intercept /api/* requests seamlessly
  window.fetch = async (input, init = {}) => {
    const urlStr = typeof input === "string" ? input : (input && input.url) || "";
    if (!urlStr.startsWith("/api/") && !urlStr.includes("/api/")) {
      return ORIGINAL_FETCH(input, init);
    }

    const parsed = new URL(urlStr, window.location.origin);
    const path = parsed.pathname;
    const method = (init.method || "GET").toUpperCase();
    const state = loadState();

    // Auth / Account endpoints (auto-succeed cleanly in Demo Mode)
    if (path === "/api/login" || path === "/api/register" || path === "/api/auth/google") {
      return jsonResp({ access_token: `demo-jwt-${SESSION_ID}`, status: "ok" });
    }
    if (path === "/api/check_email") {
      return jsonResp({ exists: false, available: true });
    }
    if (path.startsWith("/api/forgot-password") || path.startsWith("/api/reset-password") || path.startsWith("/api/account")) {
      return jsonResp({ message: "פעולה בוצעה בהצלחה במצב הדגמה 🐾" });
    }

    // Profile
    if (path === "/api/profile") {
      if (method === "GET") return jsonResp(state.profile);
      if (method === "PUT" || method === "POST") {
        const body = JSON.parse(init.body || "{}");
        state.profile = { ...state.profile, ...body };
        saveState(state);
        return jsonResp(state.profile);
      }
    }
    if (path === "/api/profile/image" && method === "POST") {
      try {
        const file = init.body && typeof init.body.get === "function" ? init.body.get("image") : null;
        if (file) {
          const dataUrl = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => resolve("");
            reader.readAsDataURL(file);
          });
          // Keep localStorage & DynamoDB payload safe (only save image in cloud if < 60KB)
          state.profile.image_url = dataUrl.length < 60000 ? dataUrl : "";
          saveState(state);
          return jsonResp({ image_url: dataUrl });
        }
      } catch {}
      return jsonResp({ image_url: state.profile.image_url || "" });
    }

    // Todos / Events
    if (path === "/api/todos") {
      if (method === "GET") return jsonResp(state.todos);
      if (method === "POST") {
        const body = JSON.parse(init.body || "{}");
        const item = {
          id: Date.now(),
          title: body.title || "🟢 אימון חדש",
          priority: body.priority || null,
          due_date: body.due_date || null,
          location: body.location || null,
          gps_link: body.gps_link || null,
          created_at: new Date().toISOString(),
        };
        state.todos.unshift(item);
        saveState(state);
        return jsonResp(item, 201);
      }
    }
    if (path.startsWith("/api/todos/") && method === "DELETE") {
      const id = Number(path.split("/").pop());
      state.todos = state.todos.filter((t) => Number(t.id) !== id);
      saveState(state);
      return jsonResp({ deleted: id });
    }

    // Vaccines
    if (path === "/api/vaccines") {
      if (method === "GET") return jsonResp(state.vaccines);
      if (method === "POST") {
        const body = JSON.parse(init.body || "{}");
        const vac = {
          id: Date.now(),
          type: body.type || "חיסון",
          given_date: body.given_date || new Date().toISOString().split("T")[0],
          expiry_date: body.expiry_date || null,
        };
        state.vaccines.unshift(vac);
        saveState(state);
        return jsonResp(vac, 201);
      }
    }
    if (path.startsWith("/api/vaccines/") && method === "DELETE") {
      const id = Number(path.split("/").pop());
      state.vaccines = state.vaccines.filter((v) => Number(v.id) !== id);
      saveState(state);
      return jsonResp({ deleted: id });
    }

    // Summaries
    if (path === "/api/summaries") {
      if (method === "GET") return jsonResp(state.summaries);
      if (method === "POST") {
        const body = JSON.parse(init.body || "{}");
        const existingIdx = state.summaries.findIndex((s) => s.date === body.date);
        const rec = {
          id: Date.now(),
          date: body.date,
          text: body.text,
          is_auto: Boolean(body.is_auto),
        };
        if (existingIdx >= 0) state.summaries[existingIdx] = rec;
        else state.summaries.unshift(rec);
        saveState(state);
        return jsonResp(rec, 201);
      }
    }
    if (path === "/api/summaries/generate" && method === "POST") {
      const body = JSON.parse(init.body || "{}");
      const events = Array.isArray(body.events) ? body.events : [];
      const wins = events.filter((e) => e.includes("🟢")).length;
      const oops = events.filter((e) => e.includes("🔴")).length;
      const name = state.profile.name || "הכלב";
      const summary = `סיכום אימון יומי עבור ${name}: נרשמו ${wins} הצלחות (🟢) ו-${oops} אתגרים (🔴). ${
        wins >= oops
          ? "מגמת התקדמות מצוינת! שמרו על עקביות וחיזוק חיובי."
          : "מומלץ לפרק את האתגרים לשלבים קטנים יותר ולהוריד רמת גירויים באימון הבא."
      }`;
      return jsonResp({ summary });
    }

    // Weather (Real Live Open-Meteo!)
    if (path === "/api/weather") {
      return fetchLiveWeather(parsed.searchParams.get("lat"), parsed.searchParams.get("lon"));
    }

    // AI Chat Trainer
    if (path === "/api/chat" && method === "POST") {
      const body = JSON.parse(init.body || "{}");
      return jsonResp({ response: buildAiReply(body.message, state.profile.name) });
    }

    return jsonResp({ status: "ok" });
  };

  // Auto-hydrate from AWS DynamoDB if a shared ?session= link was opened,
  // auto-enter Demo Dashboard for zero friction, and mount sleek DevOps FinOps top bar.
  async function bootDemo() {
    // 1. Mount sleek Demo Mode + AWS Cloud Sync banner
    const bar = document.createElement("div");
    bar.id = "dogops-demo-banner";
    bar.dir = "ltr";
    // Inject pulse animation once so operational dots match shai.services identically
    if (!document.getElementById("dogops-status-keyframes")) {
      const st = document.createElement("style");
      st.id = "dogops-status-keyframes";
      st.textContent =
        "@keyframes dogops-pulse-green{0%{box-shadow:0 0 0 0 rgba(16,185,129,0.65)}70%{box-shadow:0 0 0 7px rgba(16,185,129,0)}100%{box-shadow:0 0 0 0 rgba(16,185,129,0)}}";
      document.head.appendChild(st);
    }

    bar.style.cssText =
      "direction:ltr;position:fixed;top:0;left:0;right:0;z-index:99999;background:rgba(6,10,19,0.92);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);color:#e2e8f0;font-family:-apple-system,BlinkMacSystemFont,Inter,sans-serif;font-size:12.5px;padding:8px 18px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid rgba(148,163,184,0.2);box-shadow:0 4px 20px rgba(0,0,0,0.45);";
    bar.innerHTML = `
      <div style="display:flex;align-items:center;gap:11px;flex-wrap:wrap;">
        <a id="dogops-bar-shai-link" href="https://shai.services" title="Back to shai.services Portfolio (AWS il-central-1 + Cloudflare WAF)" style="display:inline-flex;align-items:center;gap:7px;font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,monospace;font-weight:700;font-size:13px;color:#f8fafc;text-decoration:none;">
          <span id="dogops-bar-shai-dot" style="width:9px;height:9px;border-radius:50%;background:#10b981;animation:dogops-pulse-green 2.2s infinite;display:inline-block;flex-shrink:0;"></span>
          <span>shai.services</span>
          <span id="dogops-bar-shai-tag" style="font-size:10px;font-weight:600;color:#10b981;background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.35);padding:1px 7px;border-radius:999px;">OPERATIONAL</span>
          <span style="font-size:11px;color:#22d3ee;margin-left:-2px;">↗</span>
        </a>
        <span style="width:1px;height:16px;background:rgba(148,163,184,0.3);display:inline-block;"></span>
        <span id="dogops-bar-dogops-link" title="dogops.co — Live Serverless AWS il-central-1 Sandbox" style="display:inline-flex;align-items:center;gap:7px;font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,monospace;font-weight:700;font-size:13px;color:#f8fafc;">
          <span id="dogops-bar-dogops-dot" style="width:9px;height:9px;border-radius:50%;background:#10b981;animation:dogops-pulse-green 2.2s infinite;display:inline-block;flex-shrink:0;"></span>
          <span>dogops.co</span>
          <span id="dogops-bar-dogops-tag" style="font-size:10px;font-weight:600;color:#10b981;background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.35);padding:1px 7px;border-radius:999px;">OPERATIONAL</span>
        </span>
        <span style="background:rgba(56,189,248,0.16);border:1px solid rgba(56,189,248,0.45);color:#38bdf8;font-weight:700;padding:2px 9px;border-radius:999px;font-size:11px;">LIVE DEMO · $0/mo</span>
        <span id="dogops-cloud-status" style="color:#34d399;font-weight:600;">☁️ Connecting to AWS il-central-1...</span>
      </div>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <button id="dogops-share-btn" type="button" style="cursor:pointer;white-space:nowrap;background:#1e293b;color:#e2e8f0;border:1px solid #334155;border-radius:6px;padding:4px 10px;font-size:11.5px;font-weight:600;">🔗 Share Session</button>
        <button id="dogops-reset-btn" type="button" style="cursor:pointer;white-space:nowrap;background:#1e293b;color:#fbbf24;border:1px solid #334155;border-radius:6px;padding:4px 10px;font-size:11.5px;font-weight:600;">↺ Reset</button>
        <a href="https://github.com/shaititelbaum/dogops-infra" target="_blank" rel="noopener" style="white-space:nowrap;color:#93c5fd;text-decoration:none;font-weight:600;padding:4px 8px;border:1px solid rgba(147,197,253,0.35);border-radius:6px;">EKS / GitOps Repos ↗</a>
      </div>
    `;
    document.body.prepend(bar);
    document.body.style.paddingTop = "46px";

    // Live AWS /health probes for both top-bar operational badges
    async function probeTopBarHealth(baseUrl, dotId, tagId, linkId, domain) {
      if (!baseUrl) return;
      const dot = document.getElementById(dotId);
      const tag = document.getElementById(tagId);
      const link = document.getElementById(linkId);
      if (!dot || !tag) return;
      try {
        const t0 = performance.now();
        const res = await ORIGINAL_FETCH(`${baseUrl}/health`, { cache: "no-store" });
        const ms = Math.round(performance.now() - t0);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        tag.textContent = "OPERATIONAL";
        if (link) link.title = `${domain} — Verified live via AWS il-central-1 Lambda (${ms}ms)`;
      } catch {
        dot.style.background = "#f59e0b";
        dot.style.animation = "none";
        tag.textContent = "DEGRADED";
        tag.style.color = "#f59e0b";
        tag.style.background = "rgba(245,158,11,0.14)";
        tag.style.borderColor = "rgba(245,158,11,0.4)";
      }
    }
    probeTopBarHealth(SHAI_API_BASE, "dogops-bar-shai-dot", "dogops-bar-shai-tag", "dogops-bar-shai-link", "shai.services");
    probeTopBarHealth(API_BASE, "dogops-bar-dogops-dot", "dogops-bar-dogops-tag", "dogops-bar-dogops-link", "dogops.co");

    document.getElementById("dogops-share-btn")?.addEventListener("click", async () => {
      const shareUrl = `${window.location.origin}${window.location.pathname}?session=${SESSION_ID}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        updateSyncBadge("🔗 קישור סשן ענן הועתק — פתח מכל מכשיר!", "#38bdf8");
      } catch {
        prompt("Copy your AWS-synced DogOps session link:", shareUrl);
      }
    });

    document.getElementById("dogops-reset-btn")?.addEventListener("click", () => {
      const fresh = defaultState();
      saveState(fresh, true);
      window.location.reload();
    });

    // 2. Pull existing cloud session from real AWS DynamoDB (or seed it)
    if (API_BASE) {
      try {
        const res = await ORIGINAL_FETCH(`${API_BASE}/session/${SESSION_ID}`);
        if (res.ok) {
          const data = await res.json();
          if (data && data.state) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(data.state));
            updateSyncBadge("☁️ נטען מ-AWS DynamoDB (il-central-1 · 7d TTL)", "#34d399");
          }
        } else {
          saveState(loadState(), true);
        }
        if (!sessionStorage.getItem("dogops_visit_counted")) {
          sessionStorage.setItem("dogops_visit_counted", "1");
          ORIGINAL_FETCH(`${API_BASE}/visits`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ referrer: document.referrer || "Direct" }),
          }).catch(() => {});
        }
      } catch {
        updateSyncBadge("💾 מצב הדגמה מקומי פעיל", "#94a3b8");
      }
    } else {
      updateSyncBadge("💾 מצב הדגמה מקומי פעיל", "#94a3b8");
    }

    // 3. Auto-enter Demo Dashboard cleanly (no login wall for recruiters!)
    if (!localStorage.getItem("dogOpsToken")) {
      localStorage.setItem("dogOpsToken", `demo-jwt-${SESSION_ID}`);
    }
    const loginDiv = document.getElementById("login-container");
    const mainDiv = document.getElementById("main-container");
    const logoutBtn = document.getElementById("logout-btn");
    if (loginDiv && mainDiv) {
      loginDiv.style.display = "none";
      mainDiv.style.display = "flex";
      if (logoutBtn) logoutBtn.style.display = "block";
      try {
        if (typeof window.trackPawPosition === "function") window.trackPawPosition();
        if (typeof window.loadDogProfile === "function") window.loadDogProfile();
        if (typeof window.initQuickEvents === "function") window.initQuickEvents();
        if (typeof window.initAiQuickPrompts === "function") window.initAiQuickPrompts();
        if (typeof window.fetchTodos === "function") window.fetchTodos();
      } catch {}
    }

    // Fallback default Yavne weather if browser blocks GPS in weather tab
    const origGetWeather = window.getLiveLocationWeather;
    if (typeof origGetWeather === "function") {
      window.getLiveLocationWeather = async function () {
        const loading = document.getElementById("weather-loading");
        const display = document.getElementById("weather-display");
        if (loading) loading.classList.remove("hidden");
        if (display) display.classList.add("hidden");
        try {
          const res = await fetch("/api/weather?lat=31.878&lon=34.739");
          if (res.ok) {
            const data = await res.json();
            document.getElementById("we-emoji").innerText = data.emoji;
            document.getElementById("we-temp").innerText = `${data.temp}°C`;
            document.getElementById("we-desc").innerText = `${data.description} (יבנה / מרכז)`;
            document.getElementById("we-wind").innerText = `💨 מהירות רוח: ${data.wind_speed} קמ"ש`;
            document.getElementById("we-tip").innerText = data.tip;
            loading?.classList.add("hidden");
            display?.classList.remove("hidden");
          }
        } catch {}
      };
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootDemo);
  } else {
    bootDemo();
  }
})();
