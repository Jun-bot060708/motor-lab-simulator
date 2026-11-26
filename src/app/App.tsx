import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_SLICE1_CONTROLS,
  DEFAULT_SLICE2_CONTROLS,
  SLICE1_STANDARD_WIRES,
  SLICE2_YD11_STANDARD_WIRES,
  SLICE2_YY12_STANDARD_WIRES,
  type Slice1Controls,
  type Slice2Controls,
  type SliceId,
  type TerminalId,
  type WireConnection,
} from '../contracts';
import { runSimulation } from '../core';
import { CabinetSlice1 } from '../bench/components/CabinetSlice1';
import { CabinetSlice2 } from '../bench/components/CabinetSlice2';
import { InteractiveSchematic } from '../bench/components/InteractiveSchematic';
import { WiringOverlay } from '../bench/components/WiringOverlay';
import { LAB_REGISTRY } from '../labs/registry';
import {
  SLICE1_WIRING_GUIDE_STEPS,
  createEmptyTable11,
  evaluateSlice1Recording,
  type Table11Grid,
} from '../labs/slice1DcColdResistance';
import {
  SLICE2_YD11_GUIDE_STEPS,
  SLICE2_YY12_GUIDE_STEPS,
  evaluateSlice2Recording,
  type FiveVoltageKey,
  type Slice2TableRecord,
} from '../labs/slice2TransformerVectorGroup';
import { DataTablePanel } from './components/DataTablePanel';
import { GuideSidebar } from './components/GuideSidebar';

type AssistMode = 'guided' | 'practice' | 'exam';

interface PersistedState {
  activeSlice: SliceId;
  assistMode: AssistMode;
  wiresSlice1: WireConnection[];
  wiresSlice2: WireConnection[];
  controls1: Slice1Controls;
  controls2: Slice2Controls;
  table11: Table11Grid;
  slice2Tables: Record<'YY12' | 'YD11', Slice2TableRecord>;
}

const STORAGE_KEY = 'nmel_motor_lab_m1_state_v2';

function loadInitialState(): PersistedState {
  const fallback: PersistedState = {
    activeSlice: 'dc-armature-resistance',
    assistMode: 'guided',
    wiresSlice1: [],
    wiresSlice2: [],
    controls1: { ...DEFAULT_SLICE1_CONTROLS },
    controls2: { ...DEFAULT_SLICE2_CONTROLS },
    table11: createEmptyTable11(),
    slice2Tables: { YY12: {}, YD11: {} },
  };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      ...fallback,
      ...parsed,
      controls1: { ...DEFAULT_SLICE1_CONTROLS, ...(parsed.controls1 ?? {}) },
      controls2: { ...DEFAULT_SLICE2_CONTROLS, ...(parsed.controls2 ?? {}) },
      table11: parsed.table11 ?? createEmptyTable11(),
      slice2Tables: parsed.slice2Tables ?? { YY12: {}, YD11: {} },
    };
  } catch {
    return fallback;
  }
}

