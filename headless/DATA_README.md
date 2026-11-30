# 实验数据说明文档

本目录包含「核桃分料仿真 · 全参数实验」的全部原始数据、汇总表与说明。

## 一、数据集概览

| 项目 | 内容 |
| --- | --- |
| 数据集名称 | 核桃双通道分料仿真 · 出料失败率全参数实验 |
| 仿真版本 | walnut-feeding-simulation（2026-11-27 工作区，含紧密出料失败统计） |
| 样本数 | **58 次仿真**，覆盖 **50 个不同参数方案** |
| 每组时长 | 600 秒（10 分钟）仿真，各组独立从零开始 |
| 判定口径 | 紧密出料：同一通道相邻两粒出料间隔 < 0.2 s，两粒都算失败物料 |
| 实验日期 | 2026-11-30 |

## 二、文件清单

| 文件 | 说明 |
| --- | --- |
| `experiment-data.csv` | **明细表**：每次仿真一行，含全部输入参数与输出指标（推荐用 Excel 打开） |
| `experiment-summary.csv` | **汇总表**：按方案聚合，含平均/最低/最高失败率与平均吞吐、有效产出，已按平均失败率排序 |
| `exp-0.json` ~ `exp-49.json` | 原始结果（每个方案一次，Phase 1 = 0~39，Phase 2 = 40~49） |
| `v*.json` | 重复验证样本（对排名靠前方案追加的 2~3 次重复） |
| `FULL_EXPERIMENT_REPORT.md` | 实验报告（结论、排名、关键发现） |
| `exp-configs.mjs` | 50 个方案的参数定义（可复现实验） |
| `exp-one.mjs` / `exp-schedule.mjs` | 单组运行器 / 并行调度器 |

## 三、字段字典

### 3.1 输入参数（对应界面上可调项）

| 字段 | 含义 | 单位 | 取值范围 |
| --- | --- | --- | --- |
| mode | 分料模式 | — | 0 或 1 |
| baffleDiameter | 圆柱直径 | m | 0.02 ~ 0.20 |
| baffleShift | 圆柱沿斜面位移 | m | -0.2 ~ 0.2 |
| incline | 滑道倾角 | ° | 10 ~ 35 |
| trunk | 主槽长度 | m | 0.3 ~ 0.6 |
| width | 主槽宽度 | m | 0.2 ~ 1.0 |
| legLen | 支腿长度 | m | 0.5 ~ 1.2 |
| legWidth | 腿槽宽度 | m | 0.18 ~ 0.35 |
| legAngle | 分叉角度 | ° | 15 ~ 60 |
| outSpeed | 出料带速 | m/s | 0.1 ~ 1.5 |
| feedSpeed | 上料带速 | m/s | 0.5 ~ 2.5 |
| vibAmp | 振动幅度 | — | 0.1 ~ 4.0 |
| camSpeed | 凸轮频率 | Hz | 0.2 ~ 1.6 |
| camSwing | 凸轮摆幅 | ° | 30 ~ 180 |
| camThickness | 凸轮厚度 | m | 0.01 ~ 0.15 |
| camShift | 凸轮沿斜面位移 | m | -0.2 ~ 0.2 |
| railInset | 内侧护栏偏移 | m | -0.1 ~ 0.1 |
| railOutset | 外侧护栏偏移 | m | -0.1 ~ 0.1 |
| mixHalf | 半仁配比 | — | 0 ~ 100 |
| mixQuarter | 四分之一配比 | — | 0 ~ 100 |
| mixFragment | 碎仁配比 | — | 0 ~ 100 |

> 注意：`mode=1`（固定圆柱）时，`camSpeed/camSwing/camThickness/camShift` 不生效；`mode=0`（摆动凸轮）时，`baffleDiameter/baffleShift` 不生效。

### 3.2 输出指标

| 字段 | 含义 | 单位/说明 |
| --- | --- | --- |
| collectedA / collectedB | A / B 通道出料总数（含失败物料） | 个 |
| total | 总出料数 = collectedA + collectedB | 个 |
| failA / failB / fail | A / B 通道失败物料数、总失败数 | 个 |
| failRate | 出料失败率 = fail ÷ total × 100% | %，保留 1 位小数 |
| throughput | 吞吐量（每分钟出料数） | 个/min |
| 有效产出 | throughput × (1 − failRate/100) | 个/min，合格出料速率 |
| lost | 从设备掉落到地面被清理的核桃数 | 个 |
| jamCount | 堵塞判定次数 | 次 |

## 四、实验设计

1. **Phase 1（exp-0 ~ exp-39，单因素扫描）**：以全默认参数为基线，每次只改一个参数（3~4 个水平），定位每个参数对失败率的影响方向。
2. **Phase 2（exp-40 ~ exp-49，组合验证）**：把 Phase 1 中表现最好的单参数叠加组合，分四条路线：A=固定圆柱+几何、B=凸轮+几何、C=保产量、D=极致降失败。
3. **重复验证（v*.json）**：对失败率排名前 5 的方案追加 1~2 次重复，共 2~3 次取平均，消除单次随机波动。
4. **并行方式**：6 进程并行，每进程跑一组 600s 仿真。

## 五、主要结论摘要

- **基线**（全默认）：失败率 **9.5%**，吞吐 78 个/min，有效产出 71 个/min。
- **最低失败率**：P2-A3 A2+振动0.3 → **2.1%**（3 次平均，区间 0.9~2.9%）。
- **多次验证最可靠的低失败率方案**：P2-A3 A2+振动0.3 → **2.1%**（3 次）。
- **推荐方案（质量产量兼顾）**：P2-A2（固定圆柱Φ14 + 长0.3 + 宽0.3 + 腿0.2 + 外侧护栏+5cm）→ 平均 3.1%，吞吐 83 个/min。
- 详细结论见 `FULL_EXPERIMENT_REPORT.md`。

## 六、如何使用与复现

**用 Excel 查看**：直接打开 `experiment-summary.csv` 看排名；打开 `experiment-data.csv` 看每次仿真的全部参数与结果（已加 UTF-8 BOM，中文不乱码）。

**复现全部实验**（在项目根目录执行）：

```bash
# 1. 打包仿真核心
./node_modules/.bin/esbuild src/walnut/WalnutSim.ts --bundle --format=cjs --platform=node --outfile=headless/sim-big.cjs
# 2. 跑全部 50 组（6 并发，已完成的自动跳过）
DUR=600 CONC=6 node headless/exp-schedule.mjs
# 3. 生成报告
DUR=600 P2_START=40 node headless/final-report.mjs
```

**单跑某一组**：`DUR=600 ONLY=41 node headless/exp-one.mjs`（41 = P2-A2 方案的索引）。

## 七、注意事项

- 失败率存在随机波动（单次约 ±1~2pp），**排名以 2~3 次平均为准**；只有 1 次样本的方案仅供参考。
- 失败率口径为"紧密出料时两粒都算失败"，因此失败数可能接近总出料的一半以上，属正常。
- 少数方案有少量掉落（lost>0，最多 5 粒），已在明细表标注；绝大多数为 0 丢失 0 堵塞。
- 所有数据的判定阈值均为 0.2 s；改变该阈值会改变失败率定义，不可与旧数据直接比较。
