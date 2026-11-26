# Motor_Lab_Simulator 协同开发规范

## 项目定位
面向零基础电气工程本科生学习的「标准 NMEL 教学实验台」纯前端模拟实验平台（`Vite + React + TypeScript + Vitest`）。

## 严禁内容红线
- 代码、UI 文案、测试数据、注释与文档中**严禁**出现任何个人姓名、学号、教师姓名或特定实验室房号等隐私标识。
- 全部参数命名统一使用通用「标准 NMEL 教学实验台参数」，区分铭牌值、数学拟合模型与教学默认值。

## 双方目录边界（单仓库轮流/并行隔离）
- **Codex 负责**：
  - `src/contracts/`（端子、控件、网表、采样、诊断与快照契约）
  - `src/calibration/`（标准 NMEL 教学实验台参数组与出处）
  - `src/core/`（Union-Find 节点等价类、网表提取、实数/复数 MNA 求解器、故障诊断、统一引擎入口）
  - `src/models/`（直流电机电枢、三相耦合变压器等设备物理模型）
  - `tests/core/`（物理、网表、手算对拍与故障诊断单元测试）
- **Antigravity 负责**：
  - `src/labs/`（插件化实验注册表、零基础引导任务卡、指导书原表定义与计算校验）
  - `src/bench/`（NMEL 拟物挂件机柜、SVG 导线、旋转旋钮、数字表、双向联动实验原理图、物理透视可视化）
  - `src/app/`（主界面整合、实验数据表、CSV/Markdown 导出与本地持久化）
  - `scripts/`、`start-lab.bat`、`tests/acceptance/`（离线启动与端到端验收）

## 质量门禁
- `npx tsc --noEmit` 0 错误
- `npx vitest run` 100% 通过
- `npm run build` 0 错误
- 全仓全字符串检索无任何隐私或个人实验室标识
