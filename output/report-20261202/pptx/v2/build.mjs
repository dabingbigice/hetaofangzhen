// 生成 02–14 页 HTML（科技感）
import { writeFileSync } from "node:fs";

const HEAD = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><link rel="stylesheet" href="style.css"></head><body>
<div class="grid"></div><div class="hud-top"></div>
<div class="corner tl"></div><div class="corner br"></div>
<div class="tag tl">[ WALNUT SPLITTER LAB ]</div>`;
const FOOT = `<div class="brand">WALNUT SPLITTER / SIMULATION REPORT</div></body></html>`;
const pageNo = (n) => `<div class="pageno num">${String(n).padStart(2, "0")} / 14</div>`;
const head = (kicker, title, sub = "") => `<div class="head"><div class="kicker">${kicker}</div><div class="h-title">${title}</div>${sub ? `<div class="h-sub">${sub}</div>` : ""}<div class="rule"></div></div>`;

const pages = {};

// ===== 02 目录 =====
{
  const items = [
    ["01", "问题与目标", "紧密出料是什么、怎么衡量"],
    ["02", "实验方法", "仿真平台 / 失败率口径 / 两种工况"],
    ["03", "阶段一 · 低密度工况", "11 种机构对比，圆柱 Φ14 胜出"],
    ["04", "三条关键发现", "静态优于主动 / 前缘决定成败 / 尾流缓冲"],
    ["05", "阶段二 · 高密度工况", "三轮 78 组，宽体矩形 9.0%"],
    ["06", "结论与建议", "推荐方案 / 不要用的清单 / 下一步"],
  ];
  const rows = items.map(([n, t, d], i) => `
    <div style="display:flex;align-items:center;padding:17px 0;border-bottom:1px solid rgba(0,212,255,.08)">
      <div class="num glow" style="width:70px;font-size:32px">${n}</div>
      <div style="width:430px;font-size:22px;font-weight:700">${t}</div>
      <div style="flex:1;font-size:15px;color:var(--muted)">${d}</div>
    </div>`).join("");
  pages["02"] = `${HEAD}<div class="tag tr num">CONTENTS</div>
  ${head("CONTENTS", "目录", "从问题出发，经过三阶段实验，收敛到最优解")}
  <div style="position:absolute;left:60px;right:60px;top:230px">${rows}</div>
  ${pageNo(2)}${FOOT}`;
}

// ===== 03 问题与目标 =====
{
  pages["03"] = `${HEAD}<div class="tag tr num">01 / BACKGROUND</div>
  ${head("01 / 问题与目标", "紧密出料：相邻两粒几乎同时到达同一条带", "后端分选 / 装袋工序来不及处理，整线产能被单点卡住")}
  <div class="panel" style="position:absolute;left:60px;top:250px;width:330px;height:330px;padding:26px;background:linear-gradient(160deg,rgba(0,212,255,.14),rgba(0,212,255,.03))">
    <div class="p-title">为什么是个问题</div>
    <div style="margin-top:18px;font-size:16px;line-height:1.9;color:var(--ink)">
      核桃经振动盘上料、上料带进入人字形滑道，<span class="glow">分叉口的分料器</span>决定两路料流是否均匀、间隔是否拉开。
    </div>
  </div>
  <div style="position:absolute;left:430px;top:250px;width:790px">
    <div style="font-size:17px;font-weight:700;color:var(--cyan);letter-spacing:2px">目标</div>
    <div style="margin-top:14px;font-size:16px;line-height:2.1;color:var(--ink)">
      ▸ 失败率最低的分料器结构与参数<br>
      ▸ A/B 两路各约 50%，吞吐不下降<br>
      ▸ 覆盖实际工况：上料间隔 0.3 s
    </div>
    <div style="margin-top:22px;font-size:17px;font-weight:700;color:var(--cyan);letter-spacing:2px">评价指标</div>
    <table class="t" style="margin-top:12px">
      <tr><th>指标</th><th>定义</th><th>目标</th></tr>
      <tr><td>出料失败率</td><td>同通道相邻两粒间隔 &lt; 0.2 s 的占比</td><td class="c">越低越好</td></tr>
      <tr><td>A/B 分料比</td><td>A 通道出料占比</td><td class="c">接近 50%</td></tr>
      <tr><td>吞吐量</td><td>每分钟出料数</td><td class="c">不低于基线</td></tr>
      <tr><td>丢失 / 堵塞</td><td>掉出设备 / 卡住的粒数</td><td class="c">0</td></tr>
    </table>
  </div>
  ${pageNo(3)}${FOOT}`;
}

// ===== 04 实验方法 =====
{
  const steps = [
    ["01", "刚体物理仿真", "Cannon.js，球体 + Trimesh 滑道，1/60 s 步长、4 子步防穿透"],
    ["02", "出料判定", "质心越过出料带末端即计数，按 z 坐标分 A / B 通道"],
    ["03", "失败率口径", "同通道相邻两粒 < 0.2 s，两粒都算失败，全程累计"],
    ["04", "两种工况", "低密度 ≈85 粒/min；高密度 ≈195 粒/min（生产工况）"],
  ];
  const chain = steps.map(([n, t, d], i) => `
    <div class="panel" style="width:265px;height:230px;padding:20px;position:relative">
      <div class="num glow" style="font-size:30px">${n}</div>
      <div style="font-size:17px;font-weight:700;margin-top:10px">${t}</div>
      <div style="font-size:13px;color:var(--muted);line-height:1.8;margin-top:12px">${d}</div>
      ${i < 3 ? `<div style="position:absolute;right:-26px;top:100px;color:var(--cyan);font-size:26px">▸</div>` : ""}
    </div>`).join("");
  pages["04"] = `${HEAD}<div class="tag tr num">02 / METHOD</div>
  ${head("02 / 实验方法", "四步走：仿真 → 判定 → 统计 → 对比", "物理与渲染共用同一份几何，确保所见即所测")}
  <div style="position:absolute;left:60px;top:250px;display:flex;gap:30px">${chain}</div>
  <div class="panel" style="position:absolute;left:60px;right:60px;top:520px;height:110px;padding:20px 26px">
    <div class="p-title">可复现</div>
    <div style="margin-top:10px;font-size:15px;color:var(--ink);line-height:1.7">
      每组独立从零开始跑 <span class="glow num">600 s</span>，89 组数据以 JSON 存档，报告脚本自动汇总。Web 端与命令行共用同一套物理核心与失败率算法。
    </div>
  </div>
  ${pageNo(4)}${FOOT}`;
}

// ===== 05 阶段一：条形图 =====
{
  const data = [
    ["圆柱 Φ14", 1.1, "best"], ["方形柱", 1.7, ""], ["椭圆", 2.5, ""], ["菱形", 2.6, ""],
    ["双圆柱", 3.1, ""], ["横向椭圆", 3.8, ""], ["鱼嘴形", 3.9, "bad"], ["摆动挡板", 5.2, "bad"],
    ["双闸门", 7.7, "bad"], ["摆动凸轮", 9.5, "bad"], ["水滴翼型", 12.4, "bad"],
  ];
  const bars = data.map(([n, v, cls]) => `
    <div class="bar-row">
      <div class="lbl">${n}</div>
      <div class="track"><div class="fill ${cls}" style="width:${(v / 13) * 100}%"></div></div>
      <div class="val ${cls === "bad" ? "glow-red" : "glow"}">${v}%</div>
    </div>`).join("");
  pages["05"] = `${HEAD}<div class="tag tr num">03 / LOW DENSITY</div>
  ${head("03 / 阶段一 · 低密度工况", "11 种机构：圆柱 <span class='cy'>1.1%</span> 最优", "固定圆柱 + 出料带速 0.8 m/s，A/B 各约 50%")}
  <div style="position:absolute;left:60px;top:250px;width:700px">${bars}</div>
  <div style="position:absolute;right:60px;top:250px;width:400px">
    <div class="panel" style="padding:22px">
      <div class="p-title">静态 ≫ 主动</div>
      <div style="margin-top:12px;font-size:14px;line-height:1.9;color:var(--muted)">圆柱 1.1%，比最差的凸轮低 8 倍。所有会动的机构都在 5% 以上。</div>
    </div>
    <div class="panel" style="padding:22px;margin-top:20px">
      <div class="p-title">仿生流线型反而差</div>
      <div style="margin-top:12px;font-size:14px;line-height:1.9;color:var(--muted)">水滴翼型 12.4% 垫底；鱼嘴 3.9% 是假象——92% 的料被劈向 B 侧。</div>
    </div>
  </div>
  <div class="conc">结论：方向对了——<b>静态、圆钝、大尺寸</b>。接下来看为什么。</div>
  ${pageNo(5)}${FOOT}`;
}

// ===== 06 发现 1 =====
{
  pages["06"] = `${HEAD}<div class="tag tr num">04 / FINDING 1</div>
  ${head("04 / 发现 1", "密度越高，主动机构<span class='cy'>崩得越狠</span>")}
  <div class="panel" style="position:absolute;left:60px;top:210px;width:570px;height:300px;padding:30px">
    <div class="num glow" style="font-size:88px;line-height:1">1.1%</div>
    <div style="font-size:18px;font-weight:700;margin-top:14px">静态圆柱 · 低密度</div>
    <div style="font-size:15px;color:var(--muted);margin-top:10px">换成高密度也只到 9.9%，稳定，不随工况剧烈变化</div>
  </div>
  <div class="panel" style="position:absolute;left:650px;top:210px;width:570px;height:300px;padding:30px;border-color:rgba(255,90,122,.35)">
    <div class="num glow-red" style="font-size:88px;line-height:1">44.7%</div>
    <div style="font-size:18px;font-weight:700;margin-top:14px">摆动挡板 · 高密度</div>
    <div style="font-size:15px;color:var(--muted);margin-top:10px">低密度时还有 5.2%，密度一翻就崩，还把 29–64 粒料扫出了滑道</div>
  </div>
  <div class="conc">运动部件扫过时必然<b>「推」料</b>，把相邻两粒一起推入同一通道——这恰恰是紧密出料的定义。料流越密，越来不及让开。</div>
  ${pageNo(6)}${FOOT}`;
}

// ===== 07 发现 2：前缘 =====
{
  pages["07"] = `${HEAD}<div class="tag tr num">04 / FINDING 2</div>
  ${head("04 / 发现 2", "关键不是边数，是<span class='cy'>前缘朝向</span>")}
  <div class="panel" style="position:absolute;left:60px;top:210px;width:570px;height:360px;padding:26px">
    <div class="p-title">平直前缘</div>
    <div style="display:flex;gap:30px;align-items:center;margin-top:24px">
      <svg width="260" height="150" viewBox="0 0 260 150">
        <rect x="20" y="20" width="90" height="110" fill="rgba(0,212,255,.08)" stroke="#00D4FF" stroke-width="2" style="filter:drop-shadow(0 0 10px rgba(0,212,255,.5))"/>
        <polygon points="170,20 230,55 230,95 170,130 110,95 110,55" fill="rgba(0,212,255,.08)" stroke="#00D4FF" stroke-width="2" transform="translate(30,0)" style="filter:drop-shadow(0 0 10px rgba(0,212,255,.5))"/>
      </svg>
      <div>
        <div class="num glow" style="font-size:52px">9.0%</div>
        <div class="num glow" style="font-size:36px">9.2%</div>
      </div>
    </div>
    <div style="font-size:14px;color:var(--muted);margin-top:20px;line-height:1.8">矩形 9.0% / 六边形（平边朝前）9.2%<br>料流撞到平面后向两侧均匀分开</div>
  </div>
  <div class="panel" style="position:absolute;left:650px;top:210px;width:570px;height:360px;padding:26px;border-color:rgba(255,90,122,.35)">
    <div class="p-title" style="color:var(--red)">尖锐前缘</div>
    <div style="display:flex;gap:30px;align-items:center;margin-top:24px">
      <svg width="260" height="150" viewBox="0 0 260 150">
        <polygon points="65,15 105,35 105,115 65,135 25,115 25,35" fill="rgba(255,90,122,.08)" stroke="#FF5A7A" stroke-width="2" transform="rotate(30 65 75)" style="filter:drop-shadow(0 0 10px rgba(255,90,122,.4))"/>
        <polygon points="180,20 215,130 145,130" fill="rgba(255,90,122,.08)" stroke="#FF5A7A" stroke-width="2" transform="rotate(-90 180 80)" style="filter:drop-shadow(0 0 10px rgba(255,90,122,.4))"/>
      </svg>
      <div>
        <div class="num glow-red" style="font-size:52px">24.5%</div>
        <div class="num glow-red" style="font-size:36px">31.4%</div>
      </div>
    </div>
    <div style="font-size:14px;color:var(--muted);margin-top:20px;line-height:1.8">八边形（顶点朝前）24.5% / 鱼嘴 31.4%<br>尖角把料流劈偏，A/B 严重失衡</div>
  </div>
  <div class="conc">八边形比六边形差一倍多——几何库默认让八边形<b>顶点落在正前方</b>，六边形正前方是平边。</div>
  ${pageNo(7)}${FOOT}`;
}

// ===== 08 发现 3：尾流 =====
{
  pages["08"] = `${HEAD}<div class="tag tr num">04 / FINDING 3</div>
  ${head("04 / 发现 3", "反直觉：流线型越好，分料越差")}
  <div style="position:absolute;left:60px;top:210px;width:600px">
    <div class="num glow-red" style="font-size:100px;line-height:1">12.4%</div>
    <div style="font-size:18px;color:var(--muted);margin-top:8px">水滴翼型 · 低密度失败率</div>
    <div style="font-size:32px;color:var(--dim);margin:24px 0">vs</div>
    <div class="num glow" style="font-size:84px;line-height:1">1.1%</div>
    <div style="font-size:18px;color:var(--muted);margin-top:8px">圆柱 · 同工况</div>
  </div>
  <div class="panel" style="position:absolute;right:60px;top:210px;width:520px;height:400px;padding:28px">
    <div class="p-title">为什么</div>
    <div style="margin-top:16px;font-size:15px;line-height:1.95;color:var(--ink)">
      圆柱后方的低速回流区是<span class="glow">「缓冲带」</span>——颗粒绕过圆柱先减速，再被后续料推走，天然形成间隔。
    </div>
    <svg style="margin:14px 0" width="460" height="90" viewBox="0 0 460 90">
      <path d="M0 45 Q 60 10 120 45 T 240 45 T 360 45 T 460 45" fill="none" stroke="#00D4FF" stroke-width="2" style="filter:drop-shadow(0 0 6px #00D4FF)"/>
      <path d="M0 65 Q 60 50 120 65 T 240 65 T 360 65 T 460 65" fill="none" stroke="rgba(0,212,255,.3)" stroke-width="1.5"/>
    </svg>
    <div style="font-size:15px;line-height:1.95;color:var(--ink)">
      水滴的尖尾把缓冲区削掉了，颗粒贴着流线快速滑过，反而更容易并排。
    </div>
    <div style="margin-top:16px;font-size:13px;color:var(--cyan);line-height:1.7">与颗粒流文献一致：障碍物靠稀释密度，不靠导流。</div>
  </div>
  ${pageNo(8)}${FOOT}`;
}

// ===== 09 圆柱直径折线 =====
{
  const data = [["Φ8",16.6],["Φ10",14.4],["Φ12",14.3],["Φ14",11.2],["Φ16",10.7],["Φ18",10.9],["Φ20",9.9],["Φ22",10.6],["Φ24",11.4],["Φ26",10.9]];
  const W=720,H=330,pad=50;
  const xs=(i)=>pad+i*(W-2*pad)/9;
  const ys=(v)=>H-pad-((v-8)/10)*(H-2*pad);
  const pts=data.map(([,v],i)=>`${xs(i)},${ys(v)}`).join(" ");
  const dots=data.map(([n,v],i)=>`<circle cx="${xs(i)}" cy="${ys(v)}" r="${n==="Φ20"?7:4}" fill="${n==="Φ20"?"#00D4FF":"#3B82F6"}" style="filter:drop-shadow(0 0 6px #00D4FF)"/><text x="${xs(i)}" y="${ys(v)-14}" fill="${n==="Φ20"?"#00D4FF":"#8892B0"}" font-size="13" text-anchor="middle" font-family="Arial">${v}</text>`).join("");
  const labels=data.map(([n],i)=>`<text x="${xs(i)}" y="${H-18}" fill="#8892B0" font-size="13" text-anchor="middle" font-family="Arial">${n}</text>`).join("");
  pages["09"] = `${HEAD}<div class="tag tr num">05 / HIGH DENSITY</div>
  ${head("05 / 阶段二 · 圆柱直径", "Φ20 触底 <span class='cy'>9.9%</span>，再大回升", "主槽 30 cm，Φ20 两侧各留 5 cm；再大核桃过不去")}
  <div class="panel" style="position:absolute;left:60px;top:250px;width:760px;height:400px;padding:20px">
    <svg width="720" height="360" viewBox="0 0 720 360">
      <defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="rgba(0,212,255,.25)"/><stop offset="100%" stop-color="rgba(0,212,255,0)"/></linearGradient></defs>
      ${[10,12,14,16].map(v=>`<line x1="50" y1="${ys(v)}" x2="670" y2="${ys(v)}" stroke="rgba(0,212,255,.1)" stroke-width="1"/><text x="40" y="${ys(v)+4}" fill="#5A6B8C" font-size="11" text-anchor="end">${v}%</text>`).join("")}
      <polygon points="50,310 ${pts} 670,310" fill="url(#lg)"/>
      <polyline points="${pts}" fill="none" stroke="#00D4FF" stroke-width="2.5" style="filter:drop-shadow(0 0 8px rgba(0,212,255,.6))"/>
      ${dots}${labels}
    </svg>
  </div>
  <div style="position:absolute;right:60px;top:250px;width:400px">
    <div class="panel" style="padding:22px"><div class="p-title">Φ20 是甜点</div><div style="margin-top:12px;font-size:14px;line-height:1.9;color:var(--muted)">再大两侧过窄，核桃过不去；Φ20 前后挪 4/8 cm 也都变差（13%+）。</div></div>
    <div class="panel" style="padding:22px;margin-top:20px"><div class="p-title">与低密度不同</div><div style="margin-top:12px;font-size:14px;line-height:1.9;color:var(--muted)">低密度最优是 Φ14，高密度移到 Φ20。<span style="color:var(--cyan)">最优尺寸随产能变。</span></div></div>
  </div>
  ${pageNo(9)}${FOOT}`;
}

