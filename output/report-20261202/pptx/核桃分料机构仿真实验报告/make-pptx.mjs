// 生成《核桃分料机构仿真实验报告》PPT — 科技未来 / 深色冲击色板
import pptxgen from "pptxgenjs";
import { mkdirSync } from "node:fs";

const pptx = new pptxgen();
pptx.layout = "LAYOUT_16x9"; // 13.333 x 7.5 in = 1280x720 @96dpi
pptx.author = "Walnut Splitter Lab";
pptx.title = "核桃分料机构仿真实验报告";

const I = (px) => (px * 13.333) / 1280; // px -> inch
const P = (px) => (px * 7.5) / 720;

// 色板
const BG = "0B1521", SURFACE = "232C37", LINE = "60676F";
const INK = "FFFFFF", SEC = "A9CFE7", BODY = "E7E8E9", MUTED = "C9CCCE";
const ACCENT = "63A7D4", KICKER = "8FBCE4", RED = "E63946", GREEN = "4CAF50";
const SERIES = ["24428F", "3A5CBC", "63A7D4", "8FBCE4", "E3F1F8", "13263B"];

const FH = "Microsoft YaHei"; // 标题/正文
const FN = "Arial"; // 数字

// 母版：深底 + 内容页标题线 + 页脚
pptx.defineSlideMaster({
  title: "CONTENT",
  background: { color: BG },
  objects: [
    { line: { x: I(60), y: P(128), w: I(1160), h: 0, line: { color: LINE, width: 1 } } },
    { text: { text: "核桃分料机构仿真实验报告", options: { x: I(60), y: P(670), w: I(400), h: P(24), fontSize: 11, color: MUTED, fontFace: FH } } },
    { text: { text: "2026-12", options: { x: I(900), y: P(670), w: I(320), h: P(24), fontSize: 11, color: MUTED, fontFace: FH, align: "right" } } },
  ],
});
pptx.defineSlideMaster({ title: "BLANK", background: { color: BG } });

// 公共：内容页标题
function contentSlide(kicker, title, accentWord) {
  const s = pptx.addSlide({ master: "CONTENT" });
  s.addText(kicker, { x: I(60), y: P(56), w: I(400), h: P(24), fontSize: 11, color: KICKER, fontFace: FH, charSpacing: 2 });
  if (accentWord) {
    const i = title.indexOf(accentWord);
    s.addText(
      [
        { text: title.slice(0, i), options: { color: INK } },
        { text: accentWord, options: { color: ACCENT, bold: true } },
        { text: title.slice(i + accentWord.length), options: { color: INK } },
      ],
      { x: I(60), y: P(84), w: I(1160), h: P(44), fontSize: 24, bold: true, fontFace: FH, valign: "middle" },
    );
  } else {
    s.addText(title, { x: I(60), y: P(84), w: I(1160), h: P(44), fontSize: 24, bold: true, color: INK, fontFace: FH, valign: "middle" });
  }
  return s;
}
function footer(s, n) {
  s.addText(String(n).padStart(2, "0"), { x: I(1180), y: P(670), w: I(40), h: P(24), fontSize: 11, color: MUTED, fontFace: FN, align: "right" });
}
// 结论条
function conclusionBar(s, text, y = 600) {
  s.addShape(pptx.ShapeType.rect, { x: I(60), y: P(y), w: I(1160), h: P(40), fill: { color: ACCENT }, line: { color: ACCENT } });
  s.addText(text, { x: I(80), y: P(y), w: I(1120), h: P(40), fontSize: 14, bold: true, color: BG, fontFace: FH, valign: "middle" });
}
// 卡片
function card(s, x, y, w, h, opts = {}) {
  s.addShape(pptx.ShapeType.roundRect, {
    x: I(x), y: P(y), w: I(w), h: P(h),
    fill: { color: opts.fill || SURFACE }, line: { color: opts.line || LINE, width: 1 },
    rectRadius: 0.08,
  });
}

