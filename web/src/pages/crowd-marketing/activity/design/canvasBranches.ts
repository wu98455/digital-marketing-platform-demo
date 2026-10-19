/** 拆分 / 优先级去重：分支配置与出边同步（不生成「人群节点」样式） */

export type SplitGroup = { name: string; ratio: number };

export type DedupePriorityRow = {
  sourceId: string;
  sourceType: string;
  sourceName: string;
  outputName: string;
};

export type BranchCanvasNode = {
  id: string;
  name: string;
  type: string;
  x: number;
  y: number;
  config?: string;
  meta?: Record<string, string>;
};

export type BranchCanvasEdge = {
  id: string;
  source: string;
  target: string;
  label?: string;
  sourceSide?: 'left' | 'right' | 'top' | 'bottom';
  targetSide?: 'left' | 'right' | 'top' | 'bottom';
};

const GAP_X = 220;
const GAP_Y = 100;

export function parseSplitGroups(meta?: Record<string, string>): SplitGroup[] {
  try {
    const raw = meta?.splitGroupsJson;
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .map((g: any, i: number) => ({
        name: String(g?.name || `拆分组${i + 1}`).trim() || `拆分组${i + 1}`,
        ratio: Math.max(0, Number(g?.ratio) || 0),
      }))
      .filter((g: SplitGroup) => g.name);
  } catch {
    return [];
  }
}

export function defaultSplitGroups(): SplitGroup[] {
  return [
    { name: '拆分组1', ratio: 50 },
    { name: '拆分组2', ratio: 50 },
  ];
}

export function formatSplitConfig(meta?: Record<string, string>): string {
  const groups = parseSplitGroups(meta);
  if (!groups.length) return '请配置拆分组占比';
  const sum = groups.reduce((s, g) => s + g.ratio, 0);
  const parts = groups.map((g) => `${g.name} ${g.ratio}%`).join(' / ');
  if (Math.abs(sum - 100) > 0.009) return `${parts}（合计 ${sum.toFixed(2)}%）`;
  return parts;
}

export function splitRatioSum(groups: SplitGroup[]): number {
  return groups.reduce((s, g) => s + (Number(g.ratio) || 0), 0);
}

export function parseDedupePriority(meta?: Record<string, string>): DedupePriorityRow[] {
  try {
    const raw = meta?.dedupePriorityJson;
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .map((r: any) => ({
        sourceId: String(r?.sourceId || ''),
        sourceType: String(r?.sourceType || ''),
        sourceName: String(r?.sourceName || ''),
        outputName: String(r?.outputName || r?.sourceName || '').trim(),
      }))
      .filter((r: DedupePriorityRow) => r.sourceId);
  } catch {
    return [];
  }
}

export function formatPriorityDedupeConfig(meta?: Record<string, string>): string {
  const rows = parseDedupePriority(meta);
  if (!rows.length) return '请连接上游并设置排重优先级';
  return `优先级去重（手机号/OneID）· ${rows.length} 路`;
}

/** 按已保存顺序合并当前入边，补全新连入、丢掉已断开 */
export function mergeDedupePriorityRows(
  saved: DedupePriorityRow[],
  inbound: { id: string; type: string; label: string }[],
): DedupePriorityRow[] {
  const byId = new Map(inbound.map((n) => [n.id, n]));
  const used = new Set<string>();
  const next: DedupePriorityRow[] = [];
  for (const row of saved) {
    const live = byId.get(row.sourceId);
    if (!live) continue;
    used.add(row.sourceId);
    next.push({
      sourceId: live.id,
      sourceType: live.type,
      sourceName: live.label,
      outputName: String(row.outputName || live.label).trim() || live.label,
    });
  }
  for (const n of inbound) {
    if (used.has(n.id)) continue;
    next.push({
      sourceId: n.id,
      sourceType: n.type,
      sourceName: n.label,
      outputName: n.label,
    });
  }
  return next;
}

/**
 * 同步源节点的分支出边：为每个 label 保证一条指向轻量分支节点的连线。
 * 分支节点仅显示名称（不做「人群节点」样式/文案）。
 */
export function syncLabeledBranchOuts(
  sourceId: string,
  labels: string[],
  allNodes: BranchCanvasNode[],
  allEdges: BranchCanvasEdge[],
): { nodes: BranchCanvasNode[]; edges: BranchCanvasEdge[] } {
  const source = allNodes.find((n) => n.id === sourceId);
  if (!source) return { nodes: allNodes, edges: allEdges };

  const cleanLabels = labels.map((l) => String(l || '').trim()).filter(Boolean);
  const oldStubIds = new Set(
    allNodes.filter((n) => n.meta?.branchOf === sourceId).map((n) => n.id),
  );

  // 保留非本源分支桩的节点；去掉旧分支桩
  let nodes = allNodes.filter((n) => n.meta?.branchOf !== sourceId);
  // 去掉从本源连出的、指向旧桩或将重建的边；保留连到「真实下游」且 label 仍有效的边
  let edges = allEdges.filter((e) => {
    if (e.source !== sourceId) return true;
    if (oldStubIds.has(e.target)) return false;
    return false; // 本源全部出边重建，避免脏 label
  });

  const mid = (cleanLabels.length - 1) / 2;
  cleanLabels.forEach((label, i) => {
    const nid = `n_br_${sourceId}_${i}`;
    const stub: BranchCanvasNode = {
      id: nid,
      name: label,
      type: '处理',
      x: source.x + GAP_X,
      y: source.y + (i - mid) * GAP_Y,
      config: '',
      meta: { branchOf: sourceId, branchStub: '1' },
    };
    nodes = [...nodes, stub];
    edges = [
      ...edges,
      {
        id: `e_${sourceId}_${nid}`,
        source: sourceId,
        target: nid,
        // 分支出边不在连线上显示名称（名称落在分支节点上）
        sourceSide: 'right',
        targetSide: 'left',
      },
    ];
  });

  return { nodes, edges };
}

/** 删除源节点时级联删除其分支桩 */
export function cascadeBranchStubIds(
  sourceId: string,
  allNodes: BranchCanvasNode[],
): Set<string> {
  const ids = new Set<string>([sourceId]);
  allNodes.forEach((n) => {
    if (n.meta?.branchOf === sourceId) ids.add(n.id);
  });
  return ids;
}