// ===== 10 宽体矩形 =====
{
  pages["10"] = `${HEAD}<div class="tag tr num">05 / BREAKTHROUGH</div>
  ${head("05 / 阶段二 · 新形状", "宽体矩形 <span class='cy'>9.0%</span>：比圆柱再降 1 个点")}
  <div style="position:absolute;left:60px;top:210px;width:540px">
    <div class="num glow" style="font-size:96px;line-height:1">9.0%</div>
    <div style="font-size:22px;font-weight:700;margin-top:14px">宽体矩形 20 × 1.3</div>
    <div style="font-size:15px;color:var(--muted);margin-top:8px">纵向 20 cm × 横向 26 cm，立在分叉口</div>
    <svg style="margin-top:26px" width="440" height="180" viewBox="0 0 440 180">
      <rect x="20" y="20" width="120" height="140" fill="rgba(0,212,255,.08)" stroke="#00D4FF" stroke-width="2" style="filter:drop-shadow(0 0 12px rgba(0,212,255,.5))"/>
      <circle cx="250" cy="90" r="60" fill="rgba(136,146,176,.06)" stroke="#5A6B8C" stroke-width="2"/>
      <text x="20" y="178" fill="#8892B0" font-size="13">矩形（更宽）</text>
      <text x="220" y="178" fill="#5A6B8C" font-size="13">圆柱 Φ20</text>
    </svg>
    <div style="font-size:14px;color:var(--muted);line-height:1.8">横向铺得更开，两侧分离更均匀</div>
  </div>
  <div style="position:absolute;right:60px;top:210px;width:620px">
    <table class="t">
      <tr><th>指标</th><th>原方案 Φ14</th><th>宽体矩形</th><th>改善</th></tr>
      <tr><td>失败率</td><td class="c">11.2%</td><td class="c glow num" style="font-size:20px">9.0%</td><td class="c">−2.2pp</td></tr>
      <tr><td>A/B 分料比</td><td class="c">47%</td><td class="c glow num" style="font-size:20px">51%</td><td class="c">更均衡</td></tr>
      <tr><td>吞吐量</td><td class="c">202/min</td><td class="c num">194/min</td><td class="c">持平</td></tr>
    </table>
    <div class="panel" style="margin-top:24px;padding:22px">
      <div class="p-title">次选</div>
      <div style="margin-top:12px;font-size:15px;line-height:2.1;color:var(--ink)">
        六边形 Φ24 → <span class="glow num">9.2%</span><br>
        圆柱 Φ20 → <span class="glow num">9.9%</span>（加工最容易）<br>
        横向椭圆 14×1.6 → <span class="glow num">10.0%</span>（吞吐最高）
      </div>
    </div>
  </div>
  ${pageNo(10)}${FOOT}`;
}