// ===== 1. 封面 =====
{
  const s = pptx.addSlide({ master: "BLANK" });
  // 装饰：右上角发光弧
  s.addShape(pptx.ShapeType.ellipse, { x: I(900), y: P(-200), w: I(600), h: P(600), fill: { color: ACCENT, transparency: 88 }, line: { color: ACCENT, transparency: 100 } });
  s.addShape(pptx.ShapeType.ellipse, { x: I(1000), y: P(-100), w: I(400), h: P(400), fill: { color: KICKER, transparency: 92 }, line: { color: KICKER, transparency: 100 } });
  s.addText("PHYSICS SIMULATION · 89 RUNS · 15 SPLITTERS", { x: I(60), y: P(150), w: I(800), h: P(24), fontSize: 12, color: KICKER, fontFace: FN, charSpacing: 3 });
  s.addText("核桃分料机构", { x: I(60), y: P(190), w: I(900), h: P(110), fontSize: 64, bold: true, color: INK, fontFace: FH, valign: "middle" });
  s.addText("仿真实验报告", { x: I(60), y: P(300), w: I(900), h: P(110), fontSize: 64, bold: true, color: ACCENT, fontFace: FH, valign: "middle" });
  s.addText("基于 Cannon.js 刚体物理的 15 种分料器、89 组对比实验", { x: I(60), y: P(430), w: I(900), h: P(32), fontSize: 20, color: SEC, fontFace: FH });
  // 三个关键数字
  const nums = [["1.1%", "低密度最优"], ["9.0%", "高密度最优"], ["89", "组实验"]];
  nums.forEach(([n, l], i) => {
    const x = 60 + i * 300;
    s.addText(n, { x: I(x), y: P(510), w: I(200), h: P(64), fontSize: 40, bold: true, color: i === 1 ? ACCENT : INK, fontFace: FN, valign: "bottom" });
    s.addText(l, { x: I(x), y: P(580), w: I(200), h: P(24), fontSize: 13, color: MUTED, fontFace: FH });
  });
  s.addText("2026 年 12 月", { x: I(900), y: P(650), w: I(320), h: P(24), fontSize: 13, color: MUTED, fontFace: FH, align: "right" });
}

// ===== 2. 目录 =====
{
  const s = pptx.addSlide({ master: "BLANK" });
  s.addText("目录", { x: I(60), y: P(80), w: I(400), h: P(64), fontSize: 40, bold: true, color: INK, fontFace: FH });
  s.addText("CONTENTS", { x: I(60), y: P(148), w: I(400), h: P(24), fontSize: 12, color: KICKER, fontFace: FN, charSpacing: 3 });
  const items = [
    ["01", "问题与目标", "紧密出料是什么、怎么衡量"],
    ["02", "实验方法", "仿真平台、失败率口径、两种工况"],
    ["03", "阶段一：低密度工况", "11 种机构对比，圆柱 Φ14 胜出"],
    ["04", "三条关键发现", "静态优于主动、前缘决定成败、尾流是缓冲"],
    ["05", "阶段二：高密度工况", "三轮 78 组，宽体矩形 9.0%"],
    ["06", "结论与建议", "推荐方案、不要用的清单、下一步"],
  ];
  items.forEach(([n, t, d], i) => {
    const y = 200 + i * 72;
    s.addText(n, { x: I(60), y: P(y), w: I(60), h: P(40), fontSize: 28, bold: true, color: ACCENT, fontFace: FN, valign: "middle" });
    s.addText(t, { x: I(130), y: P(y), w: I(420), h: P(40), fontSize: 20, bold: true, color: INK, fontFace: FH, valign: "middle" });
    s.addText(d, { x: I(560), y: P(y), w: I(660), h: P(40), fontSize: 14, color: MUTED, fontFace: FH, valign: "middle" });
    if (i < items.length - 1) s.addShape(pptx.ShapeType.line, { x: I(60), y: P(y + 56), w: I(1160), h: 0, line: { color: LINE, width: 0.5 } });
  });
}

// ===== 3. 问题与目标 =====
{
  const s = contentSlide("01 问题与目标", "紧密出料：相邻两粒几乎同时到达同一条带", "紧密出料");
  card(s, 60, 160, 340, 440, { fill: ACCENT, line: ACCENT });
  s.addText("为什么\n是个问题", { x: I(90), y: P(190), w: I(280), h: P(100), fontSize: 28, bold: true, color: BG, fontFace: FH });
  s.addText("后端分选 / 装袋工序来不及处理，整线产能被单点卡住。", { x: I(90), y: P(300), w: I(280), h: P(200), fontSize: 15, color: BG, fontFace: FH, valign: "top" });
  // 右侧：目标 + 指标
  s.addText("目标", { x: I(440), y: P(160), w: I(400), h: P(32), fontSize: 18, bold: true, color: INK, fontFace: FH });
  const goals = [
    "失败率最低的分料器结构与参数",
    "A/B 两路各约 50%，吞吐不下降",
    "覆盖实际工况：上料间隔 0.3 s",
  ];
  goals.forEach((g, i) => {
    s.addShape(pptx.ShapeType.ellipse, { x: I(440), y: P(208 + i * 36), w: I(10), h: P(10), fill: { color: ACCENT }, line: { color: ACCENT } });
    s.addText(g, { x: I(464), y: P(196 + i * 36), w: I(756), h: P(32), fontSize: 16, color: BODY, fontFace: FH, valign: "middle" });
  });
  s.addText("评价指标", { x: I(440), y: P(320), w: I(400), h: P(32), fontSize: 18, bold: true, color: INK, fontFace: FH });
  const rows = [
    [{ text: "指标", options: { bold: true, color: BG, fill: { color: ACCENT } } }, { text: "定义", options: { bold: true, color: BG, fill: { color: ACCENT } } }, { text: "目标", options: { bold: true, color: BG, fill: { color: ACCENT } } }],
    ["出料失败率", "同通道相邻两粒间隔 < 0.2 s 的占比", "越低越好"],
    ["A/B 分料比", "A 通道出料占比", "接近 50%"],
    ["吞吐量", "每分钟出料数", "不低于基线"],
    ["丢失 / 堵塞", "掉出设备 / 卡住的粒数", "0"],
  ];
  s.addTable(rows, {
    x: I(440), y: P(360), w: I(780), h: P(200),
    fontSize: 13, fontFace: FH, color: BODY, border: { color: LINE, pt: 0.5 },
    fill: { color: SURFACE }, valign: "middle", margin: 6,
  });
  footer(s, 3);
}

