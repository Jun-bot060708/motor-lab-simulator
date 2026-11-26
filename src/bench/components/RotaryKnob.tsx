import React, { useRef } from 'react';

export interface RotaryKnobPreset {
  label: string;
  value: number;
}

interface RotaryKnobProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  decimals?: number;
  presets?: readonly RotaryKnobPreset[];
  onChange: (nextValue: number) => void;
}

export const RotaryKnob: React.FC<RotaryKnobProps> = ({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  decimals = 0,
  presets = [],
  onChange,
}) => {
  const dragStartRef = useRef<{ startY: number; startValue: number } | null>(null);

  const clamped = Math.min(max, Math.max(min, value));
  const ratio = max > min ? (clamped - min) / (max - min) : 0;
  // 旋转角度范围：-135° 到 +135°
  const angleDeg = -135 + ratio * 270;

  const commit = (raw: number) => {
    const snapped = Math.round(raw / step) * step;
    const next = Math.min(max, Math.max(min, Number(snapped.toFixed(4))));
    onChange(next);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = { startY: e.clientY, startValue: clamped };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const dy = dragStartRef.current.startY - e.clientY;
    const span = max - min;
    commit(dragStartRef.current.startValue + (dy / 140) * span);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartRef.current) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      dragStartRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? step : -step;
    commit(clamped + delta);
  };

  return (
    <div className="knob-box">
      <div className="knob-header">
        <label htmlFor={id}>{label}</label>
        <span className="knob-readout">
          {clamped.toFixed(decimals)} {unit}
        </span>
      </div>
      <div className="knob-main">
        <div
          className="knob-dial"
          role="presentation"
          title="上下拖拽或滚轮调节旋钮"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onWheel={handleWheel}
        >
          <div className="knob-pointer" style={{ transform: `rotate(${angleDeg}deg)` }} />
        </div>
        <div className="knob-actions">
          <input
            id={id}
            className="knob-range-slider"
            type="range"
            min={min}
            max={max}
            step={step}
            value={clamped}
            aria-label={`${label}滑块调节`}
            onChange={(e) => commit(Number(e.target.value))}
          />
          <div className="knob-presets">
            <button
              type="button"
              className="mini-btn"
              aria-label={`${label}减少${step}${unit}`}
              onClick={() => commit(clamped - step)}
            >
              −
            </button>
            <button
              type="button"
              className="mini-btn"
              aria-label={`${label}增加${step}${unit}`}
              onClick={() => commit(clamped + step)}
            >
              +
            </button>
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                className={`mini-btn ${Math.abs(clamped - p.value) < step * 0.5 ? 'active' : ''}`}
                onClick={() => commit(p.value)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