// ===== 11 结构失败 =====
{
  pages["11"] = `${HEAD}<div class="tag tr num">05 / STRUCTURES</div>
  ${head("05 / 阶段二 · 第三轮", "四种新结构<span class='cy'>全部失败</span>", "参考工业设备与仿生，拓扑不同于「单个障碍物」")}
  <div style="position:absolute;left:60px;right:60px;top:240px">
    <table class="t">
      <tr><th>结构</th><th>灵感来源</th><th>失败率</th><th>A 占比</th><th>失败原因</th></tr>
      <tr><td>斜置矩形</td><td>最优矩形旋转 ±15°/30°</td><td class="c glow-red num">40.1%</td><td class="c" style="color:var(--red)">0% / 100%</td><td>旋转成斜面，料全走一侧</td></tr>
      <tr><td>双矩形</td><td>工业双通道 / 鱼鳃</td><td class="c glow-red num">35.0%</td><td class="c">84–90%</td><td>中缝集中料流撞脊偏流</td></tr>
      <tr><td>V 形导流</td><td>漏斗 / Murray 分叉</td><td class="c glow-red num">29.4%</td><td class="c">50%</td><td>均衡但 V 内堆积</td></tr>
      <tr><td>梳齿</td><td>分流棒阵列专利</td><td class="c glow-red num">19.4%</td><td class="c">51%</td><td>齿距越小越差</td></tr>
    </table>
  </div>
  <div class="conc">结论：高密度下<b>「单个大尺寸、平直前缘、静态障碍物」</b>是最优拓扑，多部件组合都引入偏流面或狭窄通道。</div>
  ${pageNo(11)}${FOOT}`;
}

