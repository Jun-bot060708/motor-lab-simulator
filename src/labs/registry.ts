import type { SliceId } from '../contracts';

export type LabRoadmapStatus = 'active' | 'planned';

export interface LabExperimentMeta {
  id: string;
  chapter: string;
  title: string;
  manualPages: string;
  summary: string;
  status: LabRoadmapStatus;
  sliceId?: SliceId;
  taskCount: number;
}

/**
 * 插件化实验注册表：
 * 第一阶段（M1 试玩版）先激活前两章最具代表性的两条垂直切片，
 * 其余任务卡及后续章节均通过注册表挂接，无需改动核心求解器。
 */
export const LAB_REGISTRY: readonly LabExperimentMeta[] = [
  {
    id: 'ch1-exp1-cold-resistance',
    chapter: '第一章 直流电机',
    title: '实验一：认识实验 · 伏安法测电枢冷态电阻',
    manualPages: 'p.2–5 · 图 1-1 / 表 1-1',
    summary: '练习电源退零与电阻调最大安全起手、三转子位置消电刷误差、300V→20V 量程切换与 75°C 折算。',
    status: 'active',
    sliceId: 'dc-armature-resistance',
    taskCount: 3,
  },
  {
    id: 'ch1-exp2-dc-generator',
    chapter: '第一章 直流电机',
    title: '实验二：直流发电机（他励 / 并励自励 / 复励）',
    manualPages: 'p.6–11 · 图 1-3~1-5',
    summary: '他励空载/外特性/调整特性、并励自励建压三条件演练、积/差复励判别（后续阶段解锁）。',
    status: 'planned',
    taskCount: 4,
  },
  {
    id: 'ch1-exp3-dc-motor',
    chapter: '第一章 直流电机',
    title: '实验三：直流电动机（工作特性 / 调速 / 能耗制动）',
    manualPages: 'p.12–15 · 图 1-6~1-7',
    summary: '测功机加载测效率、降压/弱磁调速对比、自由停机与不同电阻能耗制动曲线（后续阶段解锁）。',
    status: 'planned',
    taskCount: 3,
  },
  {
    id: 'ch2-exp1-single-transformer',
    chapter: '第二章 变压器',
    title: '实验一：单相变压器（空载 / 短路 / 负载）',
    manualPages: 'p.16–19 · 图 2-1~2-3',
    summary: '低压侧空载、高压侧短路、功率表同名端合理布置与铜铁耗参数测定（后续阶段解锁）。',
    status: 'planned',
    taskCount: 3,
  },
  {
    id: 'ch2-exp2-three-phase-transformer',
    chapter: '第二章 变压器',
    title: '实验二：三相变压器（变比 / 双瓦特计空载与短路）',
    manualPages: 'p.20–24 · 图 2-4~2-7',
    summary: '三芯柱 V 相空载电流不对称与低功率因数双瓦特计负读数真实复现（后续阶段解锁）。',
    status: 'planned',
    taskCount: 3,
  },
  {
    id: 'ch2-exp3-vector-group',
    chapter: '第二章 变压器',
    title: '实验三：三相变压器联接组（Y/Y-12 与 Y/Δ-11）',
    manualPages: 'p.25–31 · 图 2-10 / 图 2-12 / 表 2-11, 2-13',
    summary: '自由插线动态计算时钟组别、1U1–2U1 共地五电压校核与实时电动势时钟相量图。',
    status: 'active',
    sliceId: 'transformer-vector-group',
    taskCount: 3,
  },
] as const;