// ===== 4. 实验方法（流程链）=====
{
  const s = contentSlide("02 实验方法", "四步走：仿真 → 判定 → 统计 → 对比", "四步走");
  const steps = [
    ["01", "刚体物理仿真", "Cannon.js，球体 + Trimesh 滑道\n1/60 s 步长，4 子步防穿透"],
    ["02", "出料判定", "质心越过出料带末端即计数\n按 z 坐标分 A / B 通道"],
    ["03", "失败率口径", "同通道相邻两粒 < 0.2 s\n两粒都算失败，全程累计"],
    ["04", "两种工况", "低密度 ≈85 粒/min\n高密度 ≈195 粒/min（生产工况）"],
  ];
  steps.forEach(([n, t, d], i) => {
    const x = 60 + i * 295;
    card(s, x, 180, 265, 220);
    s.addText(n, { x: I(x + 20), y: P(196), w: I(60), h: P(40), fontSize: 28, bold: true, color: ACCENT, fontFace: FN });
    s.addText(t, { x: I(x + 20), y: P(240), w: I(225), h: P(36), fontSize: 17, bold: true, color: INK, fontFace: FH });
    s.addText(d, { x: I(x + 20), y: P(284), w: I(225), h: P(100), fontSize: 13, color: SEC, fontFace: FH, valign: "top", lineSpacingMultiple: 1.4 });
    if (i < 3) s.addShape(pptx.ShapeType.chevron, { x: I(x + 272), y: P(278), w: I(20), h: P(24), fill: { color: ACCENT }, line: { color: ACCENT } });
  });
  s.addText("可复现", { x: I(60), y: P(440), w: I(200), h: P(32), fontSize: 16, bold: true, color: INK, fontFace: FH });
  s.addText("每组独立从零开始跑 600 秒，89 组数据以 JSON 存档，报告脚本自动汇总。Web 端与命令行共用同一套物理核心与失败率算法。", { x: I(60), y: P(476), w: I(1160), h: P(60), fontSize: 15, color: BODY, fontFace: FH, valign: "top", lineSpacingMultiple: 1.5 });
  footer(s, 4);
}