// ===== 12 总排名 =====
{
  const rows = [
    ["1","宽体矩形 20×1.3","9.0%","51%","194/min","glow"],
    ["2","六边形 Φ24","9.2%","51%","184/min",""],
    ["3","圆柱 Φ20","9.9%","51%","186/min",""],
    ["4","横向椭圆 14×1.6","10.0%","53%","200/min",""],
    ["5","方形柱 18","10.2%","51%","200/min",""],
    ["…","第三轮新结构","≥19.4%","—","—","glow-red"],
  ];
  pages["12"] = `${HEAD}<div class="tag tr num">05 / RANKING</div>
  ${head("05 / 阶段二 · 总排名", "78 组，最优始终是<span class='cy'>最简单的那个</span>")}
  <div style="position:absolute;left:60px;right:60px;top:230px">
    <table class="t">
      <tr><th>排名</th><th>分料器</th><th>失败率</th><th>A 占比</th><th>吞吐</th></tr>
      ${rows.map(([n,t,r,a,tp,c])=>`<tr><td class="c num" style="font-size:20px;color:${c?"var(--cyan)":"var(--ink)"}">${n}</td><td>${t}</td><td class="c num ${c}" style="font-size:20px">${r}</td><td class="c">${a}</td><td class="c num">${tp}</td></tr>`).join("")}
    </table>
  </div>
  <div class="conc">三轮共试 <b>15 种机构、89 组参数</b>。前 5 名差距在波动范围内，第 6 名开始断崖式上升。</div>
  ${pageNo(12)}${FOOT}`;
}

