import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import type { TerminalId, WireConnection } from '../../contracts';

interface Point {
  x: number;
  y: number;
}

interface WiringOverlayProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  terminalRefs: React.MutableRefObject<Map<TerminalId, HTMLButtonElement>>;
  wires: readonly WireConnection[];
  faultWireIds: ReadonlySet<string>;
  guidedPair?: [TerminalId, TerminalId] | null;
  activeSourceTerminal?: TerminalId | null;
  dragPointer?: Point | null;
  layoutNonce: number;
  onRemoveWire: (wireId: string) => void;
}

const WIRE_PALETTE = ['#ef4444', '#f59e0b', '#22c55e', '#38bdf8', '#a855f7', '#ec4899'];

function makeSagPath(a: Point, b: Point, sagIndex: number): string {
  const dx = Math.abs(b.x - a.x);
  const dy = Math.abs(b.y - a.y);
  const sag = Math.min(95, Math.max(24, dx * 0.22 + dy * 0.14 + (sagIndex % 3) * 10));
  const c1x = a.x + (b.x - a.x) * 0.28;
  const c1y = Math.max(a.y, b.y) + sag;
  const c2x = a.x + (b.x - a.x) * 0.72;
  const c2y = Math.max(a.y, b.y) + sag;
  return `M ${a.x} ${a.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${b.x} ${b.y}`;
}

export const WiringOverlay: React.FC<WiringOverlayProps> = ({
  containerRef,
  terminalRefs,
  wires,
  faultWireIds,
  guidedPair,
  activeSourceTerminal,
  dragPointer,
  layoutNonce,
  onRemoveWire,
}) => {
  const [positions, setPositions] = useState<Map<TerminalId, Point>>(new Map());

  const recompute = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const containerRect = container.getBoundingClientRect();
    const next = new Map<TerminalId, Point>();
    terminalRefs.current.forEach((btn, id) => {
      const socket = btn.querySelector('.jack-socket') as HTMLElement | null;
      const targetRect = (socket ?? btn).getBoundingClientRect();
      next.set(id, {
        x: targetRect.left - containerRect.left + targetRect.width / 2,
        y: targetRect.top - containerRect.top + targetRect.height / 2,
      });
    });
    setPositions(next);
  }, [containerRef, terminalRefs]);

  useLayoutEffect(() => {
    recompute();
  }, [recompute, wires, layoutNonce]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let rafId = 0;
    const schedule = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => recompute());
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(container);
    const grid = container.querySelector('.cabinet-modules-grid');
    if (grid) observer.observe(grid);
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, [containerRef, recompute, layoutNonce]);

  const activeStartPoint = activeSourceTerminal ? positions.get(activeSourceTerminal) : undefined;
  const guideStart = guidedPair ? positions.get(guidedPair[0]) : undefined;
  const guideEnd = guidedPair ? positions.get(guidedPair[1]) : undefined;

  return (
    <svg className="wiring-svg-layer" aria-hidden="true">
      {/* 引导模式提示虚线 */}
      {guideStart && guideEnd && (
        <path
          d={makeSagPath(guideStart, guideEnd, 0)}
          fill="none"
          stroke="#fbbf24"
          strokeWidth={4}
          strokeDasharray="8 6"
          opacity={0.9}
        />
      )}

      {/* 已插接导线 */}
      {wires.map((wire, idx) => {
        const p1 = positions.get(wire.from);
        const p2 = positions.get(wire.to);
        if (!p1 || !p2) return null;
        const isFault = faultWireIds.has(wire.id);
        const color = isFault ? '#ff4d4f' : wire.color ?? WIRE_PALETTE[idx % WIRE_PALETTE.length];
        const path = makeSagPath(p1, p2, idx);
        return (
          <g key={wire.id}>
            <path
              className="wire-hit"
              d={path}
              fill="none"
              stroke="transparent"
              strokeWidth={16}
              onClick={(e) => {
                e.stopPropagation();
                onRemoveWire(wire.id);
              }}
            >
              <title>{`点击拆除导线 (${wire.from} ↔ ${wire.to})`}</title>
            </path>
            <path
              className="wire-visible"
              d={path}
              fill="none"
              stroke={color}
              strokeWidth={isFault ? 4.8 : 3.8}
              strokeLinecap="round"
              opacity={0.94}
            />
            <circle cx={p1.x} cy={p1.y} r={5.5} fill={color} stroke="#0f172a" strokeWidth={1.5} />
            <circle cx={p2.x} cy={p2.y} r={5.5} fill={color} stroke="#0f172a" strokeWidth={1.5} />
          </g>
        );
      })}

      {/* 拖拽或点选预连橡皮筋线 */}
      {activeStartPoint && dragPointer && (
        <path
          d={makeSagPath(activeStartPoint, dragPointer, 1)}
          fill="none"
          stroke="#38bdf8"
          strokeWidth={3.2}
          strokeDasharray="6 5"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
};