// ===== 5. 阶段一：低密度 11 种对比 =====
{
  const s = contentSlide("03 阶段一 · 低密度工况", "11 种机构：圆柱 1.1% 最优，主动机构全差", "圆柱 1.1%");
  s.addChart(pptx.ChartType.bar, [{ name: "失败率", labels: ["圆柱 Φ14", "方形柱", "椭圆", "菱形", "双圆柱", "横向椭圆", "摆动挡板", "双闸门", "摆动凸轮", "鱼嘴形", "水滴翼型"], values: [1.1, 1.7, 2.5, 2.6, 3.1, 3.8, 5.2, 7.7, 9.5, 3.9, 12.4] }], {
    x: I(60), y: P(150), w: I(760), h: P(480),
    barDir: "bar", chartColors: [ACCENT], showValue: true, dataLabelFontSize: 11, dataLabelColor: BODY, dataLabelFontFace: FN,
    catAxisLabelFontSize: 12, catAxisLabelColor: BODY, catAxisLabelFontFace: FH,
    valAxisLabelFontSize: 11, valAxisLabelColor: MUTED, valAxisLabelFontFace: FN, valAxisMaxVal: 14,
    valAxisLineShow: false, catAxisLineShow: true, catAxisLineColor: LINE,
    showLegend: false, showTitle: false, plotArea: { fill: { color: BG } },
  });
  s.addText("静态 ≫ 主动", { x: I(860), y: P(170), w: I(360), h: P(36), fontSize: 22, bold: true, color: ACCENT, fontFace: FH });
  s.addText("圆柱 1.1%，比最差的凸轮（9.5%）低 8 倍。所有会动的机构都在 5% 以上。", { x: I(860), y: P(212), w: I(360), h: P(80), fontSize: 14, color: BODY, fontFace: FH, valign: "top", lineSpacingMultiple: 1.5 });
  s.addText("仿生流线型反而差", { x: I(860), y: P(320), w: I(360), h: P(36), fontSize: 22, bold: true, color: INK, fontFace: FH });
  s.addText("水滴翼型 12.4% 垫底，鱼嘴 3.9% 是假象（92% 走 B 侧）。", { x: I(860), y: P(362), w: I(360), h: P(80), fontSize: 14, color: BODY, fontFace: FH, valign: "top", lineSpacingMultiple: 1.5 });
  s.addText("结论", { x: I(860), y: P(470), w: I(360), h: P(32), fontSize: 16, bold: true, color: KICKER, fontFace: FH });
  s.addText("方向对了：静态、圆钝、大尺寸。接下来看为什么。", { x: I(860), y: P(506), w: I(360), h: P(60), fontSize: 14, color: SEC, fontFace: FH, valign: "top", lineSpacingMultiple: 1.5 });
  footer(s, 5);
}

// ===== 6. 发现 1：静态 ≫ 主动 =====
{
  const s = contentSlide("04 发现 1", "密度越高，主动机构崩得越狠", "崩得越狠");
  // 两个大数字
  card(s, 60, 170, 560, 300, { fill: SURFACE });
  s.addText("1.1%", { x: I(90), y: P(190), w: I(500), h: P(120), fontSize: 72, bold: true, color: ACCENT, fontFace: FN, valign: "middle" });
  s.addText("静态圆柱 · 低密度", { x: I(90), y: P(320), w: I(500), h: P(28), fontSize: 16, color: INK, fontFace: FH });
  s.addText("换成高密度也只到 9.9%", { x: I(90), y: P(356), w: I(500), h: P(28), fontSize: 14, color: SEC, fontFace: FH });
  s.addText("稳定，不随工况剧烈变化", { x: I(90), y: P(400), w: I(500), h: P(40), fontSize: 14, color: MUTED, fontFace: FH });

  card(s, 660, 170, 560, 300, { fill: SURFACE });
  s.addText("44.7%", { x: I(690), y: P(190), w: I(500), h: P(120), fontSize: 72, bold: true, color: RED, fontFace: FN, valign: "middle" });
  s.addText("摆动挡板 · 高密度", { x: I(690), y: P(320), w: I(500), h: P(28), fontSize: 16, color: INK, fontFace: FH });
  s.addText("低密度时还有 5.2%，密度一翻就崩", { x: I(690), y: P(356), w: I(500), h: P(28), fontSize: 14, color: SEC, fontFace: FH });
  s.addText("还把 29–64 粒料扫出了滑道", { x: I(690), y: P(400), w: I(500), h: P(40), fontSize: 14, color: MUTED, fontFace: FH });

  s.addText("为什么", { x: I(60), y: P(500), w: I(200), h: P(32), fontSize: 16, bold: true, color: KICKER, fontFace: FH });
  s.addText("运动部件扫过时必然「推」料，会把相邻两粒一起推入同一通道——这恰恰是紧密出料的定义。料流越密，越来不及让开。", { x: I(60), y: P(536), w: I(1160), h: P(50), fontSize: 15, color: BODY, fontFace: FH, valign: "top", lineSpacingMultiple: 1.5 });
  footer(s, 6);
}