// ===== 13 结论与建议 =====
{
  const cards = [
    ["推荐","宽体矩形 20×1.3","9.0%","纵向 20 × 横向 26 cm，A/B 51%，吞吐 194/min。比原 Φ14 降 2.2pp。","glow"],
    ["次选","圆柱 Φ20","9.9%","加工最容易，与 9.0% 在波动范围内。想稳妥就选这个。","glow"],
    ["不要用","主动 / 尖锐 / 多部件","≥19%","挡板 32–45%、双闸门 35%、鱼嘴 31%、八边形 24%、斜置 40%。","glow-red"],
  ];
  const cs = cards.map(([k,t,n,d,c])=>`
    <div class="panel" style="width:370px;height:330px;padding:26px">
      <div style="font-size:13px;letter-spacing:3px;color:var(--cyan)">${k}</div>
      <div style="font-size:19px;font-weight:700;margin-top:12px">${t}</div>
      <div class="num ${c}" style="font-size:56px;margin-top:18px;line-height:1">${n}</div>
      <div style="font-size:14px;color:var(--muted);line-height:1.9;margin-top:18px">${d}</div>
    </div>`).join("");
  pages["13"] = `${HEAD}<div class="tag tr num">06 / CONCLUSION</div>
  ${head("06 / 结论与建议", "落地：换一块矩形，失败率<span class='cy'>降 20%</span>")}
  <div style="position:absolute;left:60px;top:230px;display:flex;gap:35px">${cs}</div>
  <div class="conc">下一步：9.0% 已接近主槽 30 cm 的极限；<b>主槽加宽到 40 cm</b> 后挡墙可做到 30 cm+，预计再降 1–2 pp。</div>
  ${pageNo(13)}${FOOT}`;
}

