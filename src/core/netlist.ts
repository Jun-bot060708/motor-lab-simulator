import { SLICE1_TERMINALS, SLICE2_TERMINALS } from '../contracts/types';
import type { SliceId, TerminalId, WireConnection } from '../contracts/types';
import { findWirePath, UnionFind } from './unionFind';

export type NodePair = readonly [string, string];

export function buildNetlist(sliceId: SliceId, wires: readonly WireConnection[]) {
  const terminals: readonly TerminalId[] =
    sliceId === 'dc-armature-resistance' ? SLICE1_TERMINALS : SLICE2_TERMINALS;
  const recognized = new Set(terminals);
  const validWires = wires.filter(w => recognized.has(w.from) && recognized.has(w.to));
  const equivalence = new UnionFind(terminals);
  for (const wire of validWires) equivalence.union(wire.from, wire.to);
  const node = (terminal: TerminalId) => equivalence.find(terminal);
  return {
    wires: validWires,
    ignoredWires: wires.filter(w => !recognized.has(w.from) || !recognized.has(w.to)),
    nodes: [...new Set(terminals.map(node))],
    node,
    same: (first: TerminalId, second: TerminalId) => node(first) === node(second),
    pair: (first: TerminalId, second: TerminalId) => [node(first), node(second)] as const,
    wirePath: (first: TerminalId, second: TerminalId) => findWirePath(validWires, first, second),
    peers: (terminal: TerminalId) => terminals.filter(peer => peer !== terminal && node(peer) === node(terminal)),
  };
}

export type Netlist = ReturnType<typeof buildNetlist>;

export function findReferences(
  nodes: readonly string[], conductivePairs: readonly NodePair[], preferred: readonly string[],
) {
  const components = new UnionFind(nodes);
  for (const [a, b] of conductivePairs) components.union(a, b);
  const referenceByComponent = new Map<string, string>();
  for (const node of [...preferred, ...nodes]) {
    const root = components.find(node);
    if (!referenceByComponent.has(root)) referenceByComponent.set(root, node);
  }
  const referenceNodes = new Set(referenceByComponent.values());
  const index = new Map<string, number>();
  for (const node of nodes) {
    if (!referenceNodes.has(node) && !index.has(node)) index.set(node, index.size);
  }
  return {
    index,
    sameComponent: (a: string, b: string) => components.find(a) === components.find(b),
  };
}