// ===== 7. 发现 2：前缘形状 =====
{
  const s = contentSlide("04 发现 2", "关键不是边数，是前缘朝向", "前缘朝向");
  // 左：平直前缘
  card(s, 60, 170, 560, 380);
  s.addText("平直前缘", { x: I(90), y: P(190), w: I(500), h: P(36), fontSize: 20, bold: true, color: ACCENT, fontFace: FH });
  s.addShape(pptx.ShapeType.rect, { x: I(90), y: P(250), w: I(120), h: P(120), fill: { color: SURFACE }, line: { color: ACCENT, width: 2 } });
  s.addText("矩形", { x: I(90), y: P(380), w: I(120), h: P(24), fontSize: 12, color: MUTED, fontFace: FH, align: "center" });
  s.addShape(pptx.ShapeType.hexagon, { x: I(240), y: P(250), w: I(120), h: P(120), fill: { color: SURFACE }, line: { color: ACCENT, width: 2 } });
  s.addText("六边形", { x: I(240), y: P(380), w: I(120), h: P(24), fontSize: 12, color: MUTED, fontFace: FH, align: "center" });
  s.addText("9.0%", { x: I(400), y: P(250), w: I(200), h: P(80), fontSize: 44, bold: true, color: ACCENT, fontFace: FN, valign: "middle" });
  s.addText("9.2%", { x: I(400), y: P(330), w: I(200), h: P(60), fontSize: 32, bold: true, color: ACCENT, fontFace: FN, valign: "middle" });
  s.addText("料流撞到平面后向两侧均匀分开", { x: I(90), y: P(420), w: I(500), h: P(60), fontSize: 14, color: SEC, fontFace: FH, valign: "top" });

  // 右：尖锐前缘
  card(s, 660, 170, 560, 380);
  s.addText("尖锐前缘", { x: I(690), y: P(190), w: I(500), h: P(36), fontSize: 20, bold: true, color: RED, fontFace: FH });
  s.addShape(pptx.ShapeType.octagon, { x: I(690), y: P(250), w: I(120), h: P(120), fill: { color: SURFACE }, line: { color: RED, width: 2 } });
  s.addText("八边形（顶点朝前）", { x: I(680), y: P(380), w: I(140), h: P(24), fontSize: 11, color: MUTED, fontFace: FH, align: "center" });
  s.addShape(pptx.ShapeType.triangle, { x: I(850), y: P(250), w: I(120), h: P(120), fill: { color: SURFACE }, line: { color: RED, width: 2 }, rotate: 270 });
  s.addText("鱼嘴形", { x: I(850), y: P(380), w: I(120), h: P(24), fontSize: 12, color: MUTED, fontFace: FH, align: "center" });
  s.addText("24.5%", { x: I(1000), y: P(250), w: I(200), h: P(80), fontSize: 44, bold: true, color: RED, fontFace: FN, valign: "middle" });
  s.addText("31.4%", { x: I(1000), y: P(330), w: I(200), h: P(60), fontSize: 32, bold: true, color: RED, fontFace: FN, valign: "middle" });
  s.addText("尖角把料流劈偏，A/B 严重失衡", { x: I(690), y: P(420), w: I(500), h: P(60), fontSize: 14, color: SEC, fontFace: FH, valign: "top" });

  conclusionBar(s, "结论：八边形比六边形差一倍多——几何库默认让八边形顶点落在正前方，六边形正前方是平边", 580);
  footer(s, 7);
}

// ===== 8. 发现 3：尾流是缓冲带 =====
{
  const s = contentSlide("04 发现 3", "反直觉：流线型越好，分料越差", "分料越差");
  s.addText("12.4%", { x: I(60), y: P(180), w: I(600), h: P(160), fontSize: 96, bold: true, color: RED, fontFace: FN, valign: "middle" });
  s.addText("水滴翼型 · 低密度失败率", { x: I(60), y: P(340), w: I(600), h: P(32), fontSize: 18, color: SEC, fontFace: FH });
  s.addText("vs", { x: I(60), y: P(400), w: I(600), h: P(48), fontSize: 32, bold: true, color: MUTED, fontFace: FN });
  s.addText("1.1%", { x: I(60), y: P(450), w: I(600), h: P(120), fontSize: 72, bold: true, color: ACCENT, fontFace: FN, valign: "middle" });
  s.addText("圆柱 · 同工况", { x: I(60), y: P(570), w: I(600), h: P(32), fontSize: 18, color: SEC, fontFace: FH });

  card(s, 720, 180, 500, 440, { fill: SURFACE });
  s.addText("为什么", { x: I(750), y: P(200), w: I(440), h: P(36), fontSize: 20, bold: true, color: ACCENT, fontFace: FH });
  s.addText("圆柱后方的低速回流区是「缓冲带」——颗粒绕过圆柱先减速，再被后续料推走，天然形成间隔。", { x: I(750), y: P(248), w: I(440), h: P(120), fontSize: 15, color: BODY, fontFace: FH, valign: "top", lineSpacingMultiple: 1.6 });
  s.addText("水滴的尖尾把缓冲区削掉了，颗粒贴着流线快速滑过，反而更容易并排。", { x: I(750), y: P(380), w: I(440), h: P(110), fontSize: 15, color: BODY, fontFace: FH, valign: "top", lineSpacingMultiple: 1.6 });
  s.addText("与颗粒流文献一致：障碍物靠稀释密度，不靠导流。", { x: I(750), y: P(510), w: I(440), h: P(80), fontSize: 14, color: KICKER, fontFace: FH, valign: "top", lineSpacingMultiple: 1.5 });
  footer(s, 8);
}

