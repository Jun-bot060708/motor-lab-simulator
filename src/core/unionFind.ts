import type { TerminalId, WireConnection } from '../contracts/types';

export class UnionFind<T> {
  private readonly parent = new Map<T, T>();
  private readonly rank = new Map<T, number>();

  constructor(values: Iterable<T>) {
    for (const value of values) {
      this.parent.set(value, value);
      this.rank.set(value, 0);
    }
  }

  find(value: T): T {
    if (!this.parent.has(value)) throw new Error('节点未注册');
    const parent = this.parent.get(value)!;
    if (Object.is(parent, value)) return parent;
    const root = this.find(parent);
    this.parent.set(value, root);
    return root;
  }

  union(first: T, second: T): void {
    const left = this.find(first);
    const right = this.find(second);
    if (Object.is(left, right)) return;
    const leftRank = this.rank.get(left)!;
    const rightRank = this.rank.get(right)!;
    if (leftRank < rightRank) {
      this.parent.set(left, right);
    } else {
      this.parent.set(right, left);
      if (leftRank === rightRank) this.rank.set(left, leftRank + 1);
    }
  }
}

export function findWirePath(
  wires: readonly WireConnection[], from: TerminalId, to: TerminalId,
): string[] | null {
  if (from === to) return [];
  const adjacency = new Map<TerminalId, { terminal: TerminalId; id: string }[]>();
  for (const wire of wires) {
    for (const [source, target] of [[wire.from, wire.to], [wire.to, wire.from]] as const) {
      const adjacent = adjacency.get(source) ?? [];
      adjacent.push({ terminal: target, id: wire.id });
      adjacency.set(source, adjacent);
    }
  }

  const previous = new Map<TerminalId, { terminal: TerminalId; id: string }>();
  const seen = new Set([from]);
  const queue = [from];
  for (const terminal of queue) {
    for (const edge of adjacency.get(terminal) ?? []) {
      if (seen.has(edge.terminal)) continue;
      seen.add(edge.terminal);
      previous.set(edge.terminal, { terminal, id: edge.id });
      if (edge.terminal === to) {
        const path = [];
        let cursor = to;
        while (cursor !== from) {
          const step = previous.get(cursor)!;
          path.push(step.id);
          cursor = step.terminal;
        }
        return path.reverse();
      }
      queue.push(edge.terminal);
    }
  }
  return null;
}
