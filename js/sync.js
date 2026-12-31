/* 学习数据跨设备同步（安全骨架）。
 * 设计原则：
 *  - 现有 localStorage 数据与 JSON 导入导出完全保留，不清空、不覆盖。
 *  - 云端配置由 window.SYNC_CONFIG 注入；未配置时处于“离线模式”，不发起任何网络请求。
 *  - 前端只允许使用 anon 公开密钥 + 用户登录态；绝不写入 Service Role 等管理密钥。
 *  - 合并为非破坏性：集合取并集，笔记按条目合并；空云端数据不得覆盖已有本地数据。
 *  当前仓库未包含任何后端地址、密钥或认证服务，因此本模块只完成安全架构、合并逻辑与前端准备；
 *  真实云端读写需在提供 Supabase 项目、anon 密钥、登录与行级权限后接通。
 */
(function () {
  "use strict";

  var CONFIG = window.SYNC_CONFIG || { enabled: false, provider: "none", url: "", anonKey: "" };

  function configured() {
    return !!(CONFIG.enabled && CONFIG.url && CONFIG.anonKey && typeof fetch === "function");
  }

  // 集合并集去重
  function unionArr(a, b) {
    var seen = {}, out = [];
    (a || []).concat(b || []).forEach(function (x) {
      var k = typeof x === "object" ? JSON.stringify(x) : x;
      if (!seen[k]) { seen[k] = 1; out.push(x); }
    });
    return out;
  }

  // 笔记按条目合并：本地已有则保留本地，云端补充本地缺失项；云端空值不删除本地。
  function mergeNotes(local, cloud) {
    var out = Object.assign({}, local || {});
    Object.keys(cloud || {}).forEach(function (k) {
      if (!out[k] && cloud[k]) out[k] = cloud[k];
    });
    return out;
  }

  // 错题按题目文本合并
  function mergeMistakes(local, cloud) {
    var seen = {}, out = [];
    (local || []).concat(cloud || []).forEach(function (m) {
      var k = (m && m.q) || JSON.stringify(m);
      if (!seen[k]) { seen[k] = 1; out.push(m); }
    });
    return out;
  }

  // 非破坏性合并：local 优先，cloud 补缺；不允许空 cloud 清空 local。
  // 带时间戳时：笔记/错题以更新时间较新者为准；无时间戳沿用本地优先。
  function merge(local, cloud) {
    cloud = cloud || {};
    var notesAt = (cloud.meta && cloud.meta.notesAt) || {};
    var notes = Object.assign({}, local.notes || {});
    Object.keys(cloud.notes || {}).forEach(function (k) {
      if (!notes[k]) { notes[k] = cloud.notes[k]; }
      else if (notesAt[k] && (notesAt[k] > (local.meta && local.meta.notesAt && local.meta.notesAt[k] || 0))) { notes[k] = cloud.notes[k]; }
    });
    return {
      favs: unionArr(local.favs, cloud.favs),
      mastered: unionArr(local.mastered, cloud.mastered),
      notes: notes,
      mistakes: mergeMistakes(local.mistakes, cloud.mistakes),
      recent: unionArr(local.recent, cloud.recent).slice(0, 8),
      theme: local.theme || cloud.theme || "light",
      meta: { notesAt: Object.assign({}, (local.meta && local.meta.notesAt) || {}, notesAt) },
      updatedAt: Math.max(Number(local.updatedAt) || 0, Number(cloud.updatedAt) || 0)
    };
  }

  // 当前登录用户标识：优先取 Supabase 会话，其次外部注入的配置；未登录则无 uid。
  function currentUid() {
    if (CONFIG.userId) return CONFIG.userId;
    if (window.__OPTICS_UID) return window.__OPTICS_UID;
    if (window.supabase && window.supabase.auth) {
      var u = window.supabase.auth.user();
      return u ? u.id : null;
    }
    return null;
  }

  function authHeaders() {
    var h = { apikey: CONFIG.anonKey, Authorization: "Bearer " + CONFIG.anonKey, "Content-Type": "application/json" };
    if (CONFIG.accessToken) h.Authorization = "Bearer " + CONFIG.accessToken;
    return h;
  }

  function restUrl(path) { return CONFIG.url.replace(/\/$/, "") + "/rest/v1/" + path; }

  function statusText() {
    if (!configured()) return { state: "offline", text: "云端同步未配置：当前为纯本地模式，学习进度保存在本机浏览器。" };
    return { state: "ready", text: "已检测到云端配置，可执行手动同步。" };
  }

  // 拉取：读取当前用户的学习记录（RLS 保证只能读到自己的行）。
  async function pull() {
    if (!configured()) return Promise.resolve({ ok: false, reason: "not_configured" });
    var uid = currentUid();
    if (!uid) return Promise.resolve({ ok: false, reason: "no_auth" });
    try {
      var res = await fetch(restUrl("study_data?user_id=eq." + encodeURIComponent(uid) + "&select=payload,updated_at"), {
        headers: authHeaders()
      });
      if (res.status === 401 || res.status === 403) return { ok: false, reason: "rls_denied" };
      if (!res.ok) return { ok: false, reason: "http_" + res.status };
      var rows = await res.json();
      var cloud = rows && rows.length ? rows[0].payload : null;
      return { ok: true, data: cloud };
    } catch (e) {
      return { ok: false, reason: "network_error" };
    }
  }

  // 推送：按 user_id  upsert 一行；服务端 RLS 校验用户身份，匿名密钥不具备越权能力。
  async function push(state) {
    if (!configured()) return Promise.resolve({ ok: false, reason: "not_configured" });
    var uid = currentUid();
    if (!uid) return Promise.resolve({ ok: false, reason: "no_auth" });
    var payload = Object.assign({}, state, { updatedAt: Date.now() });
    delete payload.meta;
    try {
      var res = await fetch(restUrl("study_data"), {
        method: "POST",
        headers: Object.assign({ Prefer: "resolution=merge-duplicates" }, authHeaders()),
        body: JSON.stringify({ user_id: uid, payload: payload, updated_at: new Date().toISOString() })
      });
      if (res.status === 401 || res.status === 403) return { ok: false, reason: "rls_denied" };
      if (!res.ok) return { ok: false, reason: "http_" + res.status };
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: "network_error" };
    }
  }

  // 渲染同步状态卡片；onChange 用于合并后回写本地状态。
  function attach(container, state, onChange) {
    var st = statusText();
    container.innerHTML =
      '<div class="card" style="margin-top:16px;"><h3>☁️ 跨设备同步</h3>' +
      '<div class="lab-note" id="syncStatus">' + escHtml(st.text) + "</div>" +
      '<div class="actions">' +
      '<button class="btn-ghost" id="syncPush" ' + (configured() ? "" : "disabled") + ">⬆ 手动同步到云端</button>" +
      '<button class="btn-ghost" id="syncPull" ' + (configured() ? "" : "disabled") + ">⬇ 从云端恢复</button>" +
      '<span class="src" id="syncHint">' + escHtml(configured() ? "合并方式：收藏/掌握/错题取并集，笔记补缺，空云端不覆盖本地。" : "缺少后端授权：需提供独立 Supabase 项目、anon 密钥、登录认证与行级权限；管理密钥不得写入前端。") + "</span>" +
      "</div></div>";
    var pushBtn = document.getElementById("syncPush");
    var pullBtn = document.getElementById("syncPull");
    function busy(btn, on) { btn.disabled = on || !configured(); }
    pushBtn.onclick = function () {
      busy(pushBtn, true);
      push(state).then(function (r) {
        busy(pushBtn, false);
        document.getElementById("syncStatus").textContent = r.ok ? "已同步到云端。" : "同步未执行：" + reasonText(r.reason);
      });
    };
    pullBtn.onclick = function () {
      busy(pullBtn, true);
      pull().then(function (r) {
        busy(pullBtn, false);
        if (r.ok && r.data) { state = merge(state, r.data); if (onChange) onChange(state); }
        document.getElementById("syncStatus").textContent = r.ok ? "已从云端合并恢复。" : "恢复未执行：" + reasonText(r.reason);
      });
    };
  }

  function reasonText(r) {
    if (r === "not_configured") return "未配置云端服务。";
    if (r === "no_auth") return "尚未登录，无法同步；请先完成登录认证。";
    if (r === "rls_denied") return "行级安全策略拒绝访问（401/403）。";
    if (r === "network_error") return "网络连接失败。";
    if (r && String(r).indexOf("http_") === 0) return "服务端返回 " + String(r).slice(5) + "。";
    return r;
  }
  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  window.OpticsSync = { merge: merge, attach: attach, statusText: statusText, configured: configured };
})();
