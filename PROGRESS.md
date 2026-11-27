# NMEL 模拟电机系统教学实验台 · 开发进度看板

> 当前阶段：M1 双切片试玩版已完成并上线 GitHub Pages（待用户试玩反馈后推进 M2/M3）
> GitHub 仓库：`https://github.com/Jun-bot060708/motor-lab-simulator`
> 在线访问（GitHub Pages）：`https://jun-bot060708.github.io/motor-lab-simulator/`

| 阶段 | 内容 | 负责方 | 状态 | 备注 |
| :--- | :--- | :--- | :--- | :--- |
| M0 | 工程骨架、离线 HTTP 脚本与协作规范建立 | Antigravity | ✅ 已完成 | `D:\Antigravity\Motor_Lab_Simulator`，双击 `start-lab.bat` 离线启动 |
| M1-Core | 契约、Union-Find 网表、实数/复数 MNA 内核、直流冷态电阻与三相联接组物理模型 | Codex | ✅ 已完成 | `tests/core/` 3 个文件 17 项测试全部通过 |
| M1-UI | 拟物 NMEL 挂件机柜、SVG 导线、常驻联动原理图、1-1/2-11/2-13 数据表与导出 | Antigravity | ✅ 已完成 | 支持拖线+双点连线、物理透视相量图、CSV/Markdown 导出 |
| M1-QA | 全仓类型检查、Vitest 回归、生产构建、Codex 两轮只读终审与真实浏览器 E2E 复测 | 双方 | ✅ 已完成 | `tsc --noEmit` 0 错误；Vitest 4 文件 24 项通过；浏览器 0 报错 |
| M1-Pages | 安装授权 `gh` CLI、创建公开仓库并启用 GitHub Pages（`main /docs`） | Antigravity | ✅ 已上线 | `https://jun-bot060708.github.io/motor-lab-simulator/`（实测 HTTP 200） |
| M2/M3 | 第一章剩余实验（直流发电机/直流电动机）与第二章剩余实验（单相/三相变压器特性与不对称短路） | 双方 | ⏳ 待启动 | 等待用户试玩 M1 后开启 |
