/* 物理光学 · 开卷复习系统 前端逻辑（纯本地，无外部服务） */
(function () {
  "use strict";

  // ---------- 数据聚合 ----------
  var CHAPTERS = [window.KB_CH1, window.KB_CH2, window.KB_CH3, window.KB_CH4];
  var FORMULAS = window.KB_FORMULAS || [];
  var TEACHERS = window.KB_TEACHERS || [];
  var GLOSSARY = window.KB_GLOSSARY || [];
  var SOURCES = window.KB_SOURCES || [];
  var TEXTBOOK = window.KB_TEXTBOOK || [];
  var HOMEWORK = window.KB_HOMEWORK || { file: "", note: "", items: [] };
  var A4 = window.KB_A4 || null;
  var SYLLABUS = window.KB_SYLLABUS || null;
  var QUIZ = (window.KB_QUIZ || []).concat(window.KB_QUIZ_EXTRA || []).concat(window.KB_QUIZ_EXTRA2 || []);
  var LAB = window.OpticsLab ? window.OpticsLab.list() : [];
  var OMML = window.KB_OMML || [];
  var LAB_BY_POINT = {};
  LAB.forEach(function (a) { if (a.point) LAB_BY_POINT[a.point] = a; });

  // 知识点深化：把已核实的公式（formulas.js）挂到对应知识点；公式符号/单位/条件/物理意义/推导/示例
  // 全部复用公式库既有条目，不在此重复编写 LaTeX；point 级补充说明仅在已有课件/大纲依据时填写。
  var POINT_ENHANCE = {};
  var FMAP = {};
  FORMULAS.forEach(function (f) { FMAP[f.id] = f; });

  var POINTS = [];
  CHAPTERS.forEach(function (ch) {
    (ch.sections || []).forEach(function (sec) {
      (sec.points || []).forEach(function (p) {
        var en = POINT_ENHANCE[p.id] || {};
        POINTS.push(Object.assign({}, p, {
          chapterId: ch.id, chapterNo: ch.no, chapterTitle: ch.title,
          sectionId: sec.id, sectionTitle: sec.title, level: p.level || sec.level,
          principle: p.principle || en.principle || "",
          physics: p.physics || en.physics || "",
          limits: p.limits || en.limits || "",
          formulaRefs: p.formulaRefs || en.formulaRefs || []
        }));
      });
    });
  });
  function pointById(id) { return POINTS.find(function (p) { return p.id === id; }); }
  function quizById(id) { return QUIZ.find(function (q) { return q.id === id; }); }
  function findAny(id) { return pointById(id) || quizById(id); }

  // ---------- 本地持久化 ----------
  var LS_KEY = "optics_review_v1";
  var state = { favs: [], mastered: [], notes: {}, mistakes: [], recent: [], theme: "light", quizAttempts: {}, quizDrafts: {} };
  // 数据归一化：只接受对象；数组/对象字段类型不符时回退默认值，避免损坏 JSON 破坏站点或清空新字段。
  function coerceState(d) {
    if (!d || typeof d !== "object" || Array.isArray(d)) return null;
    var obj = function (v) { return v && typeof v === "object" && !Array.isArray(v) ? v : {}; };
    return {
      favs: Array.isArray(d.favs) ? d.favs : [],
      mastered: Array.isArray(d.mastered) ? d.mastered : [],
      notes: obj(d.notes),
      mistakes: Array.isArray(d.mistakes) ? d.mistakes : [],
      recent: Array.isArray(d.recent) ? d.recent : [],
      theme: typeof d.theme === "string" ? d.theme : undefined,
      quizAttempts: obj(d.quizAttempts),
      quizDrafts: obj(d.quizDrafts)
    };
  }
  try {
    var saved = JSON.parse(localStorage.getItem(LS_KEY) || "null");
    var coerced = coerceState(saved);
    if (coerced) { state = Object.assign(state, coerced); if (state.theme !== "dark" && state.theme !== "light") state.theme = "light"; }
  } catch (e) { /* 损坏则沿用默认本地结构 */ }
  function save() { localStorage.setItem(LS_KEY, JSON.stringify(state)); }

  // 导入合并：集合并集、对象补缺，避免部分字段缺失的备份覆盖掉既有错题 / 作答记录。
  function mergeImport(cur, inc) {
    var uniq = function (a, b, key) {
      var seen = {}, out = [];
      (a || []).concat(b || []).forEach(function (x) {
        var k = key ? (x && (x[key] || x.q) || JSON.stringify(x)) : x;
        if (!seen[k]) { seen[k] = 1; out.push(x); }
      });
      return out;
    };
    return {
      favs: uniq(cur.favs, inc.favs),
      mastered: uniq(cur.mastered, inc.mastered),
      notes: Object.assign({}, cur.notes, inc.notes),
      mistakes: uniq(cur.mistakes, inc.mistakes, "qid"),
      recent: uniq(cur.recent, inc.recent).slice(0, 8),
      theme: inc.theme || cur.theme,
      quizAttempts: Object.assign({}, cur.quizAttempts, inc.quizAttempts),
      quizDrafts: Object.assign({}, cur.quizDrafts, inc.quizDrafts)
    };
  }
  save();

  // 导航栏折叠状态（独立存储键，不改动主数据存储结构）
  var NAV_KEY = "optics_review_v1_nav";
  var navCollapsed = false;
  try { navCollapsed = !!JSON.parse(localStorage.getItem(NAV_KEY) || "false"); } catch (e) { navCollapsed = false; }
  function saveNav() { localStorage.setItem(NAV_KEY, JSON.stringify(!!navCollapsed)); }
  function applyNav() { document.getElementById("sidebar").classList.toggle("collapsed", navCollapsed); }

  // ---------- 工具 ----------
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function stripAns(t) { return String(t == null ? "" : t).replace(/^参考答案[（(][^）)]*[)）]\s*：?/, "").replace(/^参考答案\s*：?/, ""); }
  function escapeReg(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

  // 行内/独立公式由数据中的 \(...\) 与 \[...\] 定界符标注；其余中文按普通文本转义并高亮关键词。
  var MATH_DELIM_RE = /\\\[([\s\S]*?)\\\]|\\\(([\s\S]*?)\\\)/g;
  function mathSpan(latex, display) {
    var t = String(latex == null ? "" : latex).trim();
    var cls = display ? "math math-display" : "math math-inline";
    var tag = display ? "div" : "span";
    return "<" + tag + ' class="' + cls + '" data-latex="' + esc(t) + '">' + esc(t) + "</" + tag + ">";
  }
  function plainRich(text, kw) { return highlight(text, kw); }
  // 把数据中标注的公式交给 KaTeX 行内/块级渲染；其余文字按普通文本转义并高亮关键词。
  function richText(text, kw) {
    if (text == null) return "";
    var s = String(text), out = "", last = 0, m;
    MATH_DELIM_RE.lastIndex = 0;
    while ((m = MATH_DELIM_RE.exec(s))) {
      out += plainRich(s.slice(last, m.index), kw);
      var display = m[1] != null;
      out += mathSpan(display ? m[1] : m[2], display);
      last = m.index + m[0].length;
    }
    out += plainRich(s.slice(last), kw);
    return out;
  }

  // 图片放大灯箱
  function closeLightbox() {
    var lb = document.getElementById("lightbox");
    if (lb) lb.classList.remove("open");
  }
  function ensureLightbox() {
    var lb = document.getElementById("lightbox");
    if (lb) return lb;
    lb = document.createElement("div");
    lb.id = "lightbox";
    lb.innerHTML = '<button class="lb-close" aria-label="关闭">×</button><img alt=""><div class="lb-cap"></div>';
    document.body.appendChild(lb);
    lb.querySelector(".lb-close").onclick = closeLightbox;
    lb.onclick = function (e) { if (e.target === lb) closeLightbox(); };
    // 再次点击图片即关闭
    lb.querySelector("img").onclick = closeLightbox;
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeLightbox(); });
    return lb;
  }
  function markWide(img) {
    function apply() {
      if (!img.naturalWidth || !img.naturalHeight) return;
      var card = img.closest(".fig-card");
      if (card && img.naturalWidth / img.naturalHeight > 1.7) card.classList.add("fig-wide");
    }
    if (img.complete && img.naturalWidth) apply();
    else img.addEventListener("load", apply);
  }
  function bindLightbox(scope) {
    var lb = ensureLightbox();
    (scope || document).querySelectorAll("img[data-cap]").forEach(function (img) {
      markWide(img);
      img.onclick = function () {
        lb.querySelector("img").src = img.src;
        lb.querySelector(".lb-cap").textContent = img.dataset.cap || "";
        lb.classList.add("open");
      };
    });
  }
  var SRC_LABEL = {
    "大纲": "课程大纲",
    "课件": "老师课件",
    "教材": "教材",
    "录音": "课堂录音",
    "整理": "课堂笔记归纳",
    "note": "说明"
  };
  function srcLabel(t) { return SRC_LABEL[t] || t || "其他"; }
  // 自整理文档不作为权威出处展示，归一为“课堂笔记归纳（辅助·待核对）”
  function srcFileText(s) {
    if (!s) return "";
    if (s.type === "整理") return "课堂笔记归纳（辅助·待课件/教材原件核对）";
    return esc(s.file || "");
  }

  // KaTeX 公式渲染：本地 vendor 资源，离线可用；渲染失败回退为纯文本表达式
  function renderMath(scope) {
    var els = (scope || document).querySelectorAll(".math");
    Array.prototype.forEach.call(els, function (el) {
      if (el.dataset.mathDone === "1") return;
      var tex = el.getAttribute("data-latex") || "";
      if (window.katex && tex) {
        try {
          katex.render(tex, el, {
            displayMode: el.classList.contains("math-display"),
            throwOnError: false,
            output: "html",
            trust: false
          });
          el.dataset.mathDone = "1";
          return;
        } catch (e) { /* 落到纯文本兜底 */ }
      }
      el.dataset.mathDone = "1";
    });
  }
  function highlight(text, kw) {
    var t = esc(text);
    if (!kw) return t;
    kw.split(/\s+/).filter(Boolean).forEach(function (k) {
      var re = new RegExp("(" + escapeReg(esc(k)) + ")", "gi");
      t = t.replace(re, "<mark>$1</mark>");
    });
    return t;
  }
  function fmtSources(srcs) {
    if (!srcs || !srcs.length) return "";
    var allNotes = srcs.every(function (s) { return s.type === "整理"; });
    var parts = srcs.map(function (s) {
      var loc = s.loc ? "（" + esc(s.loc) + "）" : "";
      if (s.type === "整理") {
        return '<span class="src-tag src-整理">笔记归纳</span>' + loc + ' <span class="src-note">辅助·待核对</span>';
      }
      var lbl = srcLabel(s.type);
      return '<span class="src-tag src-' + esc(s.type || "其他") + '">' + esc(lbl) + "</span> " + esc(s.file || "") + loc;
    }).join("；");
    return '<div class="src">依据：' + parts + (allNotes ? ' <span class="src-note">（仅来自笔记归纳，建议对照课件/教材原件核对）</span>' : "") + "</div>";
  }
  function addRecent(id) {
    state.recent = [id].concat(state.recent.filter(function (x) { return x !== id; })).slice(0, 8);
    save();
  }

  // ---------- 主题 ----------
  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.theme);
    var lbl = state.theme === "dark" ? "☀️ 浅色" : "🌙 深色";
    var t1 = document.getElementById("themeToggle"), t2 = document.getElementById("themeToggleTop");
    if (t1) t1.textContent = lbl; if (t2) t2.textContent = lbl;
  }
  function toggleTheme() { state.theme = state.theme === "dark" ? "light" : "dark"; save(); applyTheme(); }

  // ---------- 视图路由 ----------
  var current = "home";
  var content = document.getElementById("content");

  function setSideOpen(open) {
    var sb = document.getElementById("sidebar");
    var mask = document.getElementById("sideMask");
    sb.classList.toggle("open", open);
    if (mask) mask.classList.toggle("show", open);
    document.body.classList.toggle("nav-open", open);
  }
  function nav(view) {
    current = view;
    document.querySelectorAll(".nav-item").forEach(function (b) { b.classList.toggle("active", b.dataset.view === view); });
    setSideOpen(false);
    if (window.OpticsLab) window.OpticsLab.stopAll();
    render();
  }

  // ---------- 渲染：首页 ----------
  function renderHome() {
    var totalPoints = POINTS.length;
    var mastered = state.mastered.length;
    var favs = state.favs.length;
    var review = totalPoints - mastered;
    var teacherCount = TEACHERS.length;
    var formulaCount = FORMULAS.length;

    var recent = state.recent.map(pointById).filter(Boolean);
    var recentHtml = recent.length
      ? recent.map(function (p) { return '<div class="result" data-point="' + p.id + '"><div class="point-title">' + esc(p.title) + '</div><div class="src">' + esc(p.chapterTitle) + " · " + esc(p.sectionTitle) + "</div></div>"; }).join("")
      : '<div class="empty">暂无最近查看，去知识库浏览后会自动记录。</div>';

    var hot = GLOSSARY.slice(0, 8).map(function (g) {
      return '<span class="chip" data-g="' + esc(g.term) + '">' + esc(g.term) + "</span>";
    }).join("");

    content.innerHTML =
      '<h1>' + esc(KB_META.name) + ' · 复习总览</h1>' +
      '<div class="grid stat-grid">' +
        '<div class="card stat"><div class="num">' + CHAPTERS.length + '</div><div class="lbl">章节数量</div></div>' +
        '<div class="card stat"><div class="num">' + totalPoints + '</div><div class="lbl">已整理知识点</div></div>' +
        '<div class="card stat"><div class="num">' + teacherCount + '</div><div class="lbl">老师重点条目</div></div>' +
        '<div class="card stat"><div class="num">' + formulaCount + '</div><div class="lbl">收录公式</div></div>' +
        '<div class="card stat"><div class="num">' + mastered + '</div><div class="lbl">已掌握</div></div>' +
        '<div class="card stat"><div class="num">' + Math.max(0, review) + '</div><div class="lbl">待复习</div></div>' +
      "</div>" +
      '<div class="grid" style="grid-template-columns:1fr 1fr;margin-top:14px;">' +
        '<div class="card"><h3>考试规则（大纲 + 课堂录音）</h3><div class="src">' + esc(KB_META.exam.source) + '</div>' +
          '<ul>' + KB_META.exam.allowed.map(function (x) { return "<li>可带：" + esc(x) + "</li>"; }).join("") +
          KB_META.exam.forbidden.map(function (x) { return "<li>不可带：" + esc(x) + "</li>"; }).join("") + "</ul>" +
          '<div>' + KB_META.exam.score.map(function (s) { return '<span class="chip">' + esc(s.type) + " " + esc(s.weight) + "</span>"; }).join("") + "</div>" +
        "</div>" +
        '<div class="card"><h3>高频概念快捷入口</h3><div>' + hot + "</div>" +
          '<h3 style="margin-top:14px;">最近查看</h3>' + recentHtml +
        "</div>" +
      "</div>" +
      '<div class="card" style="margin-top:14px;"><h3>复习建议</h3><ul>' + KB_META.exam.advice.map(function (a) { return "<li>" + esc(a) + "</li>"; }).join("") + "</ul></div>";

    content.querySelectorAll("[data-point]").forEach(function (n) { n.onclick = function () { openPoint(n.dataset.point); }; });
    content.querySelectorAll("[data-g]").forEach(function (n) { n.onclick = function () { doSearch(n.dataset.g, "knowledge"); }; });
  }

  // ---------- 渲染：交互实验室 ----------
  var labOpen = null;
  function renderLab() {
    if (!LAB.length) { content.innerHTML = '<div class="card">交互实验室未加载。</div>'; return; }
    if (labOpen && window.OpticsLab && window.OpticsLab.byId[labOpen]) { renderLabDetail(labOpen); return; }
    var html = '<h1>交互实验室</h1><p class="src">本地 Canvas 数学模型，离线可用；每个动画对应大纲内知识点，可调节参数观察物理过程变化。</p><div class="lab-grid">';
    LAB.forEach(function (a) {
      var ch = CHAPTERS.find(function (c) { return c.id === a.chapter; });
      html += '<div class="lab-card" data-lab="' + esc(a.id) + '"><div class="lab-title">🧪 ' + esc(a.title) + "</div>" +
        '<div class="lab-meta">' + esc(ch ? "第" + ch.no + "章 " + ch.title : a.chapter) + "</div>" +
        '<div class="lab-desc">' + esc(a.model) + "</div></div>";
    });
    html += "</div>";
    content.innerHTML = html;
    content.querySelectorAll("[data-lab]").forEach(function (n) {
      n.onclick = function () { labOpen = n.dataset.lab; renderLab(); };
    });
  }
  function renderLabDetail(id) {
    var a = window.OpticsLab.byId[id];
    var ch = CHAPTERS.find(function (c) { return c.id === a.chapter; });
    content.innerHTML = '<div class="lab-detail">' +
      '<button class="btn-ghost" id="labBack">← 返回实验室</button>' +
      "<h2>" + esc(a.title) + "</h2>" +
      '<div class="lab-meta">' + esc(ch ? "第" + ch.no + "章 " + ch.title : "") + "</div>" +
      '<div class="lab-note">' + esc(a.model) + "</div>" +
      '<div class="lab-formula">' + richText(a.formula) + "</div>" +
      '<div class="lab-note">👀 观察要点：' + esc(a.observe) + "</div>" +
      '<div class="lab-stage" id="labStage"></div>' +
      '<div class="src">来源：' + esc(a.source) + "</div></div>";
    document.getElementById("labBack").onclick = function () { labOpen = null; nav("lab"); };
    window.OpticsLab.mount(document.getElementById("labStage"), id, { autoplay: false });
    renderMath(content);
  }

  // ---------- 渲染：知识库 ----------
  function pointActions(p) {
    var fav = state.favs.includes(p.id), mas = state.mastered.includes(p.id);
    return '<div class="actions">' +
      '<button class="btn-ghost" data-act="fav" data-id="' + p.id + '">' + (fav ? "⭐ 已收藏" : "☆ 收藏") + "</button>" +
      '<button class="btn-ghost" data-act="master" data-id="' + p.id + '">' + (mas ? "✅ 已掌握" : "标记掌握") + "</button>" +
      '<button class="btn-ghost" data-act="note" data-id="' + p.id + '">📝 笔记</button>' +
      '<button class="btn-ghost" data-act="jump" data-id="' + p.id + '">🔗 定位</button>' +
      "</div>";
  }
  function deepFormulaCard(fid) {
    var f = FMAP[fid]; if (!f) return "";
    var syms = (f.symbols || []).map(function (s) { return "<li><b>" + richText(s.s) + "</b>：" + richText(s.m) + "</li>"; }).join("");
    return '<div class="pt-formula"><div class="pt-formula-name">' + esc(f.name) + "</div>" +
      '<div class="math math-display" data-latex="' + esc(f.latex || "") + '">' + esc(f.expr) + "</div>" +
      (syms ? "<ul class='pt-symbols'>" + syms + "</ul>" : "") +
      (f.condition ? "<div class='src'>适用条件：" + richText(f.condition) + "</div>" : "") +
      (f.unit ? "<div class='src'>单位：" + richText(f.unit) + "</div>" : "") +
      (f.meaning ? "<div>" + richText(f.meaning) + "</div>" : "") +
      (f.derivation ? "<div class='src'>原理推导：" + richText(f.derivation) + "</div>" : "") +
      (f.application ? "<div class='src'>应用：" + richText(f.application) + "</div>" : "") +
      (f.example ? "<div class='src'>典型例题：" + richText(f.example) + "</div>" : "") +
      "</div>";
  }
  function pointHtml(p, kw) {
    var def = p.definition || "";
    var bullets = p.bullets || [];
    var relations = p.relations || [];
    var pitfalls = p.pitfalls || [];
    var h = '<div class="point" id="pt-' + p.id + '">' +
      '<div class="point-head"><div><span class="point-title">' + highlight(p.title, kw) + "</span> " +
      '<span class="badge">' + esc(p.level || "") + "</span></div>" +
      '<div class="src">' + esc(p.chapterTitle) + " · " + esc(p.sectionTitle) + "</div></div>" +
      '<div class="point-body">';
    if (def) h += '<div class="def"><span class="sub-label">基本概念：</span>' + richText(def, kw) + "</div>";
    if (p.principle) h += '<div class="block-label">基本原理</div><div>' + richText(p.principle, kw) + "</div>";
    if (bullets.length) h += '<div class="block-label">核心原理</div><ul>' + bullets.map(function (b) { return "<li>" + richText(b, kw) + "</li>"; }).join("") + "</ul>";
    if (p.formulaRefs && p.formulaRefs.length) h += '<div class="block-label">重要公式</div>' + p.formulaRefs.map(deepFormulaCard).join("");
    if (p.physics) h += '<div class="block-label">物理意义</div><div>' + richText(p.physics, kw) + "</div>";
    if (p.limits) h += '<div class="block-label">适用条件与局限</div><div>' + richText(p.limits, kw) + "</div>";
    if (relations.length) h += "<div class='src'>关联：" + relations.map(function (r) {
      if (r && typeof r === "object" && r.id && pointById(r.id)) {
        return '<a class="rel-chip" data-rel="' + esc(r.id) + '">' + esc(r.label || pointById(r.id).title) + "</a>";
      }
      return esc(r);
    }).join("；") + "</div>";
    if (pitfalls.length) h += '<div class="pitfall">⚠️ 易错：' + pitfalls.map(function (x) { return richText(x, kw); }).join("；") + "</div>";
    var anim = LAB_BY_POINT[p.id];
    if (anim) h += '<div class="block-label">交互演示</div>' +
      '<div class="point-lab">' +
        '<div class="lab-title">🧪 ' + esc(anim.title) + "</div>" +
        '<div class="lab-formula">' + richText(anim.formula) + "</div>" +
        '<div class="lab-note">👀 观察要点：' + esc(anim.observe) + "</div>" +
        '<div class="point-lab-stage" data-lab-inline="' + esc(anim.id) + '"></div>' +
        '<div class="lab-bar-inline"><span class="src">来源：' + esc(anim.source) + "</span><span class=\"anim-chip\" data-lab=\"" + esc(anim.id) + "\">在实验室打开 ↗</span></div>" +
      "</div>";
    var relQ = QUIZ.filter(function (q) { return q.point === p.id; });
    if (relQ.length) h += '<div class="block-label">关联练习（' + relQ.length + "）</div><div class=\"point-quiz\">" +
      relQ.map(function (q) { return '<span class="anim-chip" data-quiz="' + esc(q.id) + '">' + esc(quizTypeLabel(q.type)) + " · " + esc(q.topic) + "</span>"; }).join("") + "</div>";
    h += fmtSources(p.sources);
    h += pointActions(p);
    var note = state.notes[p.id];
    if (note) h += '<div class="def" style="margin-top:8px;">📒 个人笔记：' + esc(note) + "</div>";
    h += "</div></div>";
    return h;
  }

  // ---------- 知识库：章节独立选择 ----------
  var kbChapter = "all";
  function renderFigures(figs) {
    if (!figs || !figs.length) return "";
    return '<div class="fig-grid">' + figs.map(function (f) {
      return '<figure class="fig-card">' +
        '<div class="fig-img-wrap"><img src="' + esc(f.src) + '" alt="' + esc(f.title) + '" data-cap="' + esc(f.title) + '"></div>' +
        '<figcaption><div class="fig-title">' + esc(f.title) + "</div>" +
        '<div class="fig-caption">' + richText(f.caption || "") + "</div>" +
        '<div class="fig-src">来源：' + esc(f.source || "") + "</div></figcaption></figure>";
    }).join("") + "</div>";
  }

  function renderKnowledge() {
    var kw = "";
    var bar = '<div class="chap-bar" id="kbChapBar">';
    bar += '<button class="chap-btn' + (kbChapter === "all" ? " active" : "") + '" data-chap="all">全部章节</button>';
    CHAPTERS.forEach(function (ch) {
      var pts = POINTS.filter(function (p) { return p.chapterId === ch.id; }).length;
      bar += '<button class="chap-btn' + (kbChapter === ch.id ? " active" : "") + '" data-chap="' + ch.id + '">第' + ch.no + "章 " + esc(ch.title) + ' <span class="chap-count">(' + pts + ")</span></button>";
    });
    bar += "</div>";

    var html = '<h1>章节知识库</h1>' + bar +
      '<div class="toolbar"><input id="kbFilter" placeholder="在当前章节内筛选知识点…"></div>';

    var shown = CHAPTERS.filter(function (ch) { return kbChapter === "all" || ch.id === kbChapter; });
    shown.forEach(function (ch) {
      var pts = POINTS.filter(function (p) { return p.chapterId === ch.id; });
      html += '<details class="chapter-card card" open><summary class="chapter-head"><span>第' + ch.no + "章 " + esc(ch.title) + "</span><span class='badge'>" + pts.length + " 点</span></summary>";
      if (ch.objective) html += '<div class="src" style="margin:6px 0;">教学要求：' + esc(ch.objective) + "</div>";
      html += renderFigures(ch.figures);
      var sections = ch.sections || [];
      sections.forEach(function (sec) {
        var secPts = pts.filter(function (p) { return p.sectionId === sec.id; });
        html += '<details open><summary>' + esc(sec.title) + ' <span class="badge">' + esc(sec.level || "") + "</span></summary>";
        secPts.forEach(function (p) { html += pointHtml(p, kw); });
        html += "</details>";
      });
      html += "</details>";
    });
    if (window.OpticsLab) window.OpticsLab.stopAll();
    content.innerHTML = html;

    content.querySelectorAll("#kbChapBar .chap-btn").forEach(function (b) {
      b.onclick = function () { kbChapter = b.dataset.chap; renderKnowledge(); };
    });
    var kbFilter = document.getElementById("kbFilter");
    kbFilter.oninput = function () {
      var q = kbFilter.value.trim().toLowerCase();
      document.querySelectorAll(".point").forEach(function (p) {
        p.style.display = (!q || p.textContent.toLowerCase().indexOf(q) >= 0) ? "" : "none";
      });
    };
    bindPointActions(content);
    bindLightbox(content);
    renderMath(content);
    mountInlineLabs(content);
  }

  function openPoint(id) {
    var p = pointById(id);
    if (p) kbChapter = p.chapterId;
    nav("knowledge");
    if (!p) return;
    addRecent(id);
    var node = document.getElementById("pt-" + id);
    if (node) { node.scrollIntoView({ behavior: "smooth", block: "center" }); node.style.outline = "2px solid var(--accent)"; setTimeout(function () { node.style.outline = ""; }, 1600); }
  }

  function bindPointActions(scope) {
    scope.querySelectorAll("[data-act]").forEach(function (b) {
      b.onclick = function () {
        var id = b.dataset.id, act = b.dataset.act, p = pointById(id);
        if (!p) return;
        if (act === "fav") {
          var i = state.favs.indexOf(id); i >= 0 ? state.favs.splice(i, 1) : state.favs.push(id); save();
        } else if (act === "master") {
          var j = state.mastered.indexOf(id); j >= 0 ? state.mastered.splice(j, 1) : state.mastered.push(id); save();
        } else if (act === "note") {
          var cur = state.notes[id] || "";
          var v = prompt("个人笔记（保存在本机浏览器）：", cur);
          if (v != null) { if (v.trim()) state.notes[id] = v.trim(); else delete state.notes[id]; save(); }
        } else if (act === "jump") { openPoint(id); }
        render();
      };
    });
    scope.querySelectorAll("[data-rel]").forEach(function (a) {
      a.onclick = function (e) { e.preventDefault(); openPoint(a.dataset.rel); };
    });
    scope.querySelectorAll("[data-lab]").forEach(function (c) {
      c.onclick = function () { labOpen = c.dataset.lab; nav("lab"); };
    });
    scope.querySelectorAll("[data-quiz]").forEach(function (c) {
      c.onclick = function (e) { e.stopPropagation(); nav("quiz"); setTimeout(function () { renderQuiz(c.dataset.quiz); }, 60); };
    });
  }

  function mountInlineLabs(scope) {
    (scope || content).querySelectorAll("[data-lab-inline]").forEach(function (el) {
      if (el.dataset.mounted || !window.OpticsLab) return;
      el.dataset.mounted = "1";
      window.OpticsLab.mount(el, el.dataset.labInline, { autoplay: false });
    });
  }

  // ---------- 搜索 ----------
  function doSearch(kw) { nav("search"); setTimeout(function () { renderSearch(kw); }, 10); }
  function buildIndex() {
    var idx = [];
    POINTS.forEach(function (p) {
      idx.push({ type: "知识点", id: p.id, title: p.title, text: [p.definition || "", (p.bullets || []).join(" "), (p.pitfalls || []).join(" ")].join(" "), chapter: p.chapterTitle, source: p.sources, point: p });
    });
    FORMULAS.forEach(function (f) {
      idx.push({ type: "公式", id: f.id, title: f.name, text: [f.expr || "", (f.symbols || []).map(function (s) { return s.s + " " + s.m; }).join(" "), f.meaning || "", f.condition || ""].join(" "), chapter: chapterOfFormula(f), source: f.source, formula: f });
    });
    GLOSSARY.forEach(function (g) {
      idx.push({ type: "概念", id: g.term, title: g.term, text: g.def, chapter: chapterOf(g.chapter), source: [], glossary: g });
    });
    TEACHERS.forEach(function (t) {
      idx.push({ type: "老师重点", id: t.id, title: t.category + "：" + (t.text || "").slice(0, 20), text: t.text || "", chapter: chapterOf(t.chapter), source: [{ type: "录音", file: t.source, loc: t.ts }], teacher: t });
    });
    TEXTBOOK.forEach(function (b) {
      idx.push({ type: "教材", id: b.id, title: b.title, text: b.text || "", chapter: b.chapterTitle, source: b.source || [{ type: "教材", file: "《物理光学简明教程》梁铨廷、刘翠红", loc: "p" + b.page }], tb: b });
    });
    HOMEWORK.items.forEach(function (h) {
      idx.push({ type: "作业题", id: "hw" + h.no, title: "作业" + h.no + "（" + h.type + "）", text: h.text || "", chapter: chapterOf(h.chapter), source: [{ type: "作业", file: HOMEWORK.file, loc: "课堂作业" }], hw: h });
    });
    QUIZ.forEach(function (q) {
      idx.push({ type: "题目", id: q.id, title: q.question || "", text: [q.question || "", q.answer || "", q.topic || ""].join(" "), chapter: chapterOf(q.chapter), source: [{ type: q.source, file: q.ref || "", loc: q.type || "" }], quiz: q });
    });
    return idx;
  }
  function chapterOf(cid) { var c = CHAPTERS.find(function (x) { return x.id === cid; }); return c ? c.title : "其他"; }
  function chapterOfFormula(f) { return chapterOf(f.chapter); }
  var INDEX = buildIndex();

  function tokenize(q) {
    var parts = q.toLowerCase().split(/[\s,，。、；;：:？?！!（）()/]+/).filter(Boolean);
    var grams = [];
    parts.forEach(function (k) {
      if (k.length > 1) {
        grams.push(k);
        for (var i = 0; i < k.length - 1; i++) grams.push(k.slice(i, i + 2));
      } else {
        grams.push(k);
      }
    });
    return Array.from(new Set(grams));
  }
  function searchIndex(q, filters) {
    if (!q) return [];
    var kws = tokenize(q);
    var res = [];
    INDEX.forEach(function (it) {
      if (filters && filters.chapter && filters.chapter !== "all" && it.chapter !== chapterTitleOf(filters.chapter)) return;
      if (filters && filters.type && filters.type !== "all" && it.type !== filters.type) return;
      var norm = function (s) { return (s || "").replace(/\s+/g, ""); };
      var title = norm(it.title || ""), hay = norm((it.title || "") + " " + (it.text || "")).toLowerCase();
      var score = 0;
      kws.forEach(function (k) {
        k = norm(k);
        if (k.length < 2) { if (hay.indexOf(k) >= 0) score += 1; return; }
        if (title.indexOf(k) >= 0) score += 3;
        else if (hay.indexOf(k) >= 0) score += 1;
      });
      if (score > 0) res.push({ it: it, score: score });
    });
    res.sort(function (a, b) { return b.score - a.score; });
    return res.slice(0, 60);
  }
  function chapterTitleOf(id) { var c = CHAPTERS.find(function (x) { return x.id === id; }); return c ? c.title : id; }

  function renderSearch(preQ) {
    var q = preQ || "";
    var typeOpts = ["all", "知识点", "教材", "公式", "概念", "老师重点", "作业题", "题目"].map(function (t) { return '<option value="' + t + '">' + (t === "all" ? "全部来源" : t) + "</option>"; }).join("");
    var chapOpts = ["all"].concat(CHAPTERS.map(function (c) { return c.id; })).map(function (id) {
      return '<option value="' + id + '">' + (id === "all" ? "全部章节" : "第" + CHAPTERS.find(function (x) { return x.id === id; }).no + "章 " + chapterOf(id)) + "</option>";
    }).join("");

    content.innerHTML = '<h1>全局搜索</h1>' +
      '<div class="toolbar"><input id="q" placeholder="关键词 / 概念 / 公式名 / 章节" value="' + esc(q) + '">' +
      '<select id="fType">' + typeOpts + "</select><select id=\"fChap\">" + chapOpts + "</select></div>" +
      '<div id="srResults"></div>';

    var qInput = document.getElementById("q"), fType = document.getElementById("fType"), fChap = document.getElementById("fChap");
    function run() {
      var filters = { type: fType.value, chapter: fChap.value };
      var res = searchIndex(qInput.value.trim(), filters);
      var box = document.getElementById("srResults");
      if (!qInput.value.trim()) { box.innerHTML = '<div class="empty">输入关键词开始检索（支持子串模糊匹配，可按章节与来源类型筛选）。</div>'; return; }
      if (!res.length) { box.innerHTML = '<div class="empty">未检索到匹配内容。可更换关键词，或检查筛选条件。</div>'; return; }
      box.innerHTML = res.map(function (r) {
        var it = r.it;
        var anim = it.type === "知识点" && LAB_BY_POINT[it.id] ? LAB_BY_POINT[it.id] : null;
        var animHtml = anim ? '<div style="margin-top:6px;"><span class="anim-chip" data-lab="' + esc(anim.id) + '">🧪 ' + esc(anim.title) + "</span></div>" : "";
        return '<div class="result" data-id="' + esc(it.id) + '" data-type="' + esc(it.type) + '">' +
          '<div class="point-title">[' + esc(it.type) + "] " + highlight(it.title, qInput.value) + "</div>" +
          '<div class="src">' + esc(it.chapter) + "</div>" +
          '<div>' + richText((it.text || "").slice(0, 160), qInput.value) + ((it.text || "").length > 160 ? "…" : "") + "</div>" +
          fmtSources(it.source) + animHtml + "</div>";
      }).join("");
      renderMath(box);
      box.querySelectorAll(".result").forEach(function (n) {
        var chip = n.querySelector("[data-lab]");
        if (chip) { chip.onclick = function (e) { e.stopPropagation(); labOpen = chip.dataset.lab; nav("lab"); }; }
        n.onclick = function () {
          var id = n.dataset.id, type = n.dataset.type;
          if (type === "知识点") openPoint(id);
          else if (type === "公式") nav("formulas"), setTimeout(function () { var f = document.getElementById("f-" + id); if (f) f.scrollIntoView({ block: "center" }); }, 50);
          else if (type === "题目") nav("quiz");
          else if (type === "老师重点") nav("teacher");
          else if (type === "教材" || type === "作业题") nav("knowledge");
          else nav("quick");
        };
      });
    }
    qInput.oninput = run; fType.onchange = run; fChap.onchange = run;
    if (q) run();
  }

  // ---------- 老师重点 ----------
  function renderTeacher() {
    var cats = ["考试提示", "复习建议", "易错点", "概念辨析", "实验对应", "强调重点", "反复讲解", "课堂例题", "补充知识", "了解"];
    var html = '<h1>老师课堂重点</h1><div class="src">仅收录教学大纲、课件与课堂录音中可核实的内容；“明确”为资料中的直接表述，“归纳”为据资料整理。</div>';
    cats.forEach(function (c) {
      var items = TEACHERS.filter(function (t) { return t.category === c; });
      if (!items.length) return;
      html += '<h2>' + esc(c) + "</h2>";
      items.forEach(function (t) {
        var conf = t.confidence === "direct" ? '<span class="badge master">明确</span>' : '<span class="badge warn">归纳</span>';
        html += '<div class="point"><div class="point-head"><div class="point-title">' + esc(t.text || "") + "</div>" + conf + "</div>" +
          '<div class="src">' + esc(chapterOf(t.chapter)) + (t.ts ? " · 录音 " + esc(t.ts) : "") + (t.source ? " · " + esc(t.source) : "") + "</div></div>";
      });
    });
    content.innerHTML = html;
  }

  // ---------- 公式速查 ----------
  function renderFormulas() {
    content.innerHTML = '<h1>公式速查</h1><div class="toolbar"><input id="fSearch" placeholder="按公式名/符号/含义搜索…"></div><div id="fList"></div>';
    var box = document.getElementById("fList");
    function draw(q) {
      var list = FORMULAS.filter(function (f) {
        if (!q) return true;
        return (f.name + f.expr + (f.meaning || "") + (f.symbols || []).map(function (s) { return s.s + s.m; }).join(" ")).toLowerCase().indexOf(q.toLowerCase()) >= 0;
      });
      box.innerHTML = list.map(function (f) {
        var syms = (f.symbols || []).map(function (s) { return "<li><b>" + richText(s.s) + "</b>：" + richText(s.m) + "</li>"; }).join("");
        return '<div class="point" id="f-' + f.id + '"><div class="point-head"><div class="point-title">' + esc(f.name) + "</div><span class='badge'>" + esc(chapterOf(f.chapter)) + "</span></div>" +
          '<div class="math math-display" data-latex="' + esc(f.latex || "") + '">' + esc(f.expr) + "</div>" +
          "<ul>" + syms + "</ul>" +
          (f.condition ? "<div class='src'>适用条件：" + richText(f.condition) + "</div>" : "") +
          (f.unit ? "<div class='src'>单位：" + richText(f.unit) + "</div>" : "") +
          (f.meaning ? "<div>" + richText(f.meaning) + "</div>" : "") +
          (f.application ? "<div class='src'>应用场景：" + richText(f.application) + "</div>" : "") +
          (f.example ? "<div class='src'>典型示例：" + richText(f.example) + "</div>" : "") +
          (f.derivation ? "<div class='src'>推导：" + richText(f.derivation) + "</div>" : "") +
          fmtSources(f.source) + "</div>";
      }).join("") || '<div class="empty">无匹配公式。</div>';
      renderMath(box);
    }
    document.getElementById("fSearch").oninput = function () { draw(this.value.trim()); };
    draw("");
    if (OMML.length) {
      var omHtml = '<details class="card" style="margin-top:16px;"><summary class="chapter-head"><span>课件 OMML 公式提取（' + OMML.length + " 条）</span></summary>" +
        '<div class="src" style="margin:6px 0 10px;">直接解析课件 PPTX 内部数学节点所得；多数课件公式以文本/图片形式存在，未以 OMML 存储，故此处条目较少。标“待核对”的公式需对照课件原件确认符号与正负号。</div><div class="grid">';
      OMML.forEach(function (o) {
        var badge = (o.status === "已转换" || o.status === "已核对") ? '<span class="badge master">' + esc(o.status) + "</span>" : o.status === "待核对" ? '<span class="badge warn">待核对</span>' : '<span class="badge">非公式</span>';
        var cell = o.status === "非公式文本"
          ? '<div class="lab-formula">' + esc(o.raw) + "</div>"
          : '<div class="lab-formula"><span class="math math-inline" data-latex="' + esc(o.latex) + '">' + esc(o.raw) + "</span></div>";
        omHtml += '<div class="lab-card"><div class="lab-meta">' + esc(o.ppt) + " · 第 " + o.slide + " 页 " + badge + "</div>" +
          cell +
          '<div class="src">原始文本：' + esc(o.raw) + "</div></div>";
      });
      omHtml += "</div></details>";
      var omWrap = document.createElement("div");
      omWrap.innerHTML = omHtml;
      box.appendChild(omWrap);
      renderMath(omWrap);
    }
  }

  // ---------- 答题助手 ----------
  function renderAssistant() {
    content.innerHTML = '<h1>开卷考试答题助手</h1>' +
      '<div class="src">基于本机课程知识库检索相关条目与原始依据；不调用外部 AI，资料依据不足时会明确提示，不凭空编写结论。</div>' +
      '<div class="toolbar"><input id="aq" placeholder="输入题目，如：为什么四能级系统阈值更低？ / 调Q原理 / 纵模间隔计算" style="flex:1;">' +
      '<select id="aqType"><option>名词解释</option><option>简答题</option><option>论述题</option><option>计算题</option><option>原理分析题</option><option>综合应用题</option></select>' +
      '<button class="btn-ghost" id="aqBtn">检索并整理</button></div><div id="aqOut"></div>';

    function run() {
      var q = document.getElementById("aq").value.trim();
      var type = document.getElementById("aqType").value;
      var out = document.getElementById("aqOut");
      if (!q) { out.innerHTML = '<div class="empty">请先输入题目。</div>'; return; }
      var res = searchIndex(q, null).slice(0, 8);
      if (!res.length || res[0].score < 3) {
        out.innerHTML = '<div class="answer-box">⚠️ 本机知识库中未检索到足够依据，请回到原始资料（课件/课本/录音）核对后再作答。<div class="src">题目：' + esc(q) + "</div></div>";
        return;
      }
      var ev = res.map(function (r) {
        var it = r.it;
        return '<div class="evidence"><div class="point-title">[' + esc(it.type) + "] " + esc(it.title) + "</div>" +
          "<div>" + richText((it.text || "").slice(0, 220)) + "</div>" + fmtSources(it.source) + "</div>";
      }).join("");
      var points = res.filter(function (r) { return r.it.type === "知识点"; }).map(function (r) { return r.it.point; });
      var formulaRefs = res.filter(function (r) { return r.it.type === "公式"; }).map(function (r) { return r.it.formula; }).filter(Boolean);
      var typeTip = {
        "名词解释": "先给出简明定义，再补充关键特征、条件与区别。",
        "简答题": "按原理要点逐条展开，结合分值把过程写充分。",
        "论述题": "分层阐述背景、原理、结论与意义，条理清晰。",
        "计算题": "先列已知条件与所用公式，再代入数据、标注单位，写出结果并核对量纲。",
        "原理分析题": "说明物理过程与因果关系，结合相关概念解释。",
        "综合应用题": "串联相关概念与原理，联系实际场景给出结论。"
      }[type] || "结合本机资料要点组织答案。";
      var ans = '<div class="src">作答思路（' + esc(type) + "）：" + esc(typeTip) + "</div>";
      ans += "<h3>可参考的作答要点</h3><ul>" + points.slice(0, 5).map(function (p) {
        var lines = [];
        if (p.definition) lines.push(p.definition);
        (p.bullets || []).slice(0, 3).forEach(function (b) { lines.push(b); });
        return "<li><b>" + esc(p.title) + "</b>：" + lines.map(function (x) { return richText(x); }).join("；") + "</li>";
      }).join("") + "</ul>";
      if (formulaRefs.length) {
        ans += "<h3>可引用的公式依据</h3><ul>" + formulaRefs.map(function (f) {
          return "<li><b>" + esc(f.name) + '</b>：<span class="math math-inline" data-latex="' + esc(f.latex || "") + '"></span></li>';
        }).join("") + "</ul>";
      }
      out.innerHTML = '<div class="answer-box"><div class="src">题型：' + esc(type) + " ｜ 题目：" + esc(q) + "</div>" + ans +
        '<h3>资料依据（点击可定位）</h3>' + ev +
        '<div class="src" style="margin-top:8px;">提示：以上要点均来自本机资料；计算类题目请另核对公式速查与课件原件符号，简答/论述需结合分值展开完整原理。</div></div>';
      renderMath(out);
      out.querySelectorAll(".evidence").forEach(function (n, i) {
        var r = res[i]; if (r && r.it.type === "知识点") n.style.cursor = "pointer", n.onclick = function () { openPoint(r.it.id); };
      });
    }
    document.getElementById("aqBtn").onclick = run;
    document.getElementById("aq").onkeydown = function (e) { if (e.key === "Enter") run(); };
  }

  // ---------- 题目专区 ----------
  var QUIZ_TYPES = ["单项选择题", "多项选择题", "判断题", "填空题", "名词解释", "简答题",
    "公式应用题", "计算题", "公式推导题", "物理过程分析题", "光路图分析题",
    "实验原理与现象分析题", "综合应用题"];
  var QUIZ_TYPE_LABEL = {
    "单项选择题": "单选", "多项选择题": "多选", "判断题": "判断", "填空题": "填空",
    "名词解释": "名词解释", "简答题": "简答", "公式应用题": "公式应用", "计算题": "计算",
    "公式推导题": "公式推导", "物理过程分析题": "过程分析", "光路图分析题": "光路分析",
    "实验原理与现象分析题": "实验分析", "综合应用题": "综合应用"
  };
  var OBJECTIVE_TYPES = ["单项选择题", "多项选择题", "判断题", "填空题"];
  function isObjective(t) { return OBJECTIVE_TYPES.indexOf(t) >= 0; }
  function quizTypeLabel(t) { return QUIZ_TYPE_LABEL[t] || t; }
  function quizSourceBadge(src) {
    var map = { "辅助练习题": "warn", "课堂作业": "master", "课件例题": "master", "教材习题": "warn", "生成练习": "warn", "期中试卷": "master" };
    return '<span class="badge ' + (map[src] || "") + '">' + esc(src) + "</span>";
  }
  // 已加入错题的题目 id 集合（兼容旧版自由文本错题记录）
  function mistakeIds() {
    return new Set(state.mistakes.map(function (m) { return m && m.qid; }).filter(Boolean));
  }
  function normText(s) {
    return String(s == null ? "" : s).toLowerCase().replace(/[\s\-\_\,\.\;\:\!\?\(\)（）/、"'’]/g, "");
  }
  function evalQuiz(q, ans) {
    if (q.type === "单项选择题") {
      var correct = (q.options || []).findIndex(function (o) { return o.ok; });
      return ans === correct;
    }
    if (q.type === "多项选择题") {
      var correctSet = (q.options || []).map(function (o, i) { return o.ok ? i : -1; }).filter(function (i) { return i >= 0; }).sort().join(",");
      var userSet = (ans || []).slice().sort().join(",");
      return correctSet === userSet;
    }
    if (q.type === "判断题") return !!ans === !!q.judge;
    if (q.type === "填空题") {
      var n = normText(ans);
      if (!n) return false;
      return (q.keys || []).some(function (k) { var nk = normText(k); return n === nk || n.indexOf(nk) >= 0; });
    }
    return null;
  }
  function renderQuiz(scrollId) {
    var fType = "all", fChap = "all", fScope = "all", fOrder = "order", fDiff = "all", fKw = "";

    var chapOpts = ["all"].concat(CHAPTERS.map(function (c) { return c.id; })).map(function (id) {
      var c = CHAPTERS.find(function (x) { return x.id === id; });
      return '<option value="' + id + '">' + (id === "all" ? "全部章节" : "第" + c.no + "章 " + c.title) + "</option>";
    }).join("");

    content.innerHTML = '<h1>题目专区</h1>' +
      '<div class="src">题目按章节、题型、难度筛选；客观题可提交判分，主观题提供参考答案与答题要点。本站题目均为依据课程知识点整理的辅助练习题，参考答案非老师标准答案；教材为扫描版，涉及数值请以教材/课件原件核对。</div>' +
      '<div class="quiz-chips" id="qTypeChips"></div>' +
      '<div class="quiz-toolbar"><select id="qChap">' + chapOpts + "</select>" +
      '<select id="qScope"><option value="all">全部题目</option><option value="fav">只看收藏</option><option value="mistake">只看错题</option><option value="weak">只练薄弱知识点</option></select>' +
      '<select id="qDiff"><option value="all">全部难度</option><option value="易">易</option><option value="中">中</option><option value="难">难</option></select>' +
      '<select id="qOrder"><option value="order">顺序练习</option><option value="random">随机练习</option></select>' +
      '<input id="qKw" placeholder="关键词搜索题干 / 知识点 / 公式…"></div>' +
      '<div id="qStat" class="meta-mini" style="margin-bottom:10px;"></div><div id="qList"></div>';

    var box = document.getElementById("qList"), stat = document.getElementById("qStat");

    function chipRow() {
      var byType = {};
      QUIZ.forEach(function (q) { (byType[q.type] = byType[q.type] || []).push(q); });
      var chips = ['<button class="q-chip' + (fType === "all" ? " active" : "") + '" data-type="all">全部题型<span class="chip-count">' + QUIZ.length + "</span></button>"];
      QUIZ_TYPES.forEach(function (t) {
        var n = (byType[t] || []).length;
        chips.push('<button class="q-chip' + (fType === t ? " active" : "") + '" data-type="' + esc(t) + '">' + esc(quizTypeLabel(t)) + '<span class="chip-count">' + n + "</span></button>");
      });
      document.getElementById("qTypeChips").innerHTML = chips.join("");
      document.querySelectorAll("#qTypeChips .q-chip").forEach(function (b) {
        b.onclick = function () { fType = b.dataset.type; draw(); };
      });
    }
    function filtered() {
      var mids = mistakeIds();
      return QUIZ.filter(function (q) {
        if (fType !== "all" && q.type !== fType) return false;
        if (fChap !== "all" && q.chapter !== fChap) return false;
        if (fDiff !== "all" && q.difficulty !== fDiff) return false;
        if (fScope === "fav" && !state.favs.includes(q.id)) return false;
        if (fScope === "mistake" && !mids.has(q.id)) return false;
        if (fScope === "weak" && state.mastered.includes(q.point)) return false;
        if (fKw) {
          var hay = (q.question + " " + q.topic + " " + q.answer + " " + (q.formulas || []).join(" ")).toLowerCase();
          if (hay.indexOf(fKw.toLowerCase()) < 0) return false;
        }
        return true;
      });
    }

    function formulaChips(q) {
      if (!q.formulas || !q.formulas.length) return "";
      return '<div class="q-formulas">' + q.formulas.map(function (fid) {
        var f = FMAP[fid]; if (!f) return "";
        return '<span class="anim-chip" data-formula="' + esc(fid) + '">∑ ' + richText(f.name) + "</span>";
      }).join("") + "</div>";
    }

    function controlsHtml(q, attempt) {
      var aid = esc(q.id);
      if (q.type === "单项选择题") {
        var sel = attempt ? attempt.ans : -1;
        return '<div class="q-opts">' + (q.options || []).map(function (o, i) {
          return '<label class="q-opt"><input type="radio" name="r_' + aid + '" value="' + i + '"' + (sel === i ? " checked" : "") + "> " + richText(o.t) + "</label>";
        }).join("") + "</div>";
      }
      if (q.type === "多项选择题") {
        var selM = attempt && Array.isArray(attempt.ans) ? attempt.ans : [];
        return '<div class="q-opts">' + (q.options || []).map(function (o, i) {
          return '<label class="q-opt"><input type="checkbox" name="m_' + aid + '" value="' + i + '"' + (selM.indexOf(i) >= 0 ? " checked" : "") + "> " + richText(o.t) + "</label>";
        }).join("") + "</div>";
      }
      if (q.type === "判断题") {
        var selJ = attempt ? attempt.ans : null;
        return '<div class="q-judge">' +
          '<label class="q-opt"><input type="radio" name="j_' + aid + '" value="1"' + (selJ === true ? " checked" : "") + "> 正确</label>" +
          '<label class="q-opt"><input type="radio" name="j_' + aid + '" value="0"' + (selJ === false ? " checked" : "") + "> 错误</label></div>";
      }
      if (q.type === "填空题") {
        return '<input class="q-fill" id="fill_' + aid + '" placeholder="填入关键答案（支持同义词匹配）" value="' + esc(attempt ? attempt.ans : "") + '">';
      }
      // 主观题：草稿文本框
      return '<textarea class="q-draft" id="draft_' + aid + '" rows="4" placeholder="可在此先写下自己的作答要点，再对照参考答案自评（仅保存在本机）。">' + esc((state.quizDrafts && state.quizDrafts[q.id]) || "") + "</textarea>";
    }

    function detailsHtml(q, opened) {
      var ans = q.answer ? richText(stripAns(q.answer)).replace(/\n/g, "<br>") : "";
      var keys = (q.keyPoints || []).map(function (k) { return "<li>" + richText(k) + "</li>"; }).join("");
      return '<details class="q-detail"' + (opened ? " open" : "") + "><summary>查看参考答案 / 答题要点</summary>" +
        (ans ? '<div class="def" style="white-space:normal;">参考答案：' + ans + "</div>" : "") +
        (keys ? "<div><b>答题要点：</b><ul>" + keys + "</ul></div>" : "") +
        (q.analysis ? '<div class="src">解析：' + richText(q.analysis) + "</div>" : "") +
        (q.ref ? '<div class="src">依据：' + richText(q.ref) + "</div>" : "") +
        (q.note ? '<div class="src-note">备注：' + richText(q.note) + "</div>" : "") +
      "</details>";
    }

    function buildCard(q) {
      var attempt = state.quizAttempts[q.id];
      var fav = state.favs.includes(q.id), mas = state.mastered.includes(q.id);
      var mis = mistakeIds().has(q.id);
      var ch = CHAPTERS.find(function (c) { return c.id === q.chapter; });
      var resBadge = "";
      if (attempt) {
        resBadge = attempt.ok === true ? '<span class="badge master">✔ 回答正确</span>'
          : attempt.ok === false ? '<span class="badge warn">✘ 回答错误</span>' : '<span class="badge">已自评</span>';
      }
      var diffBadge = q.difficulty ? '<span class="badge">' + esc(q.difficulty) + "</span>" : "";
      return '<div class="point q-card" id="' + esc(q.id) + '">' +
        '<div class="point-head"><div class="q-badges">' +
          '<span class="badge">' + esc(quizTypeLabel(q.type)) + "</span> " + diffBadge + quizSourceBadge(q.source) +
          ' <span class="badge">第' + (ch ? ch.no : "?") + "章 " + esc(chapterOf(q.chapter)) + "</span> " + resBadge + "</div>" +
        '<div class="actions">' +
          '<button class="btn-ghost" data-qact="fav" data-qid="' + esc(q.id) + '">' + (fav ? "⭐ 已收藏" : "☆ 收藏") + "</button>" +
          '<button class="btn-ghost" data-qact="master" data-qid="' + esc(q.id) + '">' + (mas ? "✅ 已掌握" : "标记掌握") + "</button>" +
          '<button class="btn-ghost" data-qact="mis" data-qid="' + esc(q.id) + '">' + (mis ? "✔ 已入错题" : "＋ 加入错题") + "</button>" +
        "</div></div>" +
        '<div class="q-topic">知识点：<a class="rel-chip" data-point="' + esc(q.point) + '">' + richText(q.topic) + "</a></div>" +
        formulaChips(q) +
        '<div class="q-question">' + richText(q.question) + "</div>" +
        controlsHtml(q, attempt) +
        (isObjective(q.type) ? '<div class="q-submit"><button class="btn-ghost" data-qact="submit" data-qid="' + esc(q.id) + '">提交判分</button><span class="q-result" id="res_' + esc(q.id) + '"></span></div>' : "") +
        detailsHtml(q, !!attempt) +
      "</div>";
    }

    function readAnswer(q) {
      var aid = q.id;
      if (q.type === "单项选择题") {
        var r = document.querySelector('input[name="r_' + aid + '"]:checked');
        return r ? +r.value : -1;
      }
      if (q.type === "多项选择题") {
        return Array.prototype.map.call(document.querySelectorAll('input[name="m_' + aid + '"]:checked'), function (c) { return +c.value; });
      }
      if (q.type === "判断题") {
        var j = document.querySelector('input[name="j_' + aid + '"]:checked');
        return j ? j.value === "1" : null;
      }
      if (q.type === "填空题") {
        var f = document.getElementById("fill_" + aid);
        return f ? f.value.trim() : "";
      }
      return null;
    }

    function markMistake(q, add) {
      var mids = mistakeIds();
      if (add && !mids.has(q.id)) {
        state.mistakes.push({ qid: q.id, q: q.question, a: stripAns(q.answer || ""), ts: new Date().toLocaleString() });
      } else if (!add && mids.has(q.id)) {
        state.mistakes = state.mistakes.filter(function (m) { return !(m && m.qid === q.id); });
      }
    }

    function draw() {
      chipRow();
      var list = filtered();
      if (fOrder === "random") {
        list = list.slice();
        for (var i = list.length - 1; i > 0; i--) {
          var j = Math.floor(Math.random() * (i + 1));
          var tmp = list[i]; list[i] = list[j]; list[j] = tmp;
        }
      }
      var obj = list.filter(function (q) { return isObjective(q.type); });
      var answered = obj.filter(function (q) { return state.quizAttempts[q.id] && state.quizAttempts[q.id].ok !== null; });
      var okCount = answered.filter(function (q) { return state.quizAttempts[q.id].ok === true; }).length;
      var acc = answered.length ? Math.round(okCount / answered.length * 100) : 0;
      var byType = {};
      QUIZ.forEach(function (q) { (byType[q.type] = byType[q.type] || []).push(q); });
      stat.textContent = "当前 " + list.length + " 题；客观题已答 " + answered.length + "/" + obj.length + "，正确率 " + acc + "%。全库 " +
        QUIZ_TYPES.map(function (t) { return quizTypeLabel(t) + " " + (byType[t] || []).length; }).join("，");
      if (!list.length) { box.innerHTML = '<div class="empty">当前筛选下暂无题目。</div>'; return; }
      box.innerHTML = list.map(buildCard).join("");
      bindQuizActions(box);
      renderMath(box);
      if (scrollId) {
        var node = document.getElementById(scrollId);
        if (node) { node.scrollIntoView({ behavior: "smooth", block: "center" }); node.style.outline = "2px solid var(--accent)"; setTimeout(function () { node.style.outline = ""; }, 1600); }
        scrollId = null;
      }
    }

    function bindQuizActions(scope) {
      scope.querySelectorAll("[data-qact]").forEach(function (b) {
        b.onclick = function () {
          var id = b.dataset.qid, act = b.dataset.qact, q = quizById(id);
          if (!q) return;
          if (act === "fav") { var i = state.favs.indexOf(id); i >= 0 ? state.favs.splice(i, 1) : state.favs.push(id); save(); }
          else if (act === "master") { var j = state.mastered.indexOf(id); j >= 0 ? state.mastered.splice(j, 1) : state.mastered.push(id); save(); }
          else if (act === "mis") { markMistake(q, !mistakeIds().has(id)); save(); }
          else if (act === "submit") {
            var ans = readAnswer(q);
            var ok = evalQuiz(q, ans);
            state.quizAttempts[id] = { ans: ans, ok: ok, ts: new Date().toLocaleString() };
            markMistake(q, ok === false);
            save();
          }
          draw();
        };
      });
      // 主观题草稿自动保存
      scope.querySelectorAll(".q-draft").forEach(function (ta) {
        ta.oninput = function () {
          var card = ta.closest(".q-card"); var qid = card ? card.id : "";
          if (!state.quizDrafts) state.quizDrafts = {};
          state.quizDrafts[qid] = ta.value; save();
        };
      });
      scope.querySelectorAll("[data-point]").forEach(function (n) {
        n.onclick = function () { openPoint(n.dataset.point); };
      });
      scope.querySelectorAll("[data-formula]").forEach(function (n) {
        n.onclick = function () { nav("formulas"); setTimeout(function () { var f = document.getElementById("f-" + n.dataset.formula); if (f) f.scrollIntoView({ block: "center" }); }, 60); };
      });
    }
    document.getElementById("qChap").onchange = function () { fChap = this.value; draw(); };
    document.getElementById("qScope").onchange = function () { fScope = this.value; draw(); };
    document.getElementById("qDiff").onchange = function () { fDiff = this.value; draw(); };
    document.getElementById("qOrder").onchange = function () { fOrder = this.value; draw(); };
    document.getElementById("qKw").oninput = function () { fKw = this.value.trim(); draw(); };
    draw();
  }

  // ---------- 课堂作业专区 ----------
  function renderHomework() {
    var html = "<h1>课堂作业专区</h1>" +
      "<div class=\"src\">" + esc(HOMEWORK.file) + "：" + esc(HOMEWORK.note) + "</div>" +
      "<div class=\"src-note\">原始作业未提供标准答案；参考要点为本机依据课程知识点整理的参考答案，非老师标准答案。题干残缺或资料不足者已如实标注，未编造答案。</div>";
    HOMEWORK.items.forEach(function (h) {
      var badg = /残缺/.test(h.status) ? "warn" : "master";
      html += '<div class="point q-card" id="hw-' + h.no + '">' +
        '<div class="point-head"><div>' +
          '<span class="badge">作业 ' + h.no + "</span> <span class=\"badge\">" + esc(h.type) + "</span> " +
          '<span class="badge ' + badg + '">' + esc(chapterOf(h.chapter)) + "</span></div></div>" +
        '<div class="q-topic">知识点：' + richText(h.topic) + "</div>" +
        '<div class="q-question">' + richText(h.question) + "</div>" +
        '<div class="src-note">状态：' + richText(h.status) + "</div>" +
        (h.figures && h.figures.length ? '<div class="fig-grid">' + h.figures.map(function (f) {
          return '<figure class="fig-card"><div class="fig-img-wrap"><img src="' + esc(f.src) + '" alt="' + esc(f.title) + '" data-cap="' + esc(f.title) + '"></div>' +
            '<figcaption><div class="fig-title">' + esc(f.title) + "</div>" +
            '<div class="fig-caption">' + richText(f.caption || "") + "</div>" +
            '<div class="fig-src">来源：' + esc(f.source || "") + "</div></figcaption></figure>";
        }).join("") + "</div>" : "") +
        "<details class=\"q-detail\" open><summary>查看参考要点与解析</summary>" +
          (h.answer ? '<div class="def">参考答案：' + richText(h.answer).replace(/\n/g, "<br>") + "</div>" : "") +
          ((h.keyPoints || []).length ? "<div><b>答题要点：</b><ul>" + h.keyPoints.map(function (k) { return "<li>" + richText(k) + "</li>"; }).join("") + "</ul></div>" : "") +
          (h.analysis ? '<div class="src">解析：' + richText(h.analysis) + "</div>" : "") +
          (h.ref ? '<div class="src">依据：' + richText(h.ref) + "</div>" : "") +
          (h.note ? '<div class="src-note">备注：' + richText(h.note) + "</div>" : "") +
        "</details></div>";
    });
    content.innerHTML = html;
    renderMath(content);
    bindLightbox(content);
  }

  // ---------- 资料中心 ----------
  function renderSources() {
    var byType = {};
    SOURCES.forEach(function (s) { (byType[s.type] = byType[s.type] || []).push(s); });
    var html = '<h1>原始资料中心</h1><div class="src">资料清单来自实际扫描本地课程目录；未提取到文本或不支持的格式已在状态中说明。</div>';
    Object.keys(byType).forEach(function (t) {
      html += '<h2>' + esc(t) + "（" + byType[t].length + "）</h2><table><tr><th>文件</th><th>大小/字数</th><th>处理状态</th><th>说明</th></tr>";
      byType[t].forEach(function (s) {
        html += "<tr><td>" + esc(s.file) + "</td><td>" + (s.char_count ? "文本 " + s.char_count : (s.size ? Math.round(s.size / 1024) + " KB" : "—")) + "</td><td>" + esc(s.status) + "</td><td>" + esc(s.reason || "—") + "</td></tr>";
      });
      html += "</table>";
    });
    html += '<h2>课堂作业题目</h2><div class="src">' + esc(HOMEWORK.file) + "：" + esc(HOMEWORK.note) + "</div>";
    HOMEWORK.items.forEach(function (h) {
      html += '<div class="point"><div class="point-head"><div class="point-title">作业' + h.no + "（" + esc(h.type) + "）</div><span class='badge'>" + esc(chapterOf(h.chapter)) + "</span></div><div>" + esc(h.text) + "</div></div>";
    });
    html += '<h2>教材章节索引（' + esc(KB_META.textbook) + '）</h2><div class="src">下列为课程覆盖的小节与教材印刷页码；PDF 物理页 = 印刷页码 + 8（已按目录核对）。搜索教材条目时可据此翻到对应页核对原文与公式。</div>';
    var tbByCh = {};
    TEXTBOOK.forEach(function (b) { (tbByCh[b.chapter] = tbByCh[b.chapter] || []).push(b); });
    CHAPTERS.forEach(function (c) {
      var arr = tbByCh[c.id] || [];
      if (!arr.length) return;
      html += '<details class="chapter-card"><summary>第' + c.no + "章 " + esc(c.title) + "（" + arr.length + " 节）</summary><ul>" +
        arr.map(function (b) { return "<li>" + esc(b.title) + ' <span class="src">p' + b.page + "</span></li>"; }).join("") + "</ul></details>";
    });
    content.innerHTML = html;
  }

  // ---------- A4 双面考场资料 ----------
  function renderA4() {
    if (!A4) { content.innerHTML = '<div class="empty">A4 资料数据未加载。</div>'; return; }
    var fmap = {}; FORMULAS.forEach(function (f) { fmap[f.id] = f; });
    function formulaBlock(id) {
      var f = fmap[id]; if (!f) return "";
      return '<div class="a4-formula"><div class="math math-display" data-latex="' + esc(f.latex || "") + '">' + esc(f.expr) + "</div>" +
        '<div class="src">' + esc(f.name) + "</div></div>";
    }
    var frontHtml = '<section class="a4-page" id="a4Front"><div class="a4-page-tag">正面 · 核心概念与原理</div>';
    A4.front.forEach(function (sec) {
      frontHtml += '<div class="a4-sec"><h3>' + esc(sec.chapter) + "</h3>";
      sec.blocks.forEach(function (b) {
        frontHtml += '<div class="a4-block"><div class="a4-block-label">' + esc(b.label) + "</div><ul>" +
          b.lines.map(function (l) { return "<li>" + richText(l) + "</li>"; }).join("") + "</ul></div>";
      });
      frontHtml += "</div>";
    });
    frontHtml += "</section>";

    var backHtml = '<section class="a4-page" id="a4Back"><div class="a4-page-tag">反面 · 公式 · 名词 · 方法 · 框架 · 易错点</div>';
    backHtml += '<div class="a4-sec"><h3>必背公式</h3><div class="a4-formula-col">' +
      A4.back.formulaIds.map(formulaBlock).join("") + "</div></div>";
    if (A4.back.glossary && A4.back.glossary.length) {
      backHtml += '<div class="a4-sec"><h3>名词解释</h3><ul>' + A4.back.glossary.map(function (x) { return "<li>" + richText(x) + "</li>"; }).join("") + "</ul></div>";
    }
    backHtml += '<div class="a4-sec"><h3>计算方法</h3><ul>' + A4.back.calcMethods.map(function (x) { return "<li>" + richText(x) + "</li>"; }).join("") + "</ul></div>";
    if (A4.back.frameworks && A4.back.frameworks.length) {
      backHtml += '<div class="a4-sec"><h3>答题框架</h3><ul>' + A4.back.frameworks.map(function (x) { return "<li>" + richText(x) + "</li>"; }).join("") + "</ul></div>";
    }
    backHtml += '<div class="a4-sec two-col"><div><h3>易错点</h3><ul>' + A4.back.pitfalls.map(function (x) { return "<li>" + richText(x) + "</li>"; }).join("") + "</ul></div>";
    backHtml += '<div><h3>答题关键词</h3><ul>' + A4.back.keywords.map(function (x) { return "<li>" + richText(x) + "</li>"; }).join("") + "</ul></div></div>";
    if (A4.back.index && A4.back.index.length) {
      backHtml += '<div class="a4-sec"><h3>教材/课件页码索引</h3><ul>' + A4.back.index.map(function (x) { return "<li>" + richText(x) + "</li>"; }).join("") + "</ul></div>";
    }
    backHtml += "</section>";

    content.innerHTML =
      '<h1>' + esc(A4.meta.title) + "</h1>" +
      '<div class="src">' + esc(A4.meta.note) + "</div>" +
      '<div class="toolbar"><button class="btn-ghost" id="a4Print">🖨️ 打印 / 导出 PDF</button>' +
      '<span class="src-note">打印：纸张 A4、双面、短边翻转、实际大小（100%）；浏览器“另存为 PDF”即可导出。</span></div>' +
      '<div class="a4-wrap">' + frontHtml + backHtml + "</div>";
    document.getElementById("a4Print").onclick = function () { window.print(); };
    renderMath(content);
  }

  // ---------- 考前速查 ----------
  function renderQuick() {
    var html = '<h1>考前速查（按章节整理）</h1>';
    CHAPTERS.forEach(function (c) {
      var pts = POINTS.filter(function (p) { return p.chapterId === c.id; });
      var gl = GLOSSARY.filter(function (g) { return g.chapter === c.id; });
      var fs = FORMULAS.filter(function (f) { return f.chapter === c.id; });
      var tch = TEACHERS.filter(function (t) { return t.chapter === c.id && ["强调重点", "易错点"].indexOf(t.category) >= 0; });
      html += '<details class="chapter-card card" open><summary class="chapter-head"><span>第' + c.no + "章 " + esc(c.title) + '</span><span class="badge">' + pts.length + " 点</span></summary>";
      if (gl.length) {
        html += '<div class="block-label">高频概念</div><ul>' + gl.map(function (g) { return "<li><b>" + esc(g.term) + "</b>：" + richText(g.def) + "</li>"; }).join("") + "</ul>";
      }
      if (fs.length) {
        html += '<div class="block-label">重要公式</div>' + fs.map(function (f) {
          return '<div class="math math-display" data-latex="' + esc(f.latex || "") + '">' + esc(f.expr) + "</div>" + '<div class="src">' + esc(f.name) + "</div>";
        }).join("");
      }
      if (tch.length) {
        html += '<div class="block-label">强调与易错</div><ul>' + tch.map(function (t) { return "<li>" + esc(t.text) + (t.ts ? "（" + esc(t.ts) + "）" : "") + "</li>"; }).join("") + "</ul>";
      }
      html += "</details>";
    });
    html += '<h2>全部核心概念</h2><table><tr><th>术语</th><th>定义</th></tr>' +
      GLOSSARY.map(function (g) { return "<tr><td><b>" + esc(g.term) + "</b></td><td>" + richText(g.def) + "</td></tr>"; }).join("") + "</table>";
    html += '<h2>老师强调与易错</h2><ul>' + TEACHERS.filter(function (t) { return ["强调重点", "易错点", "考试提示", "复习建议"].indexOf(t.category) >= 0; }).map(function (t) { return "<li>[" + esc(t.category) + "] " + esc(t.text) + (t.ts ? "（" + esc(t.ts) + "）" : "") + "</li>"; }).join("") + "</ul>";
    content.innerHTML = html;
    renderMath(content);
  }

  // ---------- 我的复习 ----------
  function renderReview() {
    var mastered = state.mastered, favs = state.favs;
    var byCh = CHAPTERS.map(function (c) {
      var pts = POINTS.filter(function (p) { return p.chapterId === c.id; });
      var m = pts.filter(function (p) { return mastered.includes(p.id); }).length;
      return { c: c, total: pts.length, m: m };
    });
    var html = '<h1>我的复习</h1>';
    html += '<div class="grid stat-grid">' +
      '<div class="card stat"><div class="num">' + favs.length + '</div><div class="lbl">收藏</div></div>' +
      '<div class="card stat"><div class="num">' + mastered.length + '</div><div class="lbl">已掌握</div></div>' +
      '<div class="card stat"><div class="num">' + Math.max(0, POINTS.length - mastered.length) + '</div><div class="lbl">待复习</div></div>' +
      '<div class="card stat"><div class="num">' + Object.keys(state.notes).length + '</div><div class="lbl">个人笔记</div></div>' +
      '<div class="card stat"><div class="num">' + state.mistakes.length + '</div><div class="lbl">错题记录</div></div></div>';
    html += '<h2>各章掌握进度</h2><table><tr><th>章节</th><th>掌握/总数</th><th>进度</th></tr>' +
      byCh.map(function (x) {
        var pct = x.total ? Math.round(x.m / x.total * 100) : 0;
        return "<tr><td>" + esc(x.c.title) + "</td><td>" + x.m + "/" + x.total + "</td><td>" + pct + "%</td></tr>";
      }).join("") + "</table>";

    // 薄弱点分析：未掌握知识点按章节分组，区分“有笔记待回看”与“尚未标记”
    var pending = POINTS.filter(function (p) { return !mastered.includes(p.id); });
    html += '<h2>薄弱点分析（按章节）</h2>';
    if (!pending.length) {
      html += '<div class="empty">全部知识点均已标记掌握，继续保持。</div>';
    } else {
      CHAPTERS.forEach(function (c) {
        var pts = pending.filter(function (p) { return p.chapterId === c.id; });
        if (!pts.length) return;
        var noted = pts.filter(function (p) { return state.notes[p.id]; });
        html += '<div class="card"><h3>' + esc(c.title) + '</h3>' +
          '<div class="src">未掌握 ' + pts.length + ' 个；其中有笔记待回看 ' + noted.length + ' 个。错题记录为自由文本，未自动关联到具体知识点。</div><div>';
        pts.forEach(function (p) {
          var hasNote = !!state.notes[p.id];
          html += '<span class="anim-chip" data-point="' + esc(p.id) + '">📌 ' + esc(p.title) + (hasNote ? ' · 有笔记' : "") + "</span>";
        });
        html += "</div></div>";
      });
    }

    html += '<h2>收藏的内容</h2>' + (favs.map(function (id) {
      var p = pointById(id), q = quizById(id);
      if (p) return '<div class="result" data-point="' + p.id + '"><div class="point-title">' + esc(p.title) + '</div><div class="src">' + esc(p.chapterTitle) + "</div></div>";
      if (q) return '<div class="result"><div class="point-title">' + esc(q.question) + '</div><div class="src">题目 · ' + esc(chapterOf(q.chapter)) + " · " + esc(q.source) + "</div></div>";
      return "";
    }).join("") || '<div class="empty">暂无收藏。</div>');
    html += '<h2>个人笔记</h2>' + Object.keys(state.notes).map(function (id) { var p = findAny(id); return '<div class="point"><div class="point-title">' + esc(p ? p.title || p.question : id) + '</div><div>' + esc(state.notes[id]) + "</div></div>"; }).join("") || '<div class="empty">暂无笔记。</div>';
    html += '<h2>错题记录</h2><div class="toolbar"><input id="mq" placeholder="题目"><input id="ma" placeholder="备注/错误原因"><button class="btn-ghost" id="mAdd">添加</button></div><div id="mList"></div>';
    html += '<h2>数据管理</h2><div class="actions"><button class="btn-ghost" id="expBtn">导出复习数据 (JSON)</button><button class="btn-ghost" id="impBtn">导入/恢复数据</button><input type="file" id="impFile" accept="application/json" hidden></div>';
    content.innerHTML = html;

    content.querySelectorAll("[data-point]").forEach(function (n) { n.onclick = function () { openPoint(n.dataset.point); }; });

    function drawMistakes() {
      var box = document.getElementById("mList");
      box.innerHTML = state.mistakes.map(function (m, i) {
        return '<div class="point"><div class="point-title">Q：' + esc(m.q) + '</div><div>' + esc(m.a || "") + '</div><div class="src">' + esc(m.ts) + ' <button class="btn-ghost" data-m="'+i+'">删除</button></div></div>';
      }).join("") || '<div class="empty">暂无错题。</div>';
      box.querySelectorAll("[data-m]").forEach(function (b) { b.onclick = function () { state.mistakes.splice(+b.dataset.m, 1); save(); drawMistakes(); }; });
    }
    drawMistakes();
    document.getElementById("mAdd").onclick = function () {
      var q = document.getElementById("mq").value.trim(), a = document.getElementById("ma").value.trim();
      if (!q) return;
      state.mistakes.push({ q: q, a: a, ts: new Date().toLocaleString() }); save(); drawMistakes();
      document.getElementById("mq").value = ""; document.getElementById("ma").value = "";
    };
    document.getElementById("expBtn").onclick = function () {
      var blob = new Blob([JSON.stringify({ schema: 2, data: state }, null, 2)], { type: "application/json" });
      var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "物理光学复习数据.json"; a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 0);
    };
    document.getElementById("impBtn").onclick = function () { document.getElementById("impFile").click(); };
    document.getElementById("impFile").onchange = function (e) {
      var f = e.target.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          var raw = JSON.parse(r.result);
          var d = raw && raw.schema === 2 && raw.data ? raw.data : raw;
          var c = coerceState(d);
          if (!c) throw new Error("invalid");
          state = mergeImport(state, c); save(); render();
        } catch (err) { alert("文件格式不正确，恢复失败，原数据未被覆盖。"); }
        e.target.value = "";
      };
      r.readAsText(f, "utf-8");
    };
    var syncBox = document.createElement("div");
    content.appendChild(syncBox);
    if (window.OpticsSync) window.OpticsSync.attach(syncBox, state, function (merged) { state = merged; save(); render(); });
  }

  // ---------- 渲染：课程教学大纲 ----------
  function syList(arr) { return (arr || []).map(function (x) { return "<li>" + richText(x) + "</li>"; }).join(""); }
  function renderSyllabus() {
    if (!SYLLABUS) { content.innerHTML = '<div class="empty">大纲资料暂未收录。</div>'; return; }
    var b = SYLLABUS.basic;
    var h = '<h1>课程教学大纲</h1>';

    // 目录锚点
    var anchors = [["syBasic", "课程基本信息"]].concat(SYLLABUS.chapters.map(function (c) { return ["syCh" + c.no, "第" + c.no + "章 " + c.title]; }))
      .concat([["syPractice", "实验与实践安排"], ["syExam", "考试范围与复习要求"]]);
    h += '<div class="sy-anchors">' + anchors.map(function (a) {
      return '<button class="chap-btn sy-anchor" data-anchor="' + a[0] + '">' + esc(a[1]) + "</button>";
    }).join("") + "</div>";

    // 基本信息
    h += '<section class="card sy-block" id="syBasic"><h2>一、课程基本信息</h2>' +
      '<table><tbody>' +
      '<tr><th>课程名称</th><td>' + esc(b.name) + '（课程编号 ' + esc(b.code) + '）</td></tr>' +
      '<tr><th>开课院系</th><td>' + esc(b.unit) + '</td></tr>' +
      '<tr><th>课程性质</th><td>' + esc(b.nature) + '；授课对象：' + esc(b.audience) + '</td></tr>' +
      '<tr><th>学分与学时</th><td>' + esc(b.credits) + '；' + esc(b.hours) + '</td></tr>' +
      '<tr><th>先修课程</th><td>' + esc(b.prerequisite) + '</td></tr>' +
      '<tr><th>推荐教材</th><td>' + esc(b.textbook) + '</td></tr>' +
      '<tr><th>参考教材</th><td><ul>' + b.references.map(function (r) { return "<li>" + esc(r) + "</li>"; }).join("") + '</ul></td></tr>' +
      "</tbody></table>" +
      '<h3>课程简介</h3><p>' + richText(b.introduction) + "</p>" +
      '<h3>课程总目标</h3><p>' + richText(b.goal) + "</p>" +
      '<h3>课程目标（OBE）</h3><ul>' + b.objectives.map(function (o) {
        return "<li><b>" + esc(o.no) + "：</b>" + richText(o.text) + "</li>";
      }).join("") + "</ul>" +
      '<h3>与相关专业知识的联系</h3><p>' + richText(b.relations) + "</p>" +
      "</section>";

    // 五章安排
    h += '<h2>二、教学章节安排</h2>';
    SYLLABUS.chapters.forEach(function (c) {
      h += '<section class="card sy-block" id="syCh' + c.no + '">' +
        '<h3>第' + c.no + "章　" + esc(c.title) + "</h3>" +
        '<div class="sy-cols"><div><div class="block-label">教学内容</div><ul>' + syList(c.content) + "</ul></div>" +
        "<div><div class='block-label'>重点</div><p>" + richText(c.focus) + "</p>" +
        "<div class='block-label'>难点</div><p>" + richText(c.difficulty) + "</p></div></div>" +
        "<details open><summary>学习目标（大纲分级）</summary>" +
        (c.master.length ? "<div class='sy-level'><span class='badge master'>掌握</span><ul>" + syList(c.master) + "</ul></div>" : "") +
        (c.comprehend.length ? "<div class='sy-level'><span class='badge warn'>理解</span><ul>" + syList(c.comprehend) + "</ul></div>" : "") +
        (c.know.length ? "<div class='sy-level'><span class='badge'>了解</span><ul>" + syList(c.know) + "</ul></div>" : "") +
        "</details></section>";
    });

    // 实践
    var p = SYLLABUS.practice;
    h += '<section class="card sy-block" id="syPractice"><h2>三、实验与实践安排</h2>' +
      '<h3>应掌握的实验技术与基本技能</h3><ul>' + syList(p.skills) + "</ul>" +
      "<h3>开设实验项目</h3><table><thead><tr><th>编号</th><th>实验项目名称</th><th>类型</th><th>性质</th><th>学时</th></tr></thead><tbody>" +
      p.projects.map(function (x) {
        return "<tr><td>" + esc(x.no) + "</td><td>" + esc(x.name) + "</td><td>" + esc(x.type) + "</td><td>" + esc(x.nature) + "</td><td>" + esc(x.hours) + "</td></tr>";
      }).join("") + "</tbody></table>" +
      "<h3>项目内容与目的</h3>" + p.details.map(function (d) {
        return '<div class="evidence"><div class="point-title">' + esc(d.name) + "</div>" +
          "<div class='block-label'>教学内容</div><p>" + richText(d.content) + "</p>" +
          "<div class='block-label'>学习目的</div><p>" + richText(d.objective) + "</p></div>";
      }).join("") +
      '<p class="src">' + esc(p.assessment) + "</p></section>";

    // 考试
    var e = SYLLABUS.exam;
    h += '<section class="card sy-block" id="syExam"><h2>四、考试范围与复习要求</h2>' +
      '<h3>课程考核方式（大纲）</h3><table><thead><tr><th>考核项</th><th>占比</th></tr></thead><tbody>' +
      e.outline.map(function (x) { return "<tr><td>" + esc(x.item) + "</td><td>" + esc(x.weight) + "</td></tr>"; }).join("") +
      "</tbody></table>" +
      '<p class="src-note">' + esc(e.scopeNote) + "</p>" +
      "<h3>大纲明确要求的章节内容</h3><ul>" + syList(e.required) + "</ul>" +
      "<h3>复习建议（依据课件、作业与题库整理，非官方考试范围）</h3><ul>" + syList(e.advice) + "</ul>" +
      "</section>";

    content.innerHTML = h;
    content.querySelectorAll(".sy-anchor").forEach(function (b) {
      b.onclick = function () {
        var el = document.getElementById(b.dataset.anchor);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      };
    });
    renderMath(content);
  }

  // ---------- 总渲染 ----------
  function render() {
    switch (current) {
      case "home": renderHome(); break;
      case "knowledge": renderKnowledge(); break;
      case "syllabus": renderSyllabus(); break;
      case "search": renderSearch(); break;
      case "quiz": renderQuiz(); break;
      case "homework": renderHomework(); break;
      case "a4": renderA4(); break;
      case "teacher": renderTeacher(); break;
      case "formulas": renderFormulas(); break;
      case "lab": renderLab(); break;
      case "assistant": renderAssistant(); break;
      case "sources": renderSources(); break;
      case "quick": renderQuick(); break;
      case "review": renderReview(); break;
      default: renderHome();
    }
  }

  // ---------- 事件绑定 ----------
  document.querySelectorAll(".nav-item").forEach(function (b) { b.onclick = function () { nav(b.dataset.view); }; });
  document.getElementById("themeToggle").onclick = toggleTheme;
  document.getElementById("themeToggleTop").onclick = toggleTheme;
  document.getElementById("navCollapse").onclick = function () {
    navCollapsed = !navCollapsed; saveNav(); applyNav();
  };
  document.getElementById("menuBtn").onclick = function () {
    setSideOpen(!document.getElementById("sidebar").classList.contains("open"));
  };
  var sideMask = document.getElementById("sideMask");
  if (sideMask) sideMask.onclick = function () { setSideOpen(false); };
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") setSideOpen(false); });
  document.querySelectorAll(".nav-item").forEach(function (b) {
    var t = b.querySelector(".nav-txt");
    b.title = t ? t.textContent : "";
  });
  applyNav();
  var qk = document.getElementById("globalQuick");
  qk.onkeydown = function (e) { if (e.key === "Enter") { nav("search"); setTimeout(function () { renderSearch(qk.value.trim()); }, 10); } };

  applyTheme();
  render();
})();
