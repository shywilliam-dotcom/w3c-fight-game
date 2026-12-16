# 澄海·征伐 Crusade Corridors Conquer

**产品 v1.0-Beta · 引擎 v14.73a · 2026-12-16**（唯一版本来源：[version.json](version.json)）

三路推塔 × 英雄制 × 自走棋羁绊，单文件 HTML5。左右镜像对称不是宣传语，而是 44 条恒等闸 + 91 条非对称矩阵的硬验收。

## 这个分支是什么

`next` 是工程可复现分支，`main` 的旧产物与旧历史完全未动。根目录的 `play.html` / `index.html` / `tower-defense-demo.html` 保留为 v14.72f 冻结快照；**新产物在 `dist/`**，由 `src/` 构建生成。

基线判定：`w3c-fight-game/main` 的 `play.html` 与 `W3C-fight/sym-s1` 的 `index.html` **字节相同**（md5 `a030c8be089dd8a385d9d7a8abc03cca`，v14.72f，1,137,486 字节），引擎仓 `main` 停在 v14.64，已落后。因此最近实际在用的基线是 **v14.72f（sym-s1）+ Pages 产物（w3c-fight-game/main）**，不是引擎仓 main。

本分支在该基线上做了四件事：模块化 + 零依赖构建、补 `assets/norm`、WebAudio 合成音效、把 44/91 验收闸搬进本仓并接 CI。重建后的脚本与原 v14.72f **逐字节相同**，之后才叠加改动。

## 发布口径

线上仍是 `main` 根目录的 v14.72f；`dist/` 是引擎 v14.73a 的发布候选，**未上线**。`next` 为同仓工程分支，切换 Pages 需 R-003 单独签署。`docs/*.md` 是唯一文档源，构建复制到 `dist/docs/` 并由 `npm run check` 校验逐字节一致。音频为未批准的新增功能。

## 目录

```
src/js/sections/   38 个脚本模块（顺序见 src/js/manifest.json）
src/styles/        main.css
src/*.template.html 单文件产物模板
tools/build.mjs    零依赖构建：src -> dist 单文件
tools/check.mjs    版本/资源/外链/音频/构建可复现自检
tools/serve.mjs    本机预览（只服务 dist/）
tools/sim/         无头模拟器（comp-sim，判定层六字段）
tools/gates/       44 恒等闸 + 91 矩阵 + 冻结基线
dist/              构建产物（play.html / index.html / 文档 / assets）
```

## 快速开始

无需 `npm install`（零第三方依赖，Node >= 22）：

```bash
npm run build          # 生成 dist/play.html 与 dist/index.html
npm run preview        # http://127.0.0.1:8087/  、 /play.html
npm run check          # 自检（版本统一 / 素材 0 缺失 / 无外链 / 音效 / 构建同哈希）
npm test               # build + check + 3 条恒等闸冒烟
```

## 验收

```bash
npm run gate:identity  # 44 条：A=B，六字段逐位比对 + MIRID 一票否决（4 并发约 15 分钟）
npm run gate:matrix    # 91 条：14 套阵容两两对打（4 并发约 30 分钟）
```

最近一次：**44/44 PASS（与 v14.72f 基线 0 diff）**；**91 条零平局、均值 328.7s、43 条 ≤300s**。结果写入 `tools/gates/results/identity.{json,md}` 与 `matrix.{json,md}`；冻结基线在 `tools/gates/baseline/`（v14.72f，旧 §70 汇总已归档）。改动判定层后如轨迹确实该变，先跑出差异，再显式更新基线，不允许静默放行。

## 版本规则

- 只改 `version.json`（`product` / `engine` / `date`），构建时注入 `VERSION`、展示页与文档。
- 修改引擎必须同时跑 `npm test`；涉及判定层再加跑 44/91。
- 帧动画/音效/UI 属于渲染层，改完 44 条必须仍与基线六字段逐位相同。

## 已知边界

1. 帧动画仍覆盖 8 个单位，其余 9 个兵种走立绘（不生成新美术，等授权）。
2. 五队列统一提交（`aiStateQueue` 等）是台账里的下一步，会改变轨迹，需要单独开版并重建基线。
3. S1 事件池/遗物按 S1-PRD 属后续玩法，未在本次擅自动数值。
4. 音效为振荡器合成，无音频素材；静音状态存 `localStorage('ccc:audio:muted')`，快捷键 `M`。