export const App: React.FC = () => {
  const initial = useMemo(() => loadInitialState(), []);
  const [activeSlice, setActiveSlice] = useState<SliceId>(initial.activeSlice);
  const [showCatalog, setShowCatalog] = useState(false);
  const [assistMode, setAssistMode] = useState<AssistMode>(initial.assistMode);
  const [wiresSlice1, setWiresSlice1] = useState<WireConnection[]>(initial.wiresSlice1);
  const [wiresSlice2, setWiresSlice2] = useState<WireConnection[]>(initial.wiresSlice2);
  const [controls1, setControls1] = useState<Slice1Controls>(initial.controls1);
  const [controls2, setControls2] = useState<Slice2Controls>(initial.controls2);
  const [table11, setTable11] = useState<Table11Grid>(initial.table11);
  const [slice2Tables, setSlice2Tables] = useState<Record<'YY12' | 'YD11', Slice2TableRecord>>(
    initial.slice2Tables,
  );
  const [recordNotice, setRecordNotice] = useState<string | null>(null);

  // 连线交互状态
  const [selectedTerminal, setSelectedTerminal] = useState<TerminalId | null>(null);
  const [dragPointer, setDragPointer] = useState<{ x: number; y: number } | null>(null);
  const [schematicFocusTerminals, setSchematicFocusTerminals] = useState<TerminalId[]>([]);
  const [layoutNonce, setLayoutNonce] = useState(0);

  const cabinetRef = useRef<HTMLDivElement | null>(null);
  const terminalRefs = useRef<Map<TerminalId, HTMLButtonElement>>(new Map());
  const dragStateRef = useRef<{
    id: TerminalId;
    startX: number;
    startY: number;
    dragged: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef(false);

  // 持久化实验状态
  useEffect(() => {
    try {
      const payload: PersistedState = {
        activeSlice,
        assistMode,
        wiresSlice1,
        wiresSlice2,
        controls1,
        controls2,
        table11,
        slice2Tables,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // 忽略私有浏览模式配额错误
    }
  }, [activeSlice, assistMode, wiresSlice1, wiresSlice2, controls1, controls2, table11, slice2Tables]);

  const wires = activeSlice === 'dc-armature-resistance' ? wiresSlice1 : wiresSlice2;
  const setWires = useCallback(
    (updater: (prev: WireConnection[]) => WireConnection[]) => {
      if (activeSlice === 'dc-armature-resistance') {
        setWiresSlice1(updater);
      } else {
        setWiresSlice2(updater);
      }
      setLayoutNonce((n) => n + 1);
    },
    [activeSlice],
  );

  // 实时物理仿真求解
  const snapshot = useMemo(() => {
    if (activeSlice === 'dc-armature-resistance') {
      return runSimulation({
        sliceId: 'dc-armature-resistance',
        wires: wiresSlice1,
        controls: controls1,
      });
    }
    return runSimulation({
      sliceId: 'transformer-vector-group',
      wires: wiresSlice2,
      controls: controls2,
    });
  }, [activeSlice, wiresSlice1, wiresSlice2, controls1, controls2]);

  // 若发生硬件跳闸，保持旋钮但反馈到主开关视觉，并在排错后重新合闸
  const addWire = useCallback(
    (from: TerminalId, to: TerminalId) => {
      if (from === to) return;
      setWires((prev) => {
        const exists = prev.some(
          (w) => (w.from === from && w.to === to) || (w.from === to && w.to === from),
        );
        if (exists) return prev;
        const id = `w-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        return [...prev, { id, from, to }];
      });
    },
    [setWires],
  );

  const removeWire = useCallback(
    (wireId: string) => {
      setWires((prev) => prev.filter((w) => w.id !== wireId));
    },
    [setWires],
  );

  const undoWire = useCallback(() => {
    setWires((prev) => prev.slice(0, -1));
  }, [setWires]);

  const clearWires = useCallback(() => {
    setWires(() => []);
    setSelectedTerminal(null);
  }, [setWires]);

  const applyStandardWiring = useCallback(() => {
    if (activeSlice === 'dc-armature-resistance') {
      setWiresSlice1([...SLICE1_STANDARD_WIRES]);
    } else {
      const preset =
        controls2.targetGroup === 'YY12' ? SLICE2_YY12_STANDARD_WIRES : SLICE2_YD11_STANDARD_WIRES;
      setWiresSlice2([...preset]);
    }
    setSelectedTerminal(null);
    setLayoutNonce((n) => n + 1);
  }, [activeSlice, controls2.targetGroup]);

  const resetCurrentExperiment = useCallback(() => {
    setSelectedTerminal(null);
    if (activeSlice === 'dc-armature-resistance') {
      setWiresSlice1([]);
      setControls1({ ...DEFAULT_SLICE1_CONTROLS });
    } else {
      setWiresSlice2([]);
      setControls2({ ...DEFAULT_SLICE2_CONTROLS });
    }
    setRecordNotice(null);
    setLayoutNonce((n) => n + 1);
  }, [activeSlice]);

  // 引导模式下计算“下一根尚未接好的导线”
  const nextGuidedStep = useMemo(() => {
    if (assistMode !== 'guided') return null;
    const steps =
      activeSlice === 'dc-armature-resistance'
        ? SLICE1_WIRING_GUIDE_STEPS
        : controls2.targetGroup === 'YY12'
          ? SLICE2_YY12_GUIDE_STEPS
          : SLICE2_YD11_GUIDE_STEPS;
    return (
      steps.find(
        (step) =>
          !wires.some(
            (w) =>
              (w.from === step.pair[0] && w.to === step.pair[1]) ||
              (w.from === step.pair[1] && w.to === step.pair[0]),
          ),
      ) ?? null
    );
  }, [assistMode, activeSlice, controls2.targetGroup, wires]);

  const highlightNextStep = () => {
    setAssistMode('guided');
    if (nextGuidedStep) {
      setSchematicFocusTerminals([...nextGuidedStep.pair]);
      setTimeout(() => setSchematicFocusTerminals([]), 2200);
    }
  };

  // 注册端子 DOM 引用
  const registerTerminal = useCallback((id: TerminalId, el: HTMLButtonElement | null) => {
    if (el) {
      terminalRefs.current.set(id, el);
    } else {
      terminalRefs.current.delete(id);
    }
  }, []);

  // 点击两端连线
  const handleTerminalActivate = useCallback(
    (id: TerminalId) => {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      if (selectedTerminal === null) {
        setSelectedTerminal(id);
      } else if (selectedTerminal === id) {
        setSelectedTerminal(null);
      } else {
        addWire(selectedTerminal, id);
        setSelectedTerminal(null);
        setDragPointer(null);
      }
    },
    [selectedTerminal, addWire],
  );

  // 指针拖拽连线（超过 6px 移动才进入拖拽模式，避免拦截正常点击连线）
  const handleTerminalPointerDown = useCallback(
    (id: TerminalId, e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return;
      dragStateRef.current = { id, startX: e.clientX, startY: e.clientY, dragged: false };
    },
    [],
  );

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = dragStateRef.current;
      const container = cabinetRef.current;
      if (!drag || !container) return;
      if (!drag.dragged && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) >= 6) {
        drag.dragged = true;
        setSelectedTerminal(drag.id);
      }
      if (drag.dragged) {
        const rect = container.getBoundingClientRect();
        setDragPointer({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      }
    };
    const onUp = (e: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag) return;
      dragStateRef.current = null;
      if (drag.dragged) {
        suppressNextClickRef.current = true;
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const targetBtn = el?.closest('[data-terminal-id]') as HTMLElement | null;
        const targetId = targetBtn?.dataset.terminalId as TerminalId | undefined;
        if (targetId && targetId !== drag.id) {
          addWire(drag.id, targetId);
        }
        setSelectedTerminal(null);
        setDragPointer(null);
        setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 0);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [addWire]);

  // 切片 2 快捷换测表笔：自动把 AC_V_POS / AC_V_NEG 连接到指定端子
  const handleQuickProbe = useCallback((from: TerminalId, to: TerminalId) => {
    setWiresSlice2((prev) => {
      const cleaned = prev.filter(
        (w) =>
          w.from !== 'AC_V_POS' &&
          w.to !== 'AC_V_POS' &&
          w.from !== 'AC_V_NEG' &&
          w.to !== 'AC_V_NEG',
      );
      return [
        ...cleaned,
        { id: `probe-pos-${Date.now()}`, from: 'AC_V_POS', to: from },
        { id: `probe-neg-${Date.now() + 1}`, from: 'AC_V_NEG', to: to },
      ];
    });
    setLayoutNonce((n) => n + 1);
  }, []);

  // 记点逻辑：表 1-1
  const handleRecordSlice1 = () => {
    if (snapshot.sliceId !== 'dc-armature-resistance') return;
    const result = evaluateSlice1Recording(snapshot, controls1);
    setRecordNotice(result.notice);
    if (!result.ok) return;
    setTable11((prev) => ({
      ...prev,
      [result.groupKey]: {
        ...(prev[result.groupKey] ?? {}),
        [controls1.rotorDeg]: result.entry,
      },
    }));
  };

  // 记点逻辑：表 2-11 / 表 2-13
  const handleRecordSlice2 = () => {
    if (snapshot.sliceId !== 'transformer-vector-group') return;
    const result = evaluateSlice2Recording(snapshot, controls2, wiresSlice2);
    setRecordNotice(result.notice);
    if (!result.ok) return;
    const group = controls2.targetGroup;
    setSlice2Tables((prev) => ({
      ...prev,
      [group]: {
        ...prev[group],
        [result.key]: result.record,
      },
    }));
  };

  // 计算集合供组件渲染
  const wiredTerminals = useMemo(() => {
    const s = new Set<TerminalId>();
    wires.forEach((w) => {
      s.add(w.from);
      s.add(w.to);
    });
    return s;
  }, [wires]);

  const faultWireIds = useMemo(() => {
    const s = new Set<string>();
    snapshot.diagnostics.forEach((d) => d.wireIds?.forEach((id) => s.add(id)));
    return s;
  }, [snapshot.diagnostics]);

  const faultTerminals = useMemo(() => {
    const s = new Set<TerminalId>();
    snapshot.diagnostics.forEach((d) => {
      if (d.severity === 'trip' || d.severity === 'error') {
        d.terminals?.forEach((t) => s.add(t));
      }
    });
    return s;
  }, [snapshot.diagnostics]);

  const guidedTerminals = useMemo(() => {
    const s = new Set<TerminalId>();
    if (nextGuidedStep) {
      s.add(nextGuidedStep.pair[0]);
      s.add(nextGuidedStep.pair[1]);
    }
    return s;
  }, [nextGuidedStep]);

  const schematicFocusSet = useMemo(() => new Set<TerminalId>(schematicFocusTerminals), [schematicFocusTerminals]);

  const slice1RecordedCount = useMemo(() => {
    let n = 0;
    Object.values(table11).forEach((row) => {
      Object.values(row).forEach((cell) => {
        if (cell !== null) n += 1;
      });
    });
    return n;
  }, [table11]);

  const slice2RecordedKeys = useMemo(() => {
    const rec = slice2Tables[controls2.targetGroup];
    return new Set<string>(Object.keys(rec).filter((k) => rec[k as FiveVoltageKey] !== undefined));
  }, [slice2Tables, controls2.targetGroup]);

  // 顶栏诊断摘要级别
  const primaryDiag =
    snapshot.diagnostics.find((d) => d.severity === 'trip') ??
    snapshot.diagnostics.find((d) => d.severity === 'error') ??
    snapshot.diagnostics.find((d) => d.severity === 'warning') ??
    snapshot.diagnostics[0];

  const bannerLevel = snapshot.tripped
    ? 'trip'
    : primaryDiag?.severity === 'error'
      ? 'error'
      : primaryDiag?.severity === 'warning'
        ? 'warning'
        : 'ok';

  return (
    <div className="app-shell">
      <header className="top-header">
        <div className="header-row">
          <div className="brand-block">
            <h1 className="brand-title">NMEL 模拟电机系统教学实验台</h1>
            <span className="brand-badge">M1 双切片试玩版 · 标准教学实验台参数</span>
          </div>
          <nav className="slice-tabs" aria-label="实验切换">
            <button
              type="button"
              className={`tab-btn ${!showCatalog && activeSlice === 'dc-armature-resistance' ? 'active' : ''}`}
              onClick={() => {
                setShowCatalog(false);
                setActiveSlice('dc-armature-resistance');
                setSelectedTerminal(null);
                setRecordNotice(null);
              }}
            >
              切片 1 · 直流电枢冷态电阻（表 1-1）
            </button>
            <button
              type="button"
              className={`tab-btn ${!showCatalog && activeSlice === 'transformer-vector-group' ? 'active' : ''}`}
              onClick={() => {
                setShowCatalog(false);
                setActiveSlice('transformer-vector-group');
                setSelectedTerminal(null);
                setRecordNotice(null);
              }}
            >
              切片 2 · 三相变压器联接组（表 2-11/2-13）
            </button>
            <button
              type="button"
              className={`tab-btn ${showCatalog ? 'active' : ''}`}
              onClick={() => setShowCatalog((v) => !v)}
            >
              前两章实验总览（6 个实验）
            </button>
          </nav>
        </div>

        {!showCatalog && (
          <div className="toolbar-row">
            <div className="mode-group">
              <span className="mode-label">学习模式：</span>
              {(
                [
                  { id: 'guided', label: '新手引导' },
                  { id: 'practice', label: '自由练习' },
                  { id: 'exam', label: '自由考核' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`mode-pill ${assistMode === m.id ? 'active' : ''}`}
                  aria-pressed={assistMode === m.id}
                  onClick={() => setAssistMode(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="action-group">
              {assistMode !== 'exam' && (
                <>
                  <button type="button" className="tool-btn success" onClick={applyStandardWiring}>
                    一键标准接线
                  </button>
                  <button type="button" className="tool-btn primary" onClick={highlightNextStep}>
                    高亮下一步接线
                  </button>
                </>
              )}
              <button type="button" className="tool-btn" onClick={undoWire} disabled={wires.length === 0}>
                撤回一根线
              </button>
              <button type="button" className="tool-btn" onClick={clearWires} disabled={wires.length === 0}>
                清空导线
              </button>
              <button type="button" className="tool-btn danger" onClick={resetCurrentExperiment}>
                重置本实验
              </button>
            </div>
          </div>
        )}
      </header>

      {showCatalog ? (
        <main className="data-card">
          <h2 style={{ marginTop: 0 }}>《电机系统实验指导书》前两章实验插件化目录</h2>
          <p style={{ color: '#475569', fontSize: '0.9rem' }}>
            当前 M1 试玩版已优先打通直流冷态电阻与三相变压器联接组两条核心全真链路，其余实验将在 M2、M3 阶段平滑解锁。
          </p>
          <div className="summary-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
            {LAB_REGISTRY.map((lab) => (
              <article key={lab.id} className="metric-tile" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: '0.76rem', color: '#1d5fd6', fontWeight: 700 }}>{lab.chapter}</span>
                  <span
                    className={`meter-flag-tag ${lab.status === 'active' ? 'ok' : 'warn'}`}
                    style={{ fontSize: '0.72rem' }}
                  >
                    {lab.status === 'active' ? 'M1 已开放试玩' : `后续解锁 · ${lab.taskCount} 张卡`}
                  </span>
                </div>
                <h3 style={{ margin: 0, fontSize: '0.96rem' }}>{lab.title}</h3>
                <div style={{ fontSize: '0.76rem', color: '#64748b' }}>指导书对应：{lab.manualPages}</div>
                <p style={{ margin: 0, fontSize: '0.82rem', color: '#334155', flex: 1 }}>{lab.summary}</p>
                {lab.status === 'active' && lab.sliceId && (
                  <button
                    type="button"
                    className="tool-btn primary"
                    style={{ alignSelf: 'flex-start', marginTop: 4 }}
                    onClick={() => {
                      setActiveSlice(lab.sliceId!);
                      setShowCatalog(false);
                    }}
                  >
                    进入实验台
                  </button>
                )}
              </article>
            ))}
          </div>
        </main>
      ) : (
        <main style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* 实时状态与安全联锁提示条 */}
          <div
            className={`status-banner ${bannerLevel}`}
            role={snapshot.tripped ? 'alert' : 'status'}
            aria-live={snapshot.tripped ? 'assertive' : 'polite'}
          >
            <div>
              <span className="status-title">
                {snapshot.tripped
                  ? '⚡ 保护跳闸：'
                  : primaryDiag
                    ? `ℹ ${primaryDiag.title}：`
                    : '✅ 电路状态正常：'}
              </span>
              <span>
                {primaryDiag
                  ? primaryDiag.message
                  : activeSlice === 'dc-armature-resistance'
                    ? '电枢测量回路就绪，可调节电枢电压或 R1 并切换量程后一键记点。'
                    : '三相联接组测量回路就绪，可轮流测取五个电压或观测时钟相量图。'}
              </span>
            </div>
            <div style={{ fontSize: '0.78rem', fontWeight: 600 }}>
              已连导线：{wires.length} 根 · 点击导线可直接拔除
            </div>
          </div>

          <div className="workbench-grid">
            {/* 左侧：拟物挂件机柜与 SVG 香蕉插头连线层 */}
            <div
              ref={cabinetRef}
              className="cabinet-frame"
              onClick={() => {
                if (selectedTerminal !== null) setSelectedTerminal(null);
              }}
            >
              <div className="cabinet-topbar">
                <span>
                  操作提示：<strong>拖拽端子</strong> 或 <strong>先点起点再点终点</strong> 即可插线；点击任意导线可拆除
                  {selectedTerminal ? ` · 当前已选中起点 [${selectedTerminal}]，请点击目标端子` : ''}
                </span>
                {nextGuidedStep && (
                  <span className="wire-hint-badge">引导提示：{nextGuidedStep.tip}</span>
                )}
              </div>

              {activeSlice === 'dc-armature-resistance' ? (
                <CabinetSlice1
                  controls={controls1}
                  snapshot={snapshot.sliceId === 'dc-armature-resistance' ? snapshot : (null as never)}
                  wiredTerminals={wiredTerminals}
                  selectedTerminal={selectedTerminal}
                  guidedTerminals={guidedTerminals}
                  schematicFocusedTerminals={schematicFocusSet}
                  faultTerminals={faultTerminals}
                  registerTerminal={registerTerminal}
                  onTerminalActivate={handleTerminalActivate}
                  onTerminalPointerDown={handleTerminalPointerDown}
                  onControlsChange={(patch) => setControls1((prev) => ({ ...prev, ...patch }))}
                />
              ) : (
                <CabinetSlice2
                  controls={controls2}
                  snapshot={snapshot.sliceId === 'transformer-vector-group' ? snapshot : (null as never)}
                  wiredTerminals={wiredTerminals}
                  selectedTerminal={selectedTerminal}
                  guidedTerminals={guidedTerminals}
                  schematicFocusedTerminals={schematicFocusSet}
                  faultTerminals={faultTerminals}
                  registerTerminal={registerTerminal}
                  onTerminalActivate={handleTerminalActivate}
                  onTerminalPointerDown={handleTerminalPointerDown}
                  onControlsChange={(patch) => setControls2((prev) => ({ ...prev, ...patch }))}
                  onQuickProbe={handleQuickProbe}
                />
              )}

              <WiringOverlay
                containerRef={cabinetRef}
                terminalRefs={terminalRefs}
                wires={wires}
                faultWireIds={faultWireIds}
                guidedPair={nextGuidedStep?.pair ?? null}
                activeSourceTerminal={selectedTerminal}
                dragPointer={dragPointer}
                layoutNonce={layoutNonce}
                onRemoveWire={removeWire}
              />
            </div>

            {/* 右侧：常驻对照实验原理图 + 零基础伴学与物理透视 */}
            <aside className="companion-column" aria-label="原理图与伴学面板">
              <InteractiveSchematic
                sliceId={activeSlice}
                targetGroup={controls2.targetGroup}
                branches={snapshot.schematicBranches}
                onHighlightTerminals={(terms) => setSchematicFocusTerminals(terms)}
              />

              <GuideSidebar
                snapshot={snapshot}
                wires={wires}
                slice1Controls={controls1}
                slice2Controls={controls2}
                slice1RecordedCount={slice1RecordedCount}
                slice2RecordedKeys={slice2RecordedKeys}
              />
            </aside>
          </div>

          {/* 底部：指导书原格式数据表与 CSV/Markdown 导出 */}
          <DataTablePanel
            snapshot={snapshot}
            wires={wires}
            slice1Controls={controls1}
            slice2Controls={controls2}
            table11={table11}
            slice2Tables={slice2Tables}
            recordNotice={recordNotice}
            onRecordSlice1={handleRecordSlice1}
            onClearSlice1={() => {
              setTable11(createEmptyTable11());
              setRecordNotice('已清空表 1-1 数据。');
            }}
            onRecordSlice2={handleRecordSlice2}
            onClearSlice2={() => {
              setSlice2Tables((prev) => ({ ...prev, [controls2.targetGroup]: {} }));
              setRecordNotice(`已清空${controls2.targetGroup === 'YY12' ? '表 2-11' : '表 2-13'}数据。`);
            }}
          />
        </main>
      )}
    </div>
  );
};