// ===== 14 结尾 =====
{
  pages["14"] = `${HEAD}<div class="tag tr num">END</div>
  <svg style="position:absolute;left:-150px;bottom:-200px;width:600px;height:600px" viewBox="0 0 600 600">
    <circle cx="300" cy="300" r="240" fill="none" stroke="rgba(0,212,255,.1)" stroke-width="1"/>
    <circle cx="300" cy="300" r="180" fill="none" stroke="rgba(0,212,255,.2)" stroke-width="1" stroke-dasharray="4 8"/>
    <circle cx="300" cy="300" r="120" fill="none" stroke="#00D4FF" stroke-width="2" stroke-dasharray="80 500" style="filter:drop-shadow(0 0 8px #00D4FF)"/>
  </svg>
  <div style="position:absolute;left:70px;top:190px">
    <div style="font-size:56px;font-weight:700;line-height:1.5">结构越简单，<br><span class="glow">分料越均匀。</span></div>
    <div style="margin-top:32px;font-size:20px;color:var(--muted);line-height:1.8">15 种机构、89 组实验、10 小时仿真，<br>最优解是最简单的那一块矩形。</div>
  </div>
  <div style="position:absolute;left:70px;bottom:110px;font-size:16px;color:var(--dim);letter-spacing:1px">核桃分料机构仿真实验 · 2026 年 12 月</div>
  ${FOOT}`;
}

for (const [n, html] of Object.entries(pages)) {
  writeFileSync(`${n}.html`, html);
}
console.log("generated", Object.keys(pages).length, "pages");
