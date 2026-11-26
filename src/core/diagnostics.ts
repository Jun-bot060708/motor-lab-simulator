import type { DiagnosticItem, TerminalId } from '../contracts/types';
import type { Netlist } from './netlist';

export function wireIdsFor(netlist: Netlist, pairs: readonly (readonly [TerminalId, TerminalId])[]) {
  const ids = new Set(pairs.flatMap(([from, to]) => netlist.wirePath(from, to) ?? []));
  return netlist.wires.map(wire => wire.id).filter((id, index, all) => ids.has(id) && all.indexOf(id) === index);
}

export function wiringDiagnostics(netlist: Netlist): DiagnosticItem[] {
  if (!netlist.ignoredWires.length) return [];
  return [{
    code: 'WIRE_WRONG_SLICE', severity: 'error', title: '存在其他实验的端子',
    message: '这些导线包含当前实验台未开放的端子，请拆除后重新接线。',
    terminals: [...new Set(netlist.ignoredWires.flatMap(wire => [wire.from, wire.to]))],
    wireIds: netlist.ignoredWires.map(wire => wire.id),
  }];
}

export function solverDiagnostic(): DiagnosticItem {
  return {
    code: 'SOLVER_FAILED', severity: 'error', title: '电路无法稳定求解',
    message: '请检查接线是否短接，以及电源和旋钮数值是否有效。',
  };
}