// ===== 9. 阶段二：圆柱直径扫描 =====
{
  const s = contentSlide("05 阶段二 · 高密度工况", "圆柱直径：Φ20 触底 9.9%，再大回升", "Φ20 触底 9.9%");
  s.addChart(pptx.ChartType.line, [{ name: "失败率", labels: ["Φ8", "Φ10", "Φ12", "Φ14", "Φ16", "Φ18", "Φ20", "Φ22", "Φ24", "Φ26"], values: [16.6, 14.4, 14.3, 11.2, 10.7, 10.9, 9.9, 10.6, 11.4, 10.9] }], {
    x: I(60), y: P(150), w: I(760), h: P(480),
    chartColors: [ACCENT], lineSize: 3, lineDataSymbol: "circle", lineDataSymbolSize: 8, showValue: true,
    dataLabelFontSize: 11, dataLabelColor: BODY, dataLabelFontFace: FN, dataLabelPosition: "t",
    catAxisLabelFontSize: 12, catAxisLabelColor: BODY, catAxisLabelFontFace: FN,
    valAxisLabelFontSize: 11, valAxisLabelColor: MUTED, valAxisLabelFontFace: FN, valAxisMinVal: 8, valAxisMaxVal: 18,
    valAxisLineShow: false, catAxisLineShow: true, catAxisLineColor: LINE,
    showLegend: false, showTitle: false, plotArea: { fill: { color: BG } },
  });
  s.addText("Φ20 是甜点", { x: I(860), y: P(170), w: I(360), h: P(36), fontSize: 22, bold: true, color: ACCENT, fontFace: FH });
  s.addText("主槽 30cm，Φ20 两侧各留 5cm。再大两侧过窄，核桃过不去，失败率回升。", { x: I(860), y: P(212), w: I(360), h: P(100), fontSize: 14, color: BODY, fontFace: FH, valign: "top", lineSpacingMultiple: 1.5 });
  s.addText("位移也没用", { x: I(860), y: P(330), w: I(360), h: P(36), fontSize: 22, bold: true, color: INK, fontFace: FH });
  s.addText("Φ20 前后挪 4 / 8 cm 都变差（13%+），原位最好。", { x: I(860), y: P(372), w: I(360), h: P(80), fontSize: 14, color: BODY, fontFace: FH, valign: "top", lineSpacingMultiple: 1.5 });
  s.addText("与低密度不同", { x: I(860), y: P(470), w: I(360), h: P(36), fontSize: 22, bold: true, color: INK, fontFace: FH });
  s.addText("低密度最优是 Φ14，高密度移到 Φ20。最优尺寸随产能变。", { x: I(860), y: P(512), w: I(360), h: P(80), fontSize: 14, color: SEC, fontFace: FH, valign: "top", lineSpacingMultiple: 1.5 });
  footer(s, 9);
}

