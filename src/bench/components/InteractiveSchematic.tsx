import React, { useEffect, useRef, useState } from 'react';
import type { SchematicBranchStatus, SliceId, TerminalId } from '../../contracts';
import { SLICE1_SCHEMATIC_HINTS } from '../../labs/slice1DcColdResistance';
import { SLICE2_SCHEMATIC_HINTS } from '../../labs/slice2TransformerVectorGroup';

interface InteractiveSchematicProps {
  sliceId: SliceId;
  targetGroup: 'YY12' | 'YD11';
  branches: SchematicBranchStatus;
  onHighlightTerminals: (terminals: TerminalId[]) => void;
}

function strokeFor(status: 'open' | 'connected' | 'fault' | undefined, isHovered: boolean): string {
  if (status === 'fault') return '#dc2626';
  if (isHovered) return '#0284c7';
  if (status === 'connected') return '#118a4e';
  return '#64748b';
}

function dashFor(status: 'open' | 'connected' | 'fault' | undefined): string | undefined {
  return status === 'connected' || status === 'fault' ? undefined : '5 4';
}

export const InteractiveSchematic: React.FC<InteractiveSchematicProps> = ({
  sliceId,
  targetGroup,
  branches,
  onHighlightTerminals,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [hoveredBranch, setHoveredBranch] = useState<string | null>(null);
  const [activeDesc, setActiveDesc] = useState<string>('把鼠标悬停或点击下方支路，实验台对应的两个接线端子会高亮提示！');
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const hints =
    sliceId === 'dc-armature-resistance'
      ? SLICE1_SCHEMATIC_HINTS
      : SLICE2_SCHEMATIC_HINTS[targetGroup];

  // Fallback for browsers without <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const selectHint = (branchId: string, desc: string, pairs: [TerminalId, TerminalId][]) => {
    setHoveredBranch(branchId);
    setActiveDesc(desc);
    const flat = [...new Set(pairs.flat())];
    onHighlightTerminals(flat);
  };

  const clearHint = () => {
    setHoveredBranch(null);
    onHighlightTerminals([]);
  };

  const renderSvg = (large = false) => {
    if (sliceId === 'dc-armature-resistance') {
      const sSrc = branches.src_pos_to_a_pos;
      const sR1 = branches.branch_r1_series;
      const sA = branches.branch_ammeter_series;
      const sM = branches.branch_armature_loop;
      const sV = branches.branch_voltmeter_parallel;

      return (
        <svg
          viewBox="0 0 420 220"
          role="img"
          aria-label="图 1-1 直流电枢冷态电阻测量实验原理电路图"
          style={{ width: '100%', height: large ? 420 : 210, display: 'block' }}
        >
          {/* 直流电源符号 */}
          <rect
            x="20" y="55" width="70" height="110" rx="6"
            fill={sSrc === 'fault' ? '#fef2f2' : '#f8fafc'}
            stroke={sSrc === 'fault' ? '#dc2626' : '#334155'}
            strokeWidth={sSrc === 'fault' ? '2.6' : '1.8'}
          />
          <text x="55" y="95" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">直流电枢</text>
          <text x="55" y="112" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">稳压电源</text>
          <text x="55" y="132" textAnchor="middle" fontSize="10" fill="#475569">0–220V</text>
          <text x="98" y="66" fontSize="13" fontWeight="800" fill="#dc2626">+</text>
          <text x="98" y="168" fontSize="14" fontWeight="800" fill="#0f172a">−</text>

          {/* R1 支路 */}
          <line
            x1="90" y1="70" x2="185" y2="70"
            stroke={strokeFor(sR1, hoveredBranch === 'branch_r1_series')}
            strokeWidth={3}
            strokeDasharray={dashFor(sR1)}
          />
          <rect x="122" y="59" width="44" height="22" rx="3" fill="#fff7ed" stroke={strokeFor(sR1, hoveredBranch === 'branch_r1_series')} strokeWidth="2" />
          <text x="144" y="74" textAnchor="middle" fontSize="11" fontWeight="700" fill="#9a3412">R1</text>

          {/* 安培表 A */}
          <line
            x1="185" y1="70" x2="275" y2="70"
            stroke={strokeFor(sA, hoveredBranch === 'branch_ammeter_series')}
            strokeWidth={3}
            strokeDasharray={dashFor(sA)}
          />
          <circle cx="225" cy="70" r="15" fill="#ffffff" stroke={strokeFor(sA, hoveredBranch === 'branch_ammeter_series')} strokeWidth="2.2" />
          <text x="225" y="74" textAnchor="middle" fontSize="12" fontWeight="800" fill="#0f172a">A</text>
          <text x="203" y="54" fontSize="11" fontWeight="700" fill="#dc2626">+</text>
          <text x="242" y="54" fontSize="11" fontWeight="700" fill="#0f172a">−</text>

          {/* 电枢支路 A1 - M - A2 - 回流 */}
          <path
            d="M 275 70 L 275 160 L 90 160"
            fill="none"
            stroke={strokeFor(sM, hoveredBranch === 'branch_armature_loop')}
            strokeWidth={3}
            strokeDasharray={dashFor(sM)}
          />
          <circle cx="275" cy="115" r="18" fill="#ffffff" stroke={strokeFor(sM, hoveredBranch === 'branch_armature_loop')} strokeWidth="2.4" />
          <text x="275" y="119" textAnchor="middle" fontSize="12" fontWeight="800" fill="#0f172a">M</text>
          <text x="285" y="88" fontSize="11" fontWeight="700" fill="#0f172a">A1</text>
          <text x="285" y="148" fontSize="11" fontWeight="700" fill="#0f172a">A2</text>

          {/* 电压表 V 并联 */}
          <path
            d="M 275 86 L 355 86 L 355 144 L 275 144"
            fill="none"
            stroke={strokeFor(sV, hoveredBranch === 'branch_voltmeter_parallel')}
            strokeWidth={2.6}
            strokeDasharray={dashFor(sV)}
          />
          <circle cx="355" cy="115" r="16" fill="#ffffff" stroke={strokeFor(sV, hoveredBranch === 'branch_voltmeter_parallel')} strokeWidth="2.2" />
          <text x="355" y="119" textAnchor="middle" fontSize="12" fontWeight="800" fill="#0f172a">V</text>
          <text x="364" y="94" fontSize="11" fontWeight="700" fill="#dc2626">+</text>
          <text x="364" y="140" fontSize="11" fontWeight="700" fill="#0f172a">−</text>
        </svg>
      );
    }

    const sHvN = branches.hv_star_neutral;
    const sHvS = branches.hv_supply;
    const sLvG = branches.lv_group_conn;
    const sRef = branches.common_ref_1u1_2u1;
    const sV = branches.ac_voltmeter;

    return (
      <svg
        viewBox="0 0 460 230"
        role="img"
        aria-label={targetGroup === 'YY12' ? '图 2-10 Y/Y-12 联接组原理图' : '图 2-12 Y/Δ-11 联接组原理图'}
        style={{ width: '100%', height: large ? 430 : 215, display: 'block' }}
      >
        {/* 主控屏三相交流源 */}
        <rect x="12" y="34" width="66" height="156" rx="6" fill="#f8fafc" stroke="#334155" strokeWidth="1.8" />
        <text x="45" y="102" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">三相</text>
        <text x="45" y="118" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">交流源</text>
        <text x="64" y="56" fontSize="11" fontWeight="800" fill="#d97706">U</text>
        <text x="64" y="114" fontSize="11" fontWeight="800" fill="#15803d">V</text>
        <text x="64" y="172" fontSize="11" fontWeight="800" fill="#dc2626">W</text>

        {/* 三相供电线 U/V/W -> 1U1/1V1/1W1 */}
        {[52, 110, 168].map((y) => (
          <line
            key={y}
            x1="78" y1={y} x2="128" y2={y}
            stroke={strokeFor(sHvS, hoveredBranch === 'hv_supply')}
            strokeWidth={2.8}
            strokeDasharray={dashFor(sHvS)}
          />
        ))}

        {/* 原方绕组 1U1-1U2, 1V1-1V2, 1W1-1W2 */}
        {[
          { y: 52, h: '1U1', t: '1U2' },
          { y: 110, h: '1V1', t: '1V2' },
          { y: 168, h: '1W1', t: '1W2' },
        ].map((item) => (
          <g key={item.h}>
            <circle cx="132" cy={item.y - 9} r="2.5" fill="#d96b1f" />
            <text x="114" y={item.y - 7} fontSize="10" fontWeight="700" fill="#9a3412">{item.h}</text>
            <path
              d={`M128,${item.y} L140,${item.y} A7,7 0 0,1 154,${item.y} A7,7 0 0,1 168,${item.y} A7,7 0 0,1 182,${item.y} L196,${item.y}`}
              fill="none" stroke="#9a3412" strokeWidth="2.2"
            />
            <text x="190" y={item.y - 7} fontSize="10" fontWeight="700" fill="#9a3412">{item.t}</text>
          </g>
        ))}

        {/* 高压中性点短接线 */}
        <path
          d="M 196 52 L 214 52 L 214 168 L 196 168 M 196 110 L 214 110"
          fill="none"
          stroke={strokeFor(sHvN, hoveredBranch === 'hv_star_neutral')}
          strokeWidth={3}
          strokeDasharray={dashFor(sHvN)}
        />

        {/* 跨侧公共点 1U1 - 2U1 */}
        <path
          d="M 128 52 L 128 20 L 340 20 L 340 52"
          fill="none"
          stroke={strokeFor(sRef, hoveredBranch === 'common_ref_1u1_2u1')}
          strokeWidth={3}
          strokeDasharray={dashFor(sRef)}
        />
        <text x="234" y="14" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0f172a">
          单点跨接 1U1 — 2U1
        </text>

        {/* 铁芯隔离线 */}
        <line x1="230" y1="36" x2="230" y2="188" stroke="#64748b" strokeWidth="2" />
        <line x1="236" y1="36" x2="236" y2="188" stroke="#64748b" strokeWidth="2" />

        {/* 副方绕组 2U2-2U1, 2V2-2V1, 2W2-2W1 */}
        {[
          { y: 52, t: '2U2', h: '2U1' },
          { y: 110, t: '2V2', h: '2V1' },
          { y: 168, t: '2W2', h: '2W1' },
        ].map((item) => (
          <g key={item.h}>
            <text x="256" y={item.y - 7} fontSize="10" fontWeight="700" fill="#1e40af">{item.t}</text>
            <path
              d={`M272,${item.y} L284,${item.y} A7,7 0 0,1 298,${item.y} A7,7 0 0,1 312,${item.y} A7,7 0 0,1 326,${item.y} L340,${item.y}`}
              fill="none" stroke="#1e40af" strokeWidth="2.2"
            />
            <circle cx="336" cy={item.y - 9} r="2.5" fill="#1d6fd6" />
            <text x="342" y={item.y - 7} fontSize="10" fontWeight="700" fill="#1e40af">{item.h}</text>
          </g>
        ))}

        {/* 副方接法 Y 或 Δ-11 */}
        {targetGroup === 'YY12' ? (
          <path
            d="M 272 52 L 252 52 L 252 168 L 272 168 M 272 110 L 252 110"
            fill="none"
            stroke={strokeFor(sLvG, hoveredBranch === 'lv_group_conn')}
            strokeWidth={3}
            strokeDasharray={dashFor(sLvG)}
          />
        ) : (
          <path
            d="M 340 52 L 368 52 L 368 82 L 256 82 L 256 110 L 272 110 M 340 110 L 368 110 L 368 140 L 256 140 L 256 168 L 272 168 M 340 168 L 378 168 L 378 198 L 246 198 L 246 52 L 272 52"
            fill="none"
            stroke={strokeFor(sLvG, hoveredBranch === 'lv_group_conn')}
            strokeWidth={2.6}
            strokeDasharray={dashFor(sLvG)}
          />
        )}

        {/* 交流电压表 V */}
        <path
          d="M 392 84 L 424 84 L 424 140 L 392 140"
          fill="none"
          stroke={strokeFor(sV, hoveredBranch === 'ac_voltmeter')}
          strokeWidth={2.4}
          strokeDasharray={dashFor(sV)}
        />
        <circle cx="424" cy="112" r="15" fill="#ffffff" stroke={strokeFor(sV, hoveredBranch === 'ac_voltmeter')} strokeWidth="2.2" />
        <text x="424" y="116" textAnchor="middle" fontSize="12" fontWeight="800" fill="#0f172a">V</text>
      </svg>
    );
  };

  return (
    <section className="side-card" aria-label="常驻对照实验原理电路图">
      <div className="side-card-header">
        <h2 className="side-card-title">
          对照实验电路图（{sliceId === 'dc-armature-resistance' ? '图 1-1' : targetGroup === 'YY12' ? '图 2-10 Y/Y-12' : '图 2-12 Y/Δ-11'}）
        </h2>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className="mini-btn"
            onClick={() => dialogRef.current?.showModal()}
          >
            放大查看
          </button>
          <button
            type="button"
            className="mini-btn"
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((v) => !v)}
          >
            {collapsed ? '展开' : '收起'}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="side-card-body">
          <div className="schematic-canvas-wrap">{renderSvg(false)}</div>
          <p style={{ fontSize: '0.78rem', color: '#334155', margin: '8px 0 4px' }}>{activeDesc}</p>

          <div className="schematic-branch-list">
            {hints.map((hint) => {
              const status = branches[hint.branchId];
              const badge =
                status === 'connected' ? '✓ 已连通' : status === 'fault' ? '⚠ 异常' : '○ 待接线';
              return (
                <button
                  key={hint.branchId}
                  type="button"
                  className={`branch-chip ${status ?? 'open'}`}
                  onMouseEnter={() => selectHint(hint.branchId, hint.description, hint.pairs)}
                  onMouseLeave={clearHint}
                  onFocus={() => selectHint(hint.branchId, hint.description, hint.pairs)}
                  onBlur={clearHint}
                  onClick={() => selectHint(hint.branchId, hint.description, hint.pairs)}
                >
                  <span>{hint.label}</span>
                  <strong>{badge}</strong>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 原生模态放大弹窗 */}
      <dialog
        ref={dialogRef}
        className="lab-dialog"
        {...({ closedby: 'any' } as Record<string, string>)}
        aria-labelledby="schematic-modal-title"
      >
        <div className="dialog-head">
          <h1 id="schematic-modal-title">
            {sliceId === 'dc-armature-resistance'
              ? '图 1-1 直流电枢绕组冷态电阻伏安法接线图'
              : targetGroup === 'YY12'
                ? '图 2-10 三相变压器 Y/Y-12 联接组接线图'
                : '图 2-12 三相变压器 Y/Δ-11 联接组接线图'}
          </h1>
          <form method="dialog">
            <button type="submit" className="mini-btn" autoFocus>
              关闭
            </button>
          </form>
        </div>
        <div className="dialog-body">
          <div className="schematic-canvas-wrap">{renderSvg(true)}</div>
          <p style={{ marginTop: 10, fontSize: '0.88rem', color: '#334155' }}>
            绿线代表你已经在实台正确连通的支路，虚线表示尚待连接，红线表示短路或极性反接故障。点击背景空白或按 Esc 即可退出放大视图。
          </p>
        </div>
      </dialog>
    </section>
  );
};
