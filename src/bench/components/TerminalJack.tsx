import React from 'react';
import type { TerminalId } from '../../contracts';

export type JackTone = 'red' | 'black' | 'yellow' | 'green' | 'blue' | 'orange';

interface TerminalJackProps {
  terminalId: TerminalId;
  label: string;
  tone?: JackTone;
  wired?: boolean;
  selected?: boolean;
  guided?: boolean;
  schematicFocused?: boolean;
  faulted?: boolean;
  hint?: string;
  registerEl?: (id: TerminalId, el: HTMLButtonElement | null) => void;
  onActivate: (id: TerminalId) => void;
  onPointerDragStart?: (id: TerminalId, e: React.PointerEvent<HTMLButtonElement>) => void;
}

export const TerminalJack: React.FC<TerminalJackProps> = ({
  terminalId,
  label,
  tone = 'black',
  wired = false,
  selected = false,
  guided = false,
  schematicFocused = false,
  faulted = false,
  hint,
  registerEl,
  onActivate,
  onPointerDragStart,
}) => {
  const classes = [
    'terminal-btn',
    selected ? 'selected' : '',
    guided ? 'guided' : '',
    schematicFocused ? 'schematic-focus' : '',
    faulted ? 'fault' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      ref={(el) => registerEl?.(terminalId, el)}
      type="button"
      data-terminal-id={terminalId}
      className={classes}
      aria-label={`接线端子 ${label}${hint ? `（${hint}）` : ''}`}
      aria-pressed={selected}
      onClick={(e) => {
        e.stopPropagation();
        onActivate(terminalId);
      }}
      onPointerDown={(e) => {
        onPointerDragStart?.(terminalId, e);
      }}
    >
      <span className={`jack-socket tone-${tone} ${wired ? 'wired' : ''}`} aria-hidden="true" />
      <span className="terminal-label">{label}</span>
    </button>
  );
};