// ===== 10. 阶段二：宽体矩形突破 =====
{
  const s = contentSlide("05 阶段二 · 新形状", "宽体矩形 9.0%：比圆柱再降 1 个点", "宽体矩形 9.0%");
  s.addText("9.0%", { x: I(60), y: P(160), w: I(520), h: P(150), fontSize: 88, bold: true, color: ACCENT, fontFace: FN, valign: "middle" });
  s.addText("宽体矩形 20 × 1.3", { x: I(60), y: P(310), w: I(520), h: P(32), fontSize: 20, bold: true, color: INK, fontFace: FH });
  s.addText("纵向 20cm × 横向 26cm，立在分叉口", { x: I(60), y: P(346), w: I(520), h: P(28), fontSize: 14, color: SEC, fontFace: FH });
  // 示意：矩形 vs 圆
  s.addShape(pptx.ShapeType.rect, { x: I(60), y: P(400), w: I(130), h: P(170), fill: { color: SURFACE }, line: { color: ACCENT, width: 2 } });
  s.addText("矩形", { x: I(60), y: P(576), w: I(130), h: P(24), fontSize: 12, color: MUTED, fontFace: FH, align: "center" });
  s.addShape(pptx.ShapeType.ellipse, { x: I(230), y: P(415), w: I(130), h: P(130), fill: { color: SURFACE }, line: { color: LINE, width: 2 } });
  s.addText("圆柱 Φ20", { x: I(230), y: P(576), w: I(130), h: P(24), fontSize: 12, color: MUTED, fontFace: FH, align: "center" });
  s.addText("横向铺得更开，两侧分离更均匀", { x: I(400), y: P(440), w: I(180), h: P(100), fontSize: 14, color: SEC, fontFace: FH, valign: "top" });

  const rows = [
    [{ text: "指标", options: { bold: true, color: BG, fill: { color: ACCENT } } }, { text: "原方案 Φ14", options: { bold: true, color: BG, fill: { color: ACCENT } } }, { text: "宽体矩形", options: { bold: true, color: BG, fill: { color: ACCENT } } }, { text: "改善", options: { bold: true, color: BG, fill: { color: ACCENT } } }],
    ["失败率", "11.2%", { text: "9.0%", options: { bold: true, color: ACCENT } }, "−2.2pp"],
    ["A/B 分料比", "47%", { text: "51%", options: { bold: true, color: ACCENT } }, "更均衡"],
    ["吞吐量", "202/min", "194/min", "持平"],
  ];
  s.addTable(rows, { x: I(640), y: P(180), w: I(580), h: P(170), fontSize: 14, fontFace: FH, color: BODY, border: { color: LINE, pt: 0.5 }, fill: { color: SURFACE }, valign: "middle", margin: 8 });
  s.addText("次选", { x: I(640), y: P(390), w: I(300), h: P(32), fontSize: 18, bold: true, color: INK, fontFace: FH });
  s.addText("六边形 Φ24 → 9.2%", { x: I(640), y: P(426), w: I(580), h: P(28), fontSize: 15, color: BODY, fontFace: FH });
  s.addText("圆柱 Φ20 → 9.9%（加工最容易）", { x: I(640), y: P(458), w: I(580), h: P(28), fontSize: 15, color: BODY, fontFace: FH });
  s.addText("横向椭圆 14×1.6 → 10.0%（吞吐最高）", { x: I(640), y: P(490), w: I(580), h: P(28), fontSize: 15, color: BODY, fontFace: FH });
  footer(s, 10);
}

// ===== 11. 结构型分料器失败 =====
{
  const s = contentSlide("05 阶段二 · 第三轮", "四种新结构全部失败：没有一个进 19% 以内", "全部失败");
  const rows = [
    [{ text: "结构", options: { bold: true, color: BG, fill: { color: ACCENT } } }, { text: "灵感来源", options: { bold: true, color: BG, fill: { color: ACCENT } } }, { text: "失败率", options: { bold: true, color: BG, fill: { color: ACCENT } } }, { text: "A 占比", options: { bold: true, color: BG, fill: { color: ACCENT } } }, { text: "失败原因", options: { bold: true, color: BG, fill: { color: ACCENT } } }],
    ["斜置矩形", "最优矩形旋转 ±15°/30°", { text: "40.1%", options: { bold: true, color: RED } }, { text: "0% / 100%", options: { bold: true, color: RED } }, "旋转成斜面，料全走一侧"],
    ["双矩形", "工业双通道 / 鱼鳃", { text: "35.0%", options: { bold: true, color: RED } }, "84–90%", "中缝集中料流撞脊偏流"],
    ["V 形导流", "漏斗 / Murray 分叉", { text: "29.4%", options: { bold: true, color: RED } }, "50%", "均衡但 V 内堆积"],
    ["梳齿", "分流棒阵列专利", { text: "19.4%", options: { bold: true, color: RED } }, "51%", "齿距越小越差"],
  ];
  s.addTable(rows, { x: I(60), y: P(160), w: I(1160), h: P(300), fontSize: 14, fontFace: FH, color: BODY, border: { color: LINE, pt: 0.5 }, fill: { color: SURFACE }, valign: "middle", margin: 8 });
  s.addText("梳齿的齿距规律", { x: I(60), y: P(480), w: I(400), h: P(32), fontSize: 16, bold: true, color: KICKER, fontFace: FH });
  s.addText("齿距 8.7cm → 19.4%   |   齿距 5cm → 25–29%   |   3 齿宽 20cm → 48.1%", { x: I(60), y: P(516), w: I(1160), h: P(32), fontSize: 14, color: SEC, fontFace: FN });
  conclusionBar(s, "结论：高密度下「单个大尺寸、平直前缘、静态障碍物」是最优拓扑，多部件组合都引入偏流面或狭窄通道", 570);
  footer(s, 11);
}

