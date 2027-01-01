/* 物理光学交互实验室：本地 Canvas/SVG 数学模型，离线可用，不依赖外部视频或在线服务。
 * 每个动画对应大纲内真实知识点，参数变化时动画与数值同步更新；公式由现有 KaTeX 离线渲染。
 */
(function () {
  "use strict";

  // 动画元数据；controls: key/label/min/max/step/unit/value/format
  var LAB = [
    {
      id: "wave-plane",
      title: "单色平面波的传播",
      chapter: "ch1",
      point: "p1-2-1",
      model: "沿 +x 方向传播的单色平面波：电场振动 E(x,t) 随位置与时间按余弦变化，等相位面沿波矢方向平移。",
      formula: "\\(E=A\\cos(\\omega t-kx+\\varphi_0)\\)，\\(k=2\\pi/\\lambda\\)，相速度 \\(v_p=\\omega/k=\\nu\\lambda\\)。",
      observe: "观察波峰/波谷向右平移；调节波长改变空间疏密，调节角频率改变时间振动快慢，初相位只改变初始波形位置。",
      controls: [
        { key: "A", label: "振幅 A", min: 0.15, max: 0.9, step: 0.05, value: 0.6 },
        { key: "lam", label: "波长 λ", min: 0.25, max: 1.0, step: 0.05, value: 0.5 },
        { key: "om", label: "角频率 ω", min: 0.5, max: 4.0, step: 0.1, value: 2.0 },
        { key: "phi", label: "初相 φ₀", min: 0, max: 6.283, step: 0.1, value: 0 }
      ],
      source: "教材 1.2 单色平面波（自绘交互模型，非教材原图）"
    },
    {
      id: "superposition",
      title: "两列同频光波的叠加（相长 / 相消）",
      chapter: "ch1",
      point: "p1-8-2",
      model: "两列同频率、同振向、相位差恒定的同向波叠加；合振幅由相位差决定，光强正比于合振幅平方。",
      formula: "\\(E=E_1+E_2=2A\\cos(\\Delta\\varphi/2)\\cos(\\omega t-kx+\\varphi_0)\\)，\\(I\\propto 4A^2\\cos^2(\\Delta\\varphi/2)\\)。",
      observe: "相位差为 0（或 2π 整数倍）时相长干涉、合振幅最大；相位差为 π 奇数倍时相消干涉、合振幅接近为零。",
      controls: [
        { key: "A", label: "单波振幅 A", min: 0.1, max: 0.6, step: 0.05, value: 0.35 },
        { key: "dphi", label: "相位差 Δφ", min: 0, max: 6.283, step: 0.05, value: 0 },
        { key: "lam", label: "波长 λ", min: 0.3, max: 1.0, step: 0.05, value: 0.55 }
      ],
      source: "教材 1.8.2 两个同频光波的叠加与干涉（自绘交互模型）"
    },
    {
      id: "young",
      title: "杨氏双缝干涉条纹",
      chapter: "ch2",
      point: "p2-2-1",
      model: "两相干点光源到屏上 y 点的光程差 Δ≈d·y/D，相位差 δ=2πΔ/λ；屏上光强按余弦平方形成等距明暗条纹。",
      formula: "光程差 \\(\\Delta\\approx dy/D\\)，相位差 \\(\\delta=2\\pi\\Delta/\\lambda\\)，\\(I=4I_0\\cos^2(\\delta/2)\\)，条纹间距 \\(e=\\lambda D/d\\)。",
      observe: "增大波长或屏距，条纹变疏；增大缝距，条纹变密。亮纹对应光程差为波长整数倍，暗纹对应半波长奇数倍。",
      controls: [
        { key: "lam", label: "波长 λ (nm)", min: 400, max: 700, step: 10, value: 550 },
        { key: "d", label: "缝距 d (mm)", min: 0.1, max: 1.0, step: 0.05, value: 0.4 },
        { key: "D", label: "屏距 D (m)", min: 0.3, max: 2.0, step: 0.1, value: 1.0 }
      ],
      source: "教材 2.2 杨氏干涉实验（自绘交互模型）"
    },
    {
      id: "slit",
      title: "夫琅禾费单缝衍射光强分布",
      chapter: "ch3",
      point: "p3-4-2",
      model: "单缝远场衍射中，衍射因子为 (sin α/α)²，α=πa sinθ/λ；中央主极大最宽最亮，两侧为衰减的次级极大。",
      formula: "\\(I=I_0\\left(\\frac{\\sin\\alpha}{\\alpha}\\right)^2\\)，\\(\\alpha=\\frac{\\pi a\\sin\\theta}{\\lambda}\\)，中央半角宽 \\(\\theta_0\\approx\\lambda/a\\)。",
      observe: "缝越窄或波长越长，中央亮纹越宽、衍射越明显；改变缝宽与波长，主极大宽度与暗纹位置同步变化。",
      controls: [
        { key: "a", label: "缝宽 a (mm)", min: 0.05, max: 0.30, step: 0.01, value: 0.12 },
        { key: "lam", label: "波长 λ (nm)", min: 400, max: 700, step: 10, value: 550 }
      ],
      source: "教材 3.4.2 单缝衍射光强分布公式（自绘交互模型）"
    },
    {
      id: "malus",
      title: "马吕斯定律：偏振片夹角与透射光强",
      chapter: "ch4",
      point: "p4-1-3",
      model: "线偏振光通过检偏器后，透射光强等于入射光强乘以偏振方向与透振方向夹角余弦的平方。",
      formula: "\\(I=I_0\\cos^2\\theta\\)；θ=0 全透，θ=90° 消光。",
      observe: "旋转检偏器，夹角 0° 时光强最大，90° 时消光；光强随夹角按余弦平方周期性变化。",
      controls: [
        { key: "theta", label: "偏振片夹角 θ", min: 0, max: 180, step: 1, value: 45, unit: "°" }
      ],
      source: "教材 4.1.3 马吕斯定律和消光比（自绘交互模型）"
    },
    {
      id: "grating",
      title: "光栅衍射：多缝干涉主极大与分光",
      chapter: "ch3",
      point: "p3-8-1",
      model: "等宽等间距多缝（光栅）远场衍射：多光束干涉因子受单缝衍射包络调制，主极大满足光栅方程 d·sinθ=mλ。",
      formula: "光栅方程 \\(d\\sin\\theta=m\\lambda\\)，光强 \\(I=I_0\\left(\\frac{\\sin\\alpha}{\\alpha}\\right)^2\\left[\\frac{\\sin(N\\beta/2)}{\\sin(\\beta/2)}\\right]^2\\)，分辨本领 \\(A=\\lambda/\\Delta\\lambda=mN\\)。",
      observe: "增大缝数 N，主极大变细锐；增大波长或减小光栅常数 d，同级主极大衍射角增大；包络决定哪些级次出现缺级。",
      controls: [
        { key: "lam", label: "波长 λ (nm)", min: 400, max: 700, step: 10, value: 550 },
        { key: "d", label: "光栅常数 d (μm)", min: 0.5, max: 2.0, step: 0.05, value: 1.0 },
        { key: "N", label: "缝数 N", min: 5, max: 40, step: 1, value: 20 }
      ],
      source: "教材 3.8 光栅方程、色散与分辨本领（自绘交互模型，非教材原图）"
    },
    {
      id: "michelson",
      title: "迈克耳孙干涉仪：双臂光程差与条纹",
      chapter: "ch2",
      point: "p2-7-1",
      model: "分光板把一束光分成两臂，经固定镜与可动镜反射后叠加；可动镜位移 Δd 使等效空气膜厚度改变，光程差 δ=2Δd，条纹随之吞吐。",
      formula: "光程差 \\(\\delta=2\\Delta d\\)，条纹吞吐 N 条：\\(2\\Delta d=N\\lambda\\)，光强 \\(I=I_0\\cos^2(\\pi\\delta/\\lambda)\\)。",
      observe: "拖动可动镜改变臂长，光程差与屏上条纹同步变化；镜面平行时为等倾圆环，有楔角时为等厚直条纹（本模型以等效空气膜一维条纹示意）。",
      controls: [
        { key: "dd", label: "可动镜位移 Δd (μm)", min: -2.0, max: 2.0, step: 0.05, value: 0.5 },
        { key: "lam", label: "波长 λ (nm)", min: 400, max: 700, step: 10, value: 550 }
      ],
      source: "教材 2.7 迈克耳孙干涉仪（自绘交互模型，简化光路示意，非教材原图）"
    },
    {
      id: "birefringence",
      title: "晶体双折射：o 光与 e 光分离",
      chapter: "ch4",
      point: "p4-2-1",
      model: "线偏振光进入各向异性晶体后分为 o 光（寻常光，遵守折射定律）与 e 光（非常光，折射率随方向变化），二者振动方向相互垂直、传播方向不同。",
      formula: "由空气入射晶体，折射定律 \\(\\sin i=n_o\\sin r_o\\)（o 光）、\\(\\sin i=n_e\\sin r_e\\)（e 光）；两束线偏振光振动方向相互垂直。",
      observe: "增大入射角度或双折射强度，两束出射光夹角增大；o 光振动方向垂直主平面，e 光振动方向在主平面内。本图为 2D 简化示意，波面为惠更斯作图的投影。",
      controls: [
        { key: "inc", label: "入射角 i", min: 0, max: 45, step: 1, value: 25, unit: "°" },
        { key: "bire", label: "双折射强度 n_e−n_o", min: -0.2, max: 0.2, step: 0.01, value: 0.10 }
      ],
      source: "教材 4.2 双折射现象规律（自绘交互模型，简化示意，非教材原图）"
    }
  ];

  var byId = {};
  LAB.forEach(function (a) { byId[a.id] = a; });

  // ---------- 画布工具 ----------
  function setupCanvas(canvas, w, h) {
    var dpr = window.devicePixelRatio || 1;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }
  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  // ---------- 各动画绘制 ----------
  var draws = {
    "wave-plane": function (ctx, W, H, p, t) {
      var A = p.A, lam = p.lam, om = p.om, phi = p.phi;
      var mid = H / 2, kw = 2 * Math.PI / lam;
      ctx.clearRect(0, 0, W, H);
      axis(ctx, W, H, mid);
      ctx.beginPath();
      for (var x = 0; x <= W; x += 2) {
        var u = (x / W) * 2; // 物理坐标 0..2
        var E = A * Math.cos(om * t - kw * u + phi) * (mid - 18);
        var y = mid - E;
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.strokeStyle = cssVar("--accent");
      ctx.lineWidth = 2;
      ctx.stroke();
      label(ctx, 10, 20, "k = 2π/λ = " + (kw).toFixed(2) + "，vₚ = ω/k");
    },
    "superposition": function (ctx, W, H, p, t) {
      var A = p.A, dphi = p.dphi, lam = p.lam;
      var mid = H / 2, kw = 2 * Math.PI / lam;
      ctx.clearRect(0, 0, W, H);
      axis(ctx, W, H, mid);
      function wave(phase, color, lw, alpha) {
        ctx.beginPath();
        for (var x = 0; x <= W; x += 2) {
          var u = (x / W) * 2;
          var E = A * Math.cos(kw * u - phase) * (mid - 26);
          var y = mid - E;
          x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.strokeStyle = color; ctx.globalAlpha = alpha; ctx.lineWidth = lw; ctx.stroke();
        ctx.globalAlpha = 1;
      }
      wave(0, "#94a3b8", 1.2, 0.7);
      wave(dphi, "#94a3b8", 1.2, 0.7);
      var amp = 2 * A * Math.abs(Math.cos(dphi / 2));
      ctx.beginPath();
      for (var x2 = 0; x2 <= W; x2 += 2) {
        var u2 = (x2 / W) * 2;
        var E2 = amp * Math.cos(kw * u2 - dphi / 2) * (mid - 26);
        var y2 = mid - E2;
        x2 === 0 ? ctx.moveTo(x2, y2) : ctx.lineTo(x2, y2);
      }
      ctx.strokeStyle = cssVar("--accent"); ctx.lineWidth = 2.4; ctx.stroke();
      var I = 4 * A * A * Math.cos(dphi / 2) * Math.cos(dphi / 2);
      label(ctx, 10, 20, "合振幅 = 2A|cos(Δφ/2)| = " + amp.toFixed(2) + "，I ∝ " + I.toFixed(2));
    },
    "young": function (ctx, W, H, p, t) {
      var lam = p.lam * 1e-9, d = p.d * 1e-3, D = p.D;
      var mid = H / 2, srcX = W * 0.18, scrX = W * 0.82;
      var srcY1 = mid - d * 260, srcY2 = mid + d * 260;
      ctx.clearRect(0, 0, W, H);
      // 双缝
      ctx.fillStyle = cssVar("--text");
      ctx.fillRect(srcX - 3, mid - 6, 6, 12);
      ctx.fillStyle = cssVar("--text-2");
      ctx.beginPath(); ctx.arc(srcX, srcY1, 5, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(srcX, srcY2, 5, 0, 7); ctx.fill();
      // 屏
      ctx.strokeStyle = cssVar("--border"); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(scrX, 14); ctx.lineTo(scrX, H - 14); ctx.stroke();
      // 光强分布
      var yMax = 3.0e-3;
      var prev = null;
      for (var yy = -yMax; yy <= yMax; yy += yMax / 120) {
        var delta = d * yy / D;
        var deltaPhi = 2 * Math.PI * delta / lam;
        var I = Math.cos(deltaPhi / 2) * Math.cos(deltaPhi / 2);
        var py = mid - (yy / yMax) * (mid - 24);
        var px = scrX - I * (scrX - srcX - 10);
        if (prev) { ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(px, py); ctx.stroke(); }
        prev = { x: px, y: py };
      }
      ctx.strokeStyle = cssVar("--accent"); ctx.lineWidth = 2;
      // 重画一次曲线（上面描边分段）
      ctx.beginPath();
      for (var yy2 = -yMax; yy2 <= yMax; yy2 += yMax / 120) {
        var delta2 = d * yy2 / D;
        var I2 = Math.cos(Math.PI * delta2 / lam) * Math.cos(Math.PI * delta2 / lam);
        var py2 = mid - (yy2 / yMax) * (mid - 24);
        var px2 = scrX - I2 * (scrX - srcX - 10);
        yy2 === -yMax ? ctx.moveTo(px2, py2) : ctx.lineTo(px2, py2);
      }
      ctx.stroke();
      var e = lam * D / d;
      label(ctx, 10, 20, "条纹间距 e = λD/d = " + (e * 1e3).toFixed(2) + " mm");
      label(ctx, 10, H - 16, "左：双缝光源　右：观察屏光强分布");
    },
    "slit": function (ctx, W, H, p, t) {
      var a = p.a * 1e-3, lam = p.lam * 1e-9;
      ctx.clearRect(0, 0, W, H);

      // 几何分区：上半部为观察屏条纹，下半部为光强包络曲线
      var xL = 16, xR = W - 16;
      var yB = 214, yT = 132;
      var sTop = 20, sBot = 104;
      var xSlit = 64;
      var xScr = W - 46, wScr = 16;

      var thetaMax = 6 * lam / a; // 显示范围（弧度）
      function intensity(theta) {
        var al = Math.PI * a * Math.sin(theta) / lam;
        return Math.abs(al) < 1e-6 ? 1 : Math.pow(Math.sin(al) / al, 2);
      }
      function xOf(th) { return xL + (th / thetaMax + 0.5) * (xR - xL); }
      function yOf(th) { return sTop + (th / thetaMax + 0.5) * (sBot - sTop); }
      function yI(I) { return yB - I * (yB - yT); }

      // 包络横轴
      ctx.strokeStyle = cssVar("--border"); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(xL, yB); ctx.lineTo(xR, yB); ctx.stroke();
      // 观察屏底框
      ctx.strokeRect(xScr, sTop, wScr, sBot - sTop);

      // 入射平面波：向右传播，相位随 t 推进
      var yWave = (sTop + sBot) / 2;
      ctx.strokeStyle = cssVar("--accent-2"); ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (var wx = 18; wx <= xSlit - 8; wx += 2) {
        var u = (wx - 18) / 40;
        var E = 0.5 * Math.cos(2 * Math.PI * u - 1.6 * t);
        var wy = yWave - E * 12;
        wx === 18 ? ctx.moveTo(wx, wy) : ctx.lineTo(wx, wy);
      }
      ctx.stroke();

      // 单缝孔径：上下挡板，中间透光狭缝
      ctx.fillStyle = cssVar("--text-2");
      ctx.fillRect(xSlit - 2, sTop, 4, 30);
      ctx.fillRect(xSlit - 2, sBot - 30, 4, 30);

      // 观察屏条纹：亮度 ∝ I(θ)
      var stepY = 2;
      for (var sy = sTop; sy <= sBot; sy += stepY) {
        var th = ((sy - sTop) / (sBot - sTop) - 0.5) * 2 * thetaMax;
        var I = intensity(th);
        ctx.fillStyle = cssVar("--accent");
        ctx.globalAlpha = 0.12 + 0.85 * I;
        ctx.fillRect(xScr + 1, sy, wScr - 2, stepY);
      }
      ctx.globalAlpha = 1;

      // 光强包络曲线（衍射因子 (sinα/α)²）
      ctx.beginPath();
      for (var px = xL; px <= xR; px += 2) {
        var th2 = ((px - xL) / (xR - xL) - 0.5) * 2 * thetaMax;
        var I2 = intensity(th2);
        var py = yI(I2);
        px === xL ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
      ctx.strokeStyle = cssVar("--accent"); ctx.lineWidth = 2; ctx.stroke();

      // 扫描探针：随 t 在角度范围内往复，标出当前方向的光强
      var thP = thetaMax * Math.sin(0.7 * t);
      var IP = intensity(thP);
      var xP = xOf(thP), yP = yI(IP), yPscr = yOf(thP);

      ctx.strokeStyle = cssVar("--text-2"); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(xP, yT); ctx.lineTo(xP, yB); ctx.stroke();
      ctx.fillStyle = cssVar("--warn");
      ctx.globalAlpha = 0.9;
      ctx.fillRect(xScr, yPscr - 2, wScr, 4);
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(xP, yP, 4, 0, Math.PI * 2); ctx.fill();

      var theta0 = lam / a;
      label(ctx, 10, 16, "缝宽 a=" + p.a.toFixed(2) + " mm　波长 λ=" + p.lam.toFixed(0) + " nm");
      label(ctx, 10, 32, "中央半角宽 θ₀ ≈ λ/a = " + (theta0 * 1000).toFixed(2) + " mrad");
      label(ctx, 10, 48, "探针 θp=" + (thP * 1000).toFixed(2) + " mrad　I/I₀=" + IP.toFixed(3));
      label(ctx, 10, H - 12, "左：入射平面波　右：观察屏条纹亮度 ∝ I(θ)　下：单缝衍射因子 (sinα/α)²");
    },
    "malus": function (ctx, W, H, p, t) {
      var theta = p.theta * Math.PI / 180;
      var mid = H / 2, R = Math.min(W, H) / 2 - 34;
      ctx.clearRect(0, 0, W, H);
      ctx.save(); ctx.translate(W / 2, mid);
      // 入射偏振方向（水平）
      ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-R, 0); ctx.lineTo(R, 0); ctx.stroke();
      // 检偏器透振方向
      var ax = Math.cos(theta) * R, ay = Math.sin(theta) * R;
      ctx.strokeStyle = cssVar("--accent"); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-ax, -ay); ctx.lineTo(ax, ay); ctx.stroke();
      // 透射分量
      var Et = Math.cos(theta);
      ctx.strokeStyle = cssVar("--ok"); ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(ax * Et, ay * Et); ctx.stroke();
      ctx.restore();
      var I = Math.cos(theta) * Math.cos(theta);
      // 光强条
      var bw = W - 60;
      ctx.fillStyle = cssVar("--panel-2");
      ctx.fillRect(30, H - 26, bw, 12);
      ctx.fillStyle = cssVar("--accent");
      ctx.fillRect(30, H - 26, bw * I, 12);
      label(ctx, 10, 18, "I/I₀ = cos²θ = " + I.toFixed(2) + "　θ = " + p.theta.toFixed(0) + "°");
    },
    "grating": function (ctx, W, H, p, t) {
      var lam = p.lam * 1e-9, d = p.d * 1e-6, N = Math.round(p.N);
      var mid = H / 2, a = d / 3, top = 30, bot = H - 30;
      var sx = 70, x0 = 210, thMax = 0.30;
      ctx.clearRect(0, 0, W, H);
      // 缝列示意
      ctx.fillStyle = cssVar("--text");
      for (var i = 0; i < N; i++) {
        var sy = top + (bot - top) * (N === 1 ? 0.5 : i / (N - 1));
        ctx.beginPath(); ctx.arc(sx, sy, 3, 0, 7); ctx.fill();
      }
      label(ctx, sx - 4, 20, "光栅缝列 N=" + N);
      // 远场光强曲线
      var prev = null;
      ctx.beginPath();
      for (var px = x0; px <= W - 16; px += 2) {
        var th = ((px - x0) / (W - 16 - x0)) * 2 * thMax - thMax;
        var sin = Math.sin(th);
        var beta = 2 * Math.PI * d * sin / lam;
        var alpha = Math.PI * a * sin / lam;
        var env = Math.abs(alpha) < 1e-6 ? 1 : Math.pow(Math.sin(alpha) / alpha, 2);
        var denom = Math.sin(beta / 2);
        var intf = Math.abs(denom) < 1e-6 ? 1 : Math.pow(Math.sin(N * beta / 2) / denom, 2) / (N * N);
        var I = env * intf;
        var y = mid - I * (mid - 26);
        if (prev) { ctx.moveTo(prev.x, prev.y); ctx.lineTo(px, y); }
        prev = { x: px, y: y };
      }
      ctx.strokeStyle = cssVar("--accent"); ctx.lineWidth = 2; ctx.stroke();
      var R = "mN（中央级 m=0，两侧 m=±1,±2…）";
      label(ctx, 10, H - 14, "d=" + p.d.toFixed(2) + " μm，λ=" + p.lam.toFixed(0) + " nm；分辨本领 A=" + R);
    },
    "michelson": function (ctx, W, H, p, t) {
      var dd = p.dd * 1e-6, lam = p.lam * 1e-9;
      var mid = H / 2, bx = 190, by = mid;
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1.6;
      // 光源 → 分光板
      ctx.beginPath(); ctx.moveTo(24, by); ctx.lineTo(bx, by); ctx.stroke();
      // 分光板（45°）
      ctx.beginPath(); ctx.moveTo(bx - 16, by - 16); ctx.lineTo(bx + 16, by + 16); ctx.stroke();
      // 上固定镜
      ctx.beginPath(); ctx.moveTo(bx, by - 16); ctx.lineTo(bx, 44); ctx.stroke();
      ctx.strokeStyle = cssVar("--text"); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(bx - 16, 44); ctx.lineTo(bx + 16, 44); ctx.stroke();
      // 右可动镜（位置随 Δd 平移）
      var mx = 350 + p.dd * 22;
      ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(bx + 16, by); ctx.lineTo(mx, by); ctx.stroke();
      ctx.strokeStyle = cssVar("--accent-2"); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(mx, by - 14); ctx.lineTo(mx, by + 14); ctx.stroke();
      // 两束返回后在右侧屏叠加
      var sx = 430, delta = 2 * dd;
      for (var yy = 34; yy <= H - 34; yy += 2) {
        var th = ((yy - mid) / (mid - 34)) * 0.12;
        var opd = delta * Math.cos(th);
        var I = Math.pow(Math.cos(Math.PI * opd / lam), 2);
        ctx.globalAlpha = 0.15 + 0.85 * I;
        ctx.fillStyle = cssVar("--accent");
        ctx.fillRect(sx, yy, 12, 2);
      }
      ctx.globalAlpha = 1;
      var m = Math.round(2 * p.dd * 1e-6 / lam);
      label(ctx, 10, 20, "光程差 δ=2Δd=" + (2 * p.dd).toFixed(2) + " μm；条纹级次 m≈" + m);
      label(ctx, 10, H - 14, "左：光源/分光板　上：固定镜　右：可动镜　最右：叠加条纹（等效空气膜示意）");
    },
    "birefringence": function (ctx, W, H, p, t) {
      var inc = p.inc * Math.PI / 180, bire = p.bire;
      var no = 1.5, ne = no + bire, mid = H / 2;
      var xL = 130, xR = 300, yT = 44, yB = H - 44;
      ctx.clearRect(0, 0, W, H);
      // 晶体
      ctx.strokeStyle = cssVar("--border"); ctx.lineWidth = 2;
      ctx.strokeRect(xL, yT, xR - xL, yB - yT);
      ctx.fillStyle = cssVar("--text-2");
      ctx.font = "12px -apple-system, Microsoft YaHei, sans-serif";
      ctx.fillText("晶体", xL + 8, yT + 18);
      var ro = Math.asin(Math.min(1, Math.sin(inc) / no));
      var re = Math.asin(Math.min(1, Math.sin(inc) / Math.max(0.2, ne)));
      // 入射光
      ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(24, mid); ctx.lineTo(xL, mid); ctx.stroke();
      // o 光：直线（遵守折射定律，近正入射方向）
      var oExit = { x: xR, y: mid + Math.tan(ro) * (xR - xL) };
      ctx.strokeStyle = cssVar("--accent"); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(xL, mid); ctx.lineTo(oExit.x, oExit.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(oExit.x, oExit.y); ctx.lineTo(W - 24, oExit.y + Math.tan(ro) * (W - 24 - xR)); ctx.stroke();
      // e 光：方向随 n_e 偏离
      var eExit = { x: xR, y: mid - Math.tan(re) * (xR - xL) };
      ctx.strokeStyle = cssVar("--accent-2"); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(xL, mid); ctx.lineTo(eExit.x, eExit.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(eExit.x, eExit.y); ctx.lineTo(W - 24, eExit.y - Math.tan(re) * (W - 24 - xR)); ctx.stroke();
      label(ctx, W - 150, oExit.y + 16, "o 光（寻常）");
      label(ctx, W - 150, eExit.y - 8, "e 光（非常）");
      label(ctx, 10, 20, "入射角 i=" + p.inc.toFixed(0) + "°，n_o=" + no.toFixed(2) + "，n_e=" + ne.toFixed(2) + "；两束振动方向相互垂直");
      label(ctx, 10, H - 14, "2D 简化示意：o 光按 n_o 折射，e 光按 n_e 折射，波面为惠更斯作图投影");
    }
  };

  function axis(ctx, W, H, mid) {
    ctx.strokeStyle = cssVar("--border");
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(10, mid); ctx.lineTo(W - 10, mid); ctx.stroke();
  }
  function label(ctx, x, y, txt) {
    ctx.fillStyle = cssVar("--text-2");
    ctx.font = "12px -apple-system, Microsoft YaHei, sans-serif";
    ctx.fillText(txt, x, y);
  }

  // ---------- 实例管理 ----------
  var instances = [];
  function mount(root, animId, opts) {
    opts = opts || {};
    var meta = byId[animId];
    if (!meta) return;
    root.innerHTML = "";
    var wrap = document.createElement("div");
    wrap.className = "lab-stage";
    var canvas = document.createElement("canvas");
    var W = Math.min(560, root.clientWidth || 560), H = 260;
    var ctx = setupCanvas(canvas, W, H);
    wrap.appendChild(canvas);

    var params = {};
    meta.controls.forEach(function (c) { params[c.key] = c.value; });

    var autoplay = opts.autoplay !== false;
    var state = { playing: autoplay, speed: 1, t: 0, last: null, raf: 0 };

    // 控制条
    var bar = document.createElement("div");
    bar.className = "lab-bar";
    var playBtn = document.createElement("button");
    playBtn.className = "btn-ghost";
    playBtn.textContent = autoplay ? "⏸ 暂停" : "▶ 播放";
    var resetBtn = document.createElement("button");
    resetBtn.className = "btn-ghost";
    resetBtn.textContent = "↺ 重置";
    var speedSel = document.createElement("select");
    speedSel.className = "btn-ghost";
    [0.5, 1, 2].forEach(function (s) {
      var o = document.createElement("option"); o.value = s; o.textContent = s + "× 速度"; speedSel.appendChild(o);
    });
    bar.appendChild(playBtn); bar.appendChild(resetBtn); bar.appendChild(speedSel);

    var sliderBox = document.createElement("div");
    sliderBox.className = "lab-sliders";
    meta.controls.forEach(function (c) {
      var row = document.createElement("div"); row.className = "lab-slider-row";
      var lab = document.createElement("label"); lab.textContent = c.label;
      var inp = document.createElement("input");
      inp.type = "range"; inp.min = c.min; inp.max = c.max; inp.step = c.step; inp.value = c.value;
      var val = document.createElement("span"); val.className = "lab-val";
      var show = function () { val.textContent = Number(inp.value).toFixed(2) + (c.unit || ""); };
      show();
      inp.oninput = function () { params[c.key] = Number(inp.value); show(); frame(); };
      row.appendChild(lab); row.appendChild(inp); row.appendChild(val);
      sliderBox.appendChild(row);
    });
    root.appendChild(wrap); root.appendChild(sliderBox); root.appendChild(bar);

    function render() {
      try {
        draws[meta.id](ctx, W, H, params, state.t);
      } catch (e) {
        console.error("[lab:" + meta.id + "]", e);
      }
    }
    function frame(now) {
      now = now || performance.now();
      if (state.last == null) state.last = now;
      var dt = Math.min(0.05, Math.max(0, (now - state.last) / 1000));
      state.last = now;
      if (state.playing) state.t += dt * state.speed;
      render();
      state.raf = requestAnimationFrame(frame);
    }
    render();
    state.raf = requestAnimationFrame(frame);

    playBtn.onclick = function () {
      state.playing = !state.playing;
      playBtn.textContent = state.playing ? "⏸ 暂停" : "▶ 播放";
    };
    resetBtn.onclick = function () { state.t = 0; meta.controls.forEach(function (c) { params[c.key] = c.value; });
      Array.prototype.forEach.call(sliderBox.querySelectorAll("input"), function (inp, i) { inp.value = meta.controls[i].value; });
      sliderBox.querySelectorAll(".lab-val").forEach(function (v, i) { v.textContent = Number(meta.controls[i].value).toFixed(2) + (meta.controls[i].unit || ""); });
      frame();
    };
    speedSel.onchange = function () { state.speed = Number(speedSel.value); };

    instances.push({ state: state, canvas: canvas });
  }

  function stopAll() { instances.forEach(function (i) { cancelAnimationFrame(i.state.raf); }); instances = []; }

  window.OpticsLab = {
    list: function () { return LAB.slice(); },
    mount: mount,
    stopAll: stopAll,
    byId: byId
  };
})();