// ===== 12. 三轮总排名 =====
{
  const s = contentSlide("05 阶段二 · 总排名", "78 组，最优始终是最简单的那个", "最简单的那个");
  const rows = [
    [{ text: "排名", options: { bold: true, color: BG, fill: { color: ACCENT } } }, { text: "分料器", options: { bold: true, color: BG, fill: { color: ACCENT } } }, { text: "失败率", options: { bold: true, color: BG, fill: { color: ACCENT } } }, { text: "A 占比", options: { bold: true, color: BG, fill: { color: ACCENT } } }, { text: "吞吐", options: { bold: true, color: BG, fill: { color: ACCENT } } }],
    [{ text: "1", options: { bold: true, color: ACCENT } }, { text: "宽体矩形 20×1.3", options: { bold: true } }, { text: "9.0%", options: { bold: true, color: ACCENT } }, "51%", "194/min"],
    [{ text: "2", options: { bold: true } }, "六边形 Φ24", "9.2%", "51%", "184/min"],
    [{ text: "3", options: { bold: true } }, "圆柱 Φ20", "9.9%", "51%", "186/min"],
    ["4", "横向椭圆 14×1.6", "10.0%", "53%", "200/min"],
    ["5", "方形柱 18", "10.2%", "51%", "200/min"],
    ["…", { text: "第三轮新结构", options: { color: RED } }, { text: "≥19.4%", options: { color: RED } }, "—", "—"],
  ];
  s.addTable(rows, { x: I(60), y: P(160), w: I(1160), h: P(340), fontSize: 15, fontFace: FH, color: BODY, border: { color: LINE, pt: 0.5 }, fill: { color: SURFACE }, valign: "middle", margin: 8 });
  s.addText("三轮共试 15 种机构、89 组参数。前 5 名差距在波动范围内，第 6 名开始断崖式上升。", { x: I(60), y: P(520), w: I(1160), h: P(40), fontSize: 15, color: SEC, fontFace: FH });
  footer(s, 12);
}

// ===== 13. 结论与建议 =====
{
  const s = contentSlide("06 结论与建议", "落地：换一块矩形，失败率降 20%", "降 20%");
  const cards = [
    ["推荐", "宽体矩形 20×1.3", "9.0%", "纵向 20 × 横向 26cm，A/B 51%，吞吐 194/min。比原 Φ14 降 2.2pp。", ACCENT],
    ["次选", "圆柱 Φ20", "9.9%", "加工最容易，9.9% 与 9.0% 在波动范围内。想稳妥就选这个。", INK],
    ["不要用", "主动 / 尖锐 / 多部件", "≥19%", "挡板 32–45%、双闸门 35%、鱼嘴 31%、八边形 24%、斜置 40%。", RED],
  ];
  cards.forEach(([k, t, n, d, c], i) => {
    const x = 60 + i * 395;
    card(s, x, 160, 370, 380);
    s.addText(k, { x: I(x + 24), y: P(180), w: I(320), h: P(24), fontSize: 12, color: KICKER, fontFace: FH, charSpacing: 2 });
    s.addText(t, { x: I(x + 24), y: P(210), w: I(320), h: P(36), fontSize: 17, bold: true, color: INK, fontFace: FH });
    s.addText(n, { x: I(x + 24), y: P(260), w: I(320), h: P(80), fontSize: 44, bold: true, color: c, fontFace: FN, valign: "middle" });
    s.addText(d, { x: I(x + 24), y: P(360), w: I(320), h: P(160), fontSize: 13, color: SEC, fontFace: FH, valign: "top", lineSpacingMultiple: 1.5 });
  });
  conclusionBar(s, "下一步：9.0% 已接近主槽 30cm 的极限；主槽加宽到 40cm 后挡墙可做到 30cm+，预计再降 1–2pp", 570);
  footer(s, 13);
}

// ===== 14. 结尾 =====
{
  const s = pptx.addSlide({ master: "BLANK" });
  s.addShape(pptx.ShapeType.ellipse, { x: I(-200), y: P(400), w: I(700), h: P(700), fill: { color: ACCENT, transparency: 90 }, line: { color: ACCENT, transparency: 100 } });
  s.addText("结构越简单，", { x: I(60), y: P(200), w: I(1160), h: P(90), fontSize: 48, bold: true, color: INK, fontFace: FH });
  s.addText("分料越均匀。", { x: I(60), y: P(290), w: I(1160), h: P(90), fontSize: 48, bold: true, color: ACCENT, fontFace: FH });
  s.addText("15 种机构、89 组实验、10 小时仿真，最优解是最简单的那一块矩形。", { x: I(60), y: P(420), w: I(900), h: P(32), fontSize: 18, color: SEC, fontFace: FH });
  s.addText("核桃分料机构仿真实验 · 2026 年 12 月", { x: I(60), y: P(620), w: I(800), h: P(28), fontSize: 14, color: MUTED, fontFace: FH });
}

const out = "核桃分料机构仿真实验报告.pptx";
await pptx.writeFile({ fileName: out });
console.log("PPTX written:", out, "slides:", pptx.slides.length);
