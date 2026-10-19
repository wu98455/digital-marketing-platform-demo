import {
  AimOutlined,
  ApartmentOutlined,
  CaretRightOutlined,
  CloudUploadOutlined,
  CompressOutlined,
  DeleteOutlined,
  DiffOutlined,
  EllipsisOutlined,
  ExpandOutlined,
  FilterOutlined,
  FormOutlined,
  GiftOutlined,
  HistoryOutlined,
  MergeCellsOutlined,
  MessageOutlined,
  ClusterOutlined,
  PartitionOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  QuestionCircleOutlined,
  RedoOutlined,
  SaveOutlined,
  SearchOutlined,
  SplitCellsOutlined,
  StarOutlined,
  SwapOutlined,
  TagsOutlined,
  ThunderboltOutlined,
  UndoOutlined,
  ZoomInOutlined,
  ZoomOutOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { history, request, useAccess, useLocation, useModel, useParams } from '@umijs/max';
import {
  Alert,
  Button,
  Cascader,
  Collapse,
  DatePicker,
  Drawer,
  Dropdown,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Radio,
  Select,
  Space,
  Table,
  Tag,
  TimePicker,
  Tooltip,
  Typography,
  message,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PageLogicTitle } from '@/components/ModuleLogic';
import { pageHeader } from '@/utils/pageHeader';
import TagRuleConditionsEditor from '@/pages/tag-center/components/TagRuleConditionsEditor';
import {
  PRODUCT_CATEGORY_OPTIONS,
  BROWSE_PAGE_CASCADE,
  CART_PRODUCT_CASCADE,
  CHANNEL_CODE_OPTIONS,
  JOIN_SPECIAL_CASCADE,
  SHARE_ACTIVITY_CASCADE,
  VISIT_CHANNEL_CASCADE,
  emptyTagRuleConditions,
  hasAnyDimCondition,
  normalizeTagRuleConditions,
  type TagRuleConditions,
} from '@/utils/tagRuleTypes';
import { getPointsMax } from '@/utils/pointsConfigStore';
import { resolveSmsLibraryEntry } from '@/utils/smsTemplateStore';
import { getFavoriteTagKeys, getRecentTagKeys, tagIdentity } from '@/utils/tagFavorites';
import { MARKETING_CENTERS } from '@/utils/centers';
import { useAllowedCenters } from '@/utils/useAllowedCenters';
import {
  pickTestResultPresentation,
  runCanvasTest,
  type TestRunResult,
} from './testRun';
import {
  applyReachIdentity,
  isReachNode,
  isWecomNode,
  validateMultiReachNames,
  WECOM_NODE_NAME,
  WECOM_NODE_NAME_LEGACY,
} from './canvasReach';
import {
  cascadeBranchStubIds,
  defaultSplitGroups,
  formatPriorityDedupeConfig,
  formatSplitConfig,
  mergeDedupePriorityRows,
  parseDedupePriority,
  parseSplitGroups,
  splitRatioSum,
  syncLabeledBranchOuts,
  type DedupePriorityRow,
  type SplitGroup,
} from './canvasBranches';
import ModuleLogicButton from '@/components/ModuleLogic';
import './canvas.less';

/** 节点配置弹窗挂逻辑说明 */
const NODE_LOGIC_IDS: Record<string, string> = {
  选人: 'canvas-node-pick',
  发短信: 'canvas-node-sms',
  [WECOM_NODE_NAME]: 'canvas-node-wecom',
  [WECOM_NODE_NAME_LEGACY]: 'canvas-node-wecom',
  小程序发券: 'canvas-node-coupon',
  发优惠券: 'canvas-node-coupon',
  加积分: 'canvas-node-points',
  等待: 'canvas-node-wait',
  是否购买: 'canvas-node-judge',
  是否访问: 'canvas-node-visit',
  去重: 'canvas-node-dedupe',
  排重: 'canvas-node-dedupe',
  拆分: 'canvas-node-split',
  随机抽取: 'canvas-node-sample',
  排除: 'canvas-node-setop',
  合并: 'canvas-node-setop',
  交集: 'canvas-node-setop',
  开始: 'canvas-node-start',
  结束: 'canvas-node-end',
};

type CanvasNode = {
  id: string;
  name: string;
  type: string;
  icon?: string;
  x: number;
  y: number;
  config?: string;
  meta?: Record<string, string>;
};

type PortSide = 'left' | 'right' | 'top' | 'bottom';

type CanvasEdge = {
  id: string;
  source: string;
  target: string;
  /** 判断节点出边：已购买 / 未购买 */
  label?: string;
  sourceSide?: PortSide;
  targetSide?: PortSide;
};

const JUDGE_BRANCH_LABELS = ['已购买', '未购买'] as const;
const PORT_SIDES: PortSide[] = ['top', 'right', 'bottom', 'left'];

const CANVAS_NODE_GAP_X = 220;
const CANVAS_NODE_GAP_Y = 160;
const CANVAS_LAYOUT_START_X = 80;
const CANVAS_LAYOUT_START_Y = 80;
/** 同行布局基准高度：按中心对齐，避免开始圆与卡片锚点错位出「小台阶」 */
const CANVAS_ROW_NODE_H = 92;
/** 水平/垂直锚点 Y（或 X）差小于此值时视为共线，直接拉直 */
const EDGE_ALIGN_EPS = 14;
/** 不超过此数量时单行横向流程图；超出再折行（蛇形，续接在上一行末节点下方） */
const CANVAS_MAX_NODES_PER_ROW = 8;

function normalizeCanvasNodeName(name?: string) {
  if (name === '人群' || name === '人群圈选') return '选人';
  if (name === '排重') return '去重';
  return name || '节点';
}

/** 「是否购买」判断节点（布局/默认边专用） */
function isJudgeNode(node?: CanvasNode | null) {
  return !!node && node.name === '是否购买';
}

function isVisitJudgeNode(node?: CanvasNode | null) {
  return !!node && node.name === '是否访问';
}

function isCouponNode(node?: CanvasNode | null) {
  return !!node && (node.name === '小程序发券' || node.name === '发优惠券');
}

const nodeSize = (node: CanvasNode) =>
  node.type === '开始' ? { w: 72, h: 72 } : { w: 128, h: 92 };

/** 同行节点按垂直中心对齐后的 top */
function rowAlignedY(type: string | undefined, rowTop: number) {
  const h = type === '开始' ? 72 : CANVAS_ROW_NODE_H;
  return rowTop + (CANVAS_ROW_NODE_H - h) / 2;
}

function portPoint(node: CanvasNode, side: PortSide) {
  const { w, h } = nodeSize(node);
  if (side === 'left') return { x: node.x, y: node.y + h / 2 };
  if (side === 'right') return { x: node.x + w, y: node.y + h / 2 };
  if (side === 'top') return { x: node.x + w / 2, y: node.y };
  return { x: node.x + w / 2, y: node.y + h };
}

function nearestPortSide(node: CanvasNode, worldX: number, worldY: number): PortSide {
  let best: PortSide = 'left';
  let bestD = Infinity;
  PORT_SIDES.forEach((side) => {
    const p = portPoint(node, side);
    const d = (p.x - worldX) ** 2 + (p.y - worldY) ** 2;
    if (d < bestD) {
      bestD = d;
      best = side;
    }
  });
  return best;
}

/** 未指定锚点时，按两节点相对位置自动选边 */
function autoPortSides(from: CanvasNode, to: CanvasNode): { sourceSide: PortSide; targetSide: PortSide } {
  const { w: fw, h: fh } = nodeSize(from);
  const { w: tw, h: th } = nodeSize(to);
  const dx = to.x + tw / 2 - (from.x + fw / 2);
  const dy = to.y + th / 2 - (from.y + fh / 2);
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0
      ? { sourceSide: 'right', targetSide: 'left' }
      : { sourceSide: 'left', targetSide: 'right' };
  }
  return dy >= 0
    ? { sourceSide: 'bottom', targetSide: 'top' }
    : { sourceSide: 'top', targetSide: 'bottom' };
}

type Pt = { x: number; y: number };

function stubPoint(x: number, y: number, side: PortSide, len = 28): Pt {
  if (side === 'left') return { x: x - len, y };
  if (side === 'right') return { x: x + len, y };
  if (side === 'top') return { x, y: y - len };
  return { x, y: y + len };
}

/** 正交折线（直角拐点）；近乎共线时直接拉直，避免无意义小台阶 */
function buildEdgePoints(
  x1: number,
  y1: number,
  sourceSide: PortSide,
  x2: number,
  y2: number,
  targetSide: PortSide,
): Pt[] {
  const sourceHoriz = sourceSide === 'left' || sourceSide === 'right';
  const targetHoriz = targetSide === 'left' || targetSide === 'right';

  // 左右互连且高度接近 → 一条水平直线（或极浅斜线，无拐点）
  if (sourceHoriz && targetHoriz && Math.abs(y1 - y2) <= EDGE_ALIGN_EPS) {
    return [
      { x: x1, y: y1 },
      { x: x2, y: y2 },
    ];
  }
  // 上下互连且水平接近 → 一条竖直线
  if (!sourceHoriz && !targetHoriz && Math.abs(x1 - x2) <= EDGE_ALIGN_EPS) {
    return [
      { x: x1, y: y1 },
      { x: x2, y: y2 },
    ];
  }

  const startExit = stubPoint(x1, y1, sourceSide);
  const endEntry = stubPoint(x2, y2, targetSide);
  const points: Pt[] = [{ x: x1, y: y1 }, startExit];
  const sx = startExit.x;
  const sy = startExit.y;
  const ex = endEntry.x;
  const ey = endEntry.y;

  if (sourceHoriz && targetHoriz) {
    if (Math.abs(sy - ey) > EDGE_ALIGN_EPS) {
      const facing =
        (sourceSide === 'right' && targetSide === 'left' && sx <= ex) ||
        (sourceSide === 'left' && targetSide === 'right' && sx >= ex);
      if (facing) {
        const midX = (sx + ex) / 2;
        points.push({ x: midX, y: sy }, { x: midX, y: ey });
      } else {
        const midY = (sy + ey) / 2;
        points.push({ x: sx, y: midY }, { x: ex, y: midY });
      }
    }
  } else if (!sourceHoriz && !targetHoriz) {
    if (Math.abs(sx - ex) > EDGE_ALIGN_EPS) {
      const facing =
        (sourceSide === 'bottom' && targetSide === 'top' && sy <= ey) ||
        (sourceSide === 'top' && targetSide === 'bottom' && sy >= ey);
      if (facing) {
        const midY = (sy + ey) / 2;
        points.push({ x: sx, y: midY }, { x: ex, y: midY });
      } else {
        const midX = (sx + ex) / 2;
        points.push({ x: midX, y: sy }, { x: midX, y: ey });
      }
    }
  } else if (sourceHoriz) {
    points.push({ x: ex, y: sy });
  } else {
    points.push({ x: sx, y: ey });
  }

  points.push(endEntry, { x: x2, y: y2 });
  return points;
}

function pointsToPath(points: Pt[]) {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
}

function pointAlongPath(points: Pt[], ratio: number): Pt {
  if (points.length < 2) return points[0] || { x: 0, y: 0 };
  let total = 0;
  const segs: number[] = [];
  for (let i = 1; i < points.length; i += 1) {
    const len = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    segs.push(len);
    total += len;
  }
  if (total < 0.5) return points[0];
  let remain = total * Math.min(1, Math.max(0, ratio));
  for (let i = 1; i < points.length; i += 1) {
    const seg = segs[i - 1];
    if (remain <= seg) {
      const t = seg === 0 ? 0 : remain / seg;
      return {
        x: points[i - 1].x + (points[i].x - points[i - 1].x) * t,
        y: points[i - 1].y + (points[i].y - points[i - 1].y) * t,
      };
    }
    remain -= seg;
  }
  return points[points.length - 1];
}

/** 旅程节点坐标：能一行就一行，多了才换行；同行按中心对齐 */
function layoutFlowNodes(
  apiNodes: { id?: string; name?: string; type?: string; config?: string; meta?: Record<string, string> }[],
): CanvasNode[] {
  const count = apiNodes.length;
  const singleRow = count <= CANVAS_MAX_NODES_PER_ROW;
  return apiNodes.map((n, i) => {
    let x: number;
    let rowTop: number;
    if (singleRow) {
      x = CANVAS_LAYOUT_START_X + i * CANVAS_NODE_GAP_X;
      rowTop = CANVAS_LAYOUT_START_Y;
    } else {
      const row = Math.floor(i / CANVAS_MAX_NODES_PER_ROW);
      const idxInRow = i % CANVAS_MAX_NODES_PER_ROW;
      const col = row % 2 === 0 ? idxInRow : CANVAS_MAX_NODES_PER_ROW - 1 - idxInRow;
      x = CANVAS_LAYOUT_START_X + col * CANVAS_NODE_GAP_X;
      rowTop = CANVAS_LAYOUT_START_Y + row * CANVAS_NODE_GAP_Y;
    }
    return {
      id: n.id || `n${i}`,
      name: normalizeCanvasNodeName(n.name),
      type: n.type || '触达',
      config: n.config,
      meta: n.meta,
      x,
      y: rowAlignedY(n.type, rowTop),
    };
  });
}

/** 按连线拓扑自动排版：层序从左到右，同层纵向展开；分支桩贴近其源节点 */
function autoLayoutByEdges(
  allNodes: CanvasNode[],
  allEdges: CanvasEdge[],
): { nodes: CanvasNode[]; edges: CanvasEdge[] } {
  if (!allNodes.length) return { nodes: allNodes, edges: allEdges };
  const byId = new Map(allNodes.map((n) => [n.id, n]));
  const outs = new Map<string, string[]>();
  const ins = new Map<string, string[]>();
  allNodes.forEach((n) => {
    outs.set(n.id, []);
    ins.set(n.id, []);
  });
  allEdges.forEach((e) => {
    if (!byId.has(e.source) || !byId.has(e.target)) return;
    outs.get(e.source)!.push(e.target);
    ins.get(e.target)!.push(e.source);
  });

  const depth = new Map<string, number>();
  const start = allNodes.find((n) => n.type === '开始');
  const queue: string[] = [];
  if (start) {
    depth.set(start.id, 0);
    queue.push(start.id);
  } else {
    allNodes.forEach((n) => {
      if (!(ins.get(n.id) || []).length) {
        depth.set(n.id, 0);
        queue.push(n.id);
      }
    });
  }
  while (queue.length) {
    const id = queue.shift()!;
    const d = depth.get(id) || 0;
    (outs.get(id) || []).forEach((tid) => {
      const next = d + 1;
      if (!depth.has(tid) || (depth.get(tid) || 0) < next) {
        depth.set(tid, next);
        queue.push(tid);
      }
    });
  }
  allNodes.forEach((n) => {
    if (!depth.has(n.id)) depth.set(n.id, 0);
  });

  const layers = new Map<number, CanvasNode[]>();
  allNodes.forEach((n) => {
    // 分支桩先不进层表，稍后贴源节点放置
    if (n.meta?.branchStub === '1') return;
    const d = depth.get(n.id) || 0;
    if (!layers.has(d)) layers.set(d, []);
    layers.get(d)!.push(n);
  });

  const pos = new Map<string, { x: number; y: number }>();
  const maxDepth = Math.max(0, ...[...depth.values()]);
  for (let d = 0; d <= maxDepth; d += 1) {
    const layer = (layers.get(d) || []).slice().sort((a, b) => a.y - b.y || a.x - b.x);
    const totalH = Math.max(0, (layer.length - 1) * CANVAS_NODE_GAP_Y);
    const startY = CANVAS_LAYOUT_START_Y + Math.max(0, (200 - totalH) / 2);
    layer.forEach((n, i) => {
      pos.set(n.id, {
        x: CANVAS_LAYOUT_START_X + d * CANVAS_NODE_GAP_X,
        y: rowAlignedY(n.type, startY + i * CANVAS_NODE_GAP_Y),
      });
    });
  }

  // 分支出口：按源节点右侧纵向排列
  const stubsBySource = new Map<string, CanvasNode[]>();
  allNodes.forEach((n) => {
    if (n.meta?.branchStub !== '1' || !n.meta.branchOf) return;
    const sid = n.meta.branchOf;
    if (!stubsBySource.has(sid)) stubsBySource.set(sid, []);
    stubsBySource.get(sid)!.push(n);
  });
  stubsBySource.forEach((stubs, sid) => {
    const srcPos = pos.get(sid) || { x: CANVAS_LAYOUT_START_X, y: CANVAS_LAYOUT_START_Y };
    const ordered = stubs.slice().sort((a, b) => a.y - b.y || a.x - b.x);
    const mid = (ordered.length - 1) / 2;
    ordered.forEach((n, i) => {
      pos.set(n.id, {
        x: srcPos.x + CANVAS_NODE_GAP_X,
        y: rowAlignedY(n.type, srcPos.y + (i - mid) * 100),
      });
    });
  });

  const nodes = allNodes.map((n) => {
    const p = pos.get(n.id);
    return p ? { ...n, x: p.x, y: p.y } : n;
  });
  // 保留原有锚点（sourceSide/targetSide）：只整理节点位置与折线，不改用户选定的出/入锚点
  return { nodes, edges: allEdges };
}

/**
 * 含「是否购买」时：主链单行到判断；未购买向右接发券；已购买从判断底部接结束左侧
 */
function applyJudgeBranchLayout(nodes: CanvasNode[]): CanvasNode[] {
  const judge = nodes.find((n) => isJudgeNode(n));
  const end = nodes.find((n) => n.type === '结束');
  if (!judge || !end) return nodes;
  const coupon = nodes.find((n) => isCouponNode(n));
  const judgeIdx = nodes.findIndex((n) => n.id === judge.id);
  const judgeX = CANVAS_LAYOUT_START_X + judgeIdx * CANVAS_NODE_GAP_X;
  const rowTop = CANVAS_LAYOUT_START_Y;
  const couponX = judgeX + CANVAS_NODE_GAP_X;
  const branchRowTop = rowTop + CANVAS_NODE_GAP_Y;
  return nodes.map((n, i) => {
    if (i <= judgeIdx && n.id !== end.id && n.id !== coupon?.id) {
      return {
        ...n,
        x: CANVAS_LAYOUT_START_X + i * CANVAS_NODE_GAP_X,
        y: rowAlignedY(n.type, rowTop),
      };
    }
    if (coupon && n.id === coupon.id) {
      return {
        ...n,
        x: couponX,
        y: rowAlignedY(n.type, rowTop),
      };
    }
    if (n.id === end.id) {
      return {
        ...n,
        x: coupon ? couponX : judgeX,
        y: rowAlignedY(n.type, branchRowTop),
      };
    }
    return n;
  });
}

function buildDefaultEdges(mapped: CanvasNode[]): CanvasEdge[] {
  const judge = mapped.find((n) => isJudgeNode(n));
  const end = mapped.find((n) => n.type === '结束');
  const coupon = mapped.find((n) => isCouponNode(n));

  if (judge && end) {
    const edges: CanvasEdge[] = [];
    const judgeIdx = mapped.findIndex((n) => n.id === judge.id);
    for (let i = 0; i < judgeIdx; i += 1) {
      const from = mapped[i];
      const to = mapped[i + 1];
      if (!from || !to || to.id === end.id) continue;
      edges.push({
        id: `e_${from.id}_${to.id}`,
        source: from.id,
        target: to.id,
        sourceSide: 'right',
        targetSide: 'left',
      });
    }
    if (coupon) {
      edges.push({
        id: `e_${judge.id}_${coupon.id}`,
        source: judge.id,
        target: coupon.id,
        label: '未购买',
        sourceSide: 'right',
        targetSide: 'left',
      });
      edges.push({
        id: `e_${coupon.id}_${end.id}`,
        source: coupon.id,
        target: end.id,
        sourceSide: 'bottom',
        targetSide: 'top',
      });
    }
    // 一锚点一线：已购买走判断底部 → 结束左侧（顶部留给发券）
    edges.push({
      id: `e_${judge.id}_${end.id}_bought`,
      source: judge.id,
      target: end.id,
      label: '已购买',
      sourceSide: 'bottom',
      targetSide: coupon ? 'left' : 'top',
    });
    return edges;
  }

  const nextEdges: CanvasEdge[] = [];
  for (let i = 0; i < mapped.length - 1; i += 1) {
    const from = mapped[i];
    const to = mapped[i + 1];
    nextEdges.push({
      id: `e_${from.id}_${to.id}`,
      source: from.id,
      target: to.id,
      sourceSide: 'right',
      targetSide: 'left',
    });
  }
  return nextEdges;
}

/** 短信通道类型 */
const SMS_CHANNEL_TYPES = [
  { value: 'normal', label: '普通短信' },
  { value: '5g', label: '5G短信（待确定）' },
] as const;

const PURCHASE_SCOPE_OPTIONS = [
  { value: 'any', label: '任意订单' },
  { value: 'category', label: '指定商品类目' },
] as const;

function selectedTagKeys(meta?: Record<string, string>): string[] {
  if (meta?.tagKeys) {
    return meta.tagKeys
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (meta?.tagKey) return [meta.tagKey];
  return [];
}

function formatWaitConfig(meta?: Record<string, string>) {
  const amount = Number(meta?.waitAmount ?? meta?.waitDays ?? '3');
  const unit = meta?.waitUnit || 'day';
  if (!Number.isFinite(amount) || amount <= 0) return '立即';
  return unit === 'hour' ? `等待 ${amount} 小时` : `等待 ${amount} 天`;
}

function formatJudgeConfig(meta?: Record<string, string>) {
  const scope = meta?.purchaseScope || 'any';
  if (scope === 'category') {
    const cats = (meta?.purchaseCategories || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const catText = cats.length
      ? cats.slice(0, 2).join('、') + (cats.length > 2 ? '等' : '')
      : '指定类目';
    return `是否购买（到达时判定·${catText}）`;
  }
  return '是否购买（到达时判定·任意订单）';
}

const VISIT_BEHAVIOR_ACTION_OPTIONS = [
  { label: '浏览', value: '浏览' },
  { label: '加购', value: '加购' },
  { label: '分享', value: '分享' },
  { label: '登录', value: '登录' },
  { label: '活动访问', value: '活动访问' },
  { label: '活动参与', value: '活动参与' },
  { label: '搜索', value: '搜索' },
  { label: '商品详情点击', value: '商品详情点击' },
];

const visitCascadeItemStyle: React.CSSProperties = {
  display: 'inline-flex',
  flexDirection: 'column',
  marginBottom: 16,
  marginInlineEnd: 16,
  verticalAlign: 'top',
  width: '100%',
};

function parseVisitJsonPaths(raw?: string): string[][] | undefined {
  if (!raw?.trim()) return undefined;
  try {
    const v = JSON.parse(raw);
    if (!Array.isArray(v) || !v.length) return undefined;
    return v.map((x) => (Array.isArray(x) ? x.map(String) : [String(x)]));
  } catch {
    return undefined;
  }
}

function patchVisitActions(
  meta: Record<string, string> | undefined,
  actions: string[],
): Record<string, string> {
  const next: Record<string, string> = {
    ...(meta || {}),
    visitBehaviorActions: actions.join(','),
  };
  const keep = (flag: boolean, key: string) => {
    if (!flag) delete next[key];
  };
  keep(actions.includes('浏览'), 'visitBrowsePages');
  keep(actions.includes('浏览'), 'visitBrowseDuration');
  keep(actions.includes('加购'), 'visitCartProducts');
  keep(actions.includes('分享'), 'visitShareActivities');
  keep(actions.includes('登录'), 'visitLoginChannels');
  keep(actions.includes('活动访问'), 'visitVisitChannels');
  keep(actions.includes('活动参与'), 'visitJoinSpecials');
  keep(actions.includes('搜索'), 'visitSearchQuery');
  keep(actions.includes('商品详情点击'), 'visitDetailProducts');
  return next;
}

function formatVisitConfig(meta?: Record<string, string>) {
  const actions = (meta?.visitBehaviorActions || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!actions.length) return '是否访问（请配置用户行为）';
  const actText = actions.slice(0, 2).join('、') + (actions.length > 2 ? '等' : '');
  return `是否访问（${actText}）`;
}

function formatPointsConfig(meta?: Record<string, string>) {
  const n = meta?.points || '100';
  return `赠送 ${n} 积分`;
}

function truncateText(text: string, max = 28) {
  const t = String(text || '').trim();
  if (!t) return '';
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

/** 节点卡片矩形内短文案（过长省略） */
function formatSmsConfig(meta?: Record<string, string>) {
  const content =
    meta?.smsContent ||
    resolveSmsLibraryEntry(meta?.smsTemplateKey)?.content ||
    '';
  return truncateText(content, 36) || '请填写短信内容';
}

/** Tooltip / 详情用完整文案（短信为全文） */
function formatNodeCardFullDesc(node: CanvasNode): string {
  const raw = String(node.config || '').trim();
  if (node.name === '选人' || node.type === '人群') {
    return formatNodeCardDesc(node);
  }
  if (node.name === '发短信') {
    return (
      String(node.meta?.smsContent || '').trim() ||
      resolveSmsLibraryEntry(node.meta?.smsTemplateKey)?.content ||
      raw ||
      '请填写短信内容'
    );
  }
  if (node.name === '是否访问') {
    return formatVisitConfig(node.meta);
  }
  return raw || formatNodeCardDesc(node);
}

function parseAudienceRuleConditions(meta?: Record<string, string>): TagRuleConditions {
  try {
    const raw = meta?.ruleConditionsJson;
    if (!raw) return emptyTagRuleConditions();
    return normalizeTagRuleConditions(JSON.parse(raw));
  } catch {
    return emptyTagRuleConditions();
  }
}

function formatSetOpConfig(node: CanvasNode): string {
  if (node.name === '排除') {
    const base = node.meta?.setOpBaseLabel || '';
    const ex = node.meta?.setOpExcludeLabels || '';
    if (!base && !ex) return '请配置：从谁排除谁（最多 2 个选人）';
    if (!base || !ex) return '请完整选择排除双方';
    return `从 ${base} 排除 ${ex}`;
  }
  const labels = node.meta?.setOpSourceLabels || '';
  if (node.name === '合并') return labels ? `合并：${labels}` : '请将至少 2 个选人连入本节点';
  if (node.name === '交集') return labels ? `交集：${labels}` : '请将至少 2 个选人连入本节点';
  return String(node.config || '').trim();
}

function isSetOpNodeName(name?: string) {
  return name === '排除' || name === '合并' || name === '交集';
}

function isAudienceNode(node?: CanvasNode | null) {
  return !!node && (node.type === '人群' || node.name === '选人');
}

function isSplitNode(node?: CanvasNode | null) {
  return !!node && node.name === '拆分';
}

function isPriorityDedupeNode(node?: CanvasNode | null) {
  return !!node && (node.name === '去重' || node.name === '排重');
}

function isBranchStubNode(node?: CanvasNode | null) {
  return !!node && node.meta?.branchStub === '1';
}

/** 连入集合节点的选人：按画布位置（上→下、左→右）稳定排序 */
function inboundAudienceNodes(
  opNodeId: string,
  allNodes: CanvasNode[],
  allEdges: CanvasEdge[],
): CanvasNode[] {
  return allEdges
    .filter((e) => e.target === opNodeId)
    .map((e) => allNodes.find((n) => n.id === e.source))
    .filter((n): n is CanvasNode => isAudienceNode(n))
    .sort((a, b) => a.y - b.y || a.x - b.x);
}

/** 去重入边：任意上游（不含开始/分支桩） */
function inboundNodesForDedupe(
  opNodeId: string,
  allNodes: CanvasNode[],
  allEdges: CanvasEdge[],
): CanvasNode[] {
  return allEdges
    .filter((e) => e.target === opNodeId)
    .map((e) => allNodes.find((n) => n.id === e.source))
    .filter(
      (n): n is CanvasNode =>
        !!n && n.type !== '开始' && !isBranchStubNode(n) && n.id !== opNodeId,
    )
    .sort((a, b) => a.y - b.y || a.x - b.x);
}

function audienceShortLabel(n: CanvasNode): string {
  const custom = String(n.meta?.audienceNodeName || '').trim();
  if (custom) return custom;
  const desc = formatNodeCardDesc(n);
  return desc && desc !== n.name ? desc : n.name;
}

function tagNamesForAutofill(
  keys: string[],
  tagOptions: { key: string; tag: string }[],
  tagLogic?: string,
): string {
  const picked = keys
    .map((k) => tagOptions.find((x) => x.key === k))
    .filter(Boolean) as { key: string; tag: string }[];
  if (!picked.length) return '';
  const joiner = tagLogic === 'and' ? '∩' : '∪';
  return picked.length === 1 ? picked[0].tag : picked.map((x) => x.tag).join(joiner);
}

/** 排除：保留用户下拉选择；合并/交集仍由连线推导 */
function applySetOpFromEdges(
  node: CanvasNode,
  allNodes: CanvasNode[],
  allEdges: CanvasEdge[],
): CanvasNode {
  if (!isSetOpNodeName(node.name)) return node;
  const inbound = inboundAudienceNodes(node.id, allNodes, allEdges);
  if (node.name === '排除') {
    const limited = inbound.slice(0, 2);
    const idSet = new Set(limited.map((n) => n.id));
    let baseId = String(node.meta?.setOpBaseId || '');
    let excludeId = String(node.meta?.setOpExcludeIds || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)[0] || '';
    if (baseId && !idSet.has(baseId)) baseId = '';
    if (excludeId && !idSet.has(excludeId)) excludeId = '';
    if (!baseId && !excludeId && limited.length >= 1) {
      baseId = limited[0].id;
      if (limited[1]) excludeId = limited[1].id;
    } else if (baseId && !excludeId && limited.length === 2) {
      excludeId = limited.find((n) => n.id !== baseId)?.id || '';
    } else if (!baseId && excludeId && limited.length === 2) {
      baseId = limited.find((n) => n.id !== excludeId)?.id || '';
    }
    const base = limited.find((n) => n.id === baseId);
    const ex = limited.find((n) => n.id === excludeId);
    const meta = {
      ...node.meta,
      setOpBaseId: base?.id || '',
      setOpBaseLabel: base ? audienceShortLabel(base) : '',
      setOpExcludeIds: ex?.id || '',
      setOpExcludeLabels: ex ? audienceShortLabel(ex) : '',
    };
    const next = { ...node, meta };
    return { ...next, config: formatSetOpConfig(next) };
  }
  const meta = {
    ...node.meta,
    setOpSourceIds: inbound.map((n) => n.id).join(','),
    setOpSourceLabels: inbound.map(audienceShortLabel).join('、'),
  };
  const next = { ...node, meta };
  return { ...next, config: formatSetOpConfig(next) };
}

function formatNodeCardDesc(node: CanvasNode): string {
  const raw = String(node.config || '').trim();
  if (isBranchStubNode(node)) return '';
  if (node.name === '选人' || node.type === '人群') {
    const custom = String(node.meta?.audienceNodeName || '').trim();
    if (custom) return custom;
    const source = node.meta?.audienceSource || 'tag';
    if (source === 'rule') {
      return hasAnyDimCondition(parseAudienceRuleConditions(node.meta))
        ? '按维度筛选人'
        : '请配置维度筛选';
    }
    return raw || '请填写节点名称';
  }
  if (isSetOpNodeName(node.name)) {
    return formatSetOpConfig(node);
  }
  if (node.name === '拆分') {
    return formatSplitConfig(node.meta);
  }
  if (node.name === '去重' || node.name === '排重') {
    return formatPriorityDedupeConfig(node.meta);
  }
  if (node.name === '发短信') {
    return formatSmsConfig(node.meta);
  }
  if (node.name === '是否访问') {
    return formatVisitConfig(node.meta);
  }
  return raw;
}

function formatCouponConfig(meta?: Record<string, string>) {
  const names = String(meta?.couponNames || meta?.couponName || '')
    .split(/[,，]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const n = meta?.couponCount || '1';
  if (!names.length) return '请选择优惠券';
  if (names.length === 1) return `发券·${names[0]} ×${n}`;
  return `发券·${names[0]}等${names.length}种 ×${n}`;
}

function selectedCouponIds(meta?: Record<string, string>): string[] {
  const raw = String(meta?.couponIds || meta?.couponId || '')
    .split(/[,，]/)
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set(raw)];
}

type ToolboxItem = {
  key: string;
  name: string;
  /** 工具栏展示名（可与节点 name 不同） */
  displayName?: string;
  type: string;
  icon: React.ReactNode;
  color: string;
  defaultConfig?: string;
};

const TOOLBOX: { key: string; label: string; items: ToolboxItem[] }[] = [
  {
    key: 'audience',
    label: '目标人群',
    items: [
      {
        key: 'pick',
        name: '选人',
        type: '人群',
        icon: <ApartmentOutlined />,
        color: '#52c41a',
        defaultConfig: '请填写节点名称',
      },
    ],
  },
  {
    key: 'comm',
    label: '触达方式',
    items: [
      {
        key: 'sms',
        name: '发短信',
        type: '触达',
        icon: <MessageOutlined />,
        color: '#f5222d',
        defaultConfig: '促销推广·普通营销',
      },
      {
        key: 'wecom',
        name: WECOM_NODE_NAME,
        type: '触达',
        icon: <MessageOutlined />,
        color: '#f5222d',
        defaultConfig: '企微·客户·文本',
      },
      {
        key: 'mp_coupon',
        name: '小程序发券',
        type: '触达',
        icon: <GiftOutlined />,
        color: '#f5222d',
        defaultConfig: '请选择优惠券',
      },
      {
        key: 'points',
        name: '加积分',
        type: '触达',
        icon: <StarOutlined />,
        color: '#f5222d',
        defaultConfig: '赠送积分',
      },
    ],
  },
  {
    key: 'flow',
    label: '流程操作',
    items: [
      {
        key: 'wait',
        name: '等待',
        type: '等待',
        icon: <HistoryOutlined />,
        color: '#faad14',
        defaultConfig: '等待 3 天',
      },
      {
        key: 'judge',
        name: '是否购买',
        type: '判断',
        icon: <PartitionOutlined />,
        color: '#722ed1',
        defaultConfig: '是否购买（到达时判定·任意订单）',
      },
      {
        key: 'random',
        name: '随机抽取',
        type: '处理',
        icon: <ThunderboltOutlined />,
        color: '#13c2c2',
        defaultConfig: '随机抽取 10000 人',
      },
      {
        key: 'dedupe',
        name: '去重',
        type: '处理',
        icon: <FilterOutlined />,
        color: '#fa8c16',
        defaultConfig: '请连接上游并设置排重优先级',
      },
      {
        key: 'split',
        name: '拆分',
        type: '处理',
        icon: <SplitCellsOutlined />,
        color: '#13c2c2',
        defaultConfig: '拆分组1 50% / 拆分组2 50%',
      },
      {
        key: 'set_exclude',
        name: '排除',
        type: '处理',
        icon: <DiffOutlined />,
        color: '#fa8c16',
        defaultConfig: '请配置：从谁排除谁（最多 2 个选人）',
      },
      {
        key: 'set_union',
        name: '合并',
        type: '处理',
        icon: <MergeCellsOutlined />,
        color: '#13c2c2',
        defaultConfig: '选人并集（连线）',
      },
      {
        key: 'set_intersect',
        name: '交集',
        type: '处理',
        icon: <ClusterOutlined />,
        color: '#13c2c2',
        defaultConfig: '选人交集（连线）',
      },
      { key: 'end', name: '结束', type: '结束', icon: <AimOutlined />, color: '#8c8c8c' },
    ],
  },
];

/** 一期：选人 + 触达 + 等待/判断 + 去重/集合运算/随机抽取/结束（链路已下线，改由触达名称分桶） */
const TOOLBOX_PHASE1 = TOOLBOX;

function formatRandomSampleConfig(meta?: Record<string, string>) {
  const mode = meta?.sampleMode || 'count';
  if (mode === 'ratio') {
    const r = meta?.sampleRatio || '20';
    return `随机抽取 ${r}%`;
  }
  const n = meta?.sampleSize || '10000';
  return `随机抽取 ${n} 人`;
}

/** 问号备注：只写用户必须知道的短说明；规则细节进逻辑说明 */
const DEDUPE_SCOPE_TIP = '至少连入 2 个上游后，拖动整行调整优先级（1 最高）。确定后右侧生成分支出口。';

const SPLIT_TIP = '各组占比合计须为 100%。确定后右侧生成分支出口。';

const EXCLUDE_TIP = '最多连入 2 个选人；在下方选择从谁排除谁。结果 = 左侧去掉右侧中的人。';

const JUDGE_TIP = '到达本节点时立即判定。上游「等待」期间产生的购买，算「已购买」。';

const VISIT_TIP = '选择行为动作后会出现对应条件。本节点不分支，判定后直连下游。';

const WAIT_TIP = '填 0 表示立即继续。等待期内的订单，下游「是否购买」仍算已购买。';

const RANDOM_TIP = '抽取人数不超过上游剩余可触达人数。画布有多个触达时须填写触达名称。';

const REACH_NAME_TIP = '用来区分不同触达批次；画布有多个触达时必填。同名也可以。';

const SMS_MAX_SEND_TIP = '发送失败会再发、成功则停，最多按此次数。';

const SMS_CONTENT_TIP =
  '内容来自已通过审核的短信模板，此处只读；要改文案请到「系统管理 · 短信模板」重新审批。';

const POINTS_TIP = '只有文旅惠平台有积分能力，其他平台无积分。';

const WECOM_TIP = '经企微通道单独下发。可填触达名称，便于执行结果按名称分桶。';

function LabelTip(props: { label: string; tip: React.ReactNode }) {
  return (
    <Space size={4}>
      <span>{props.label}</span>
      <Tooltip title={props.tip} placement="topLeft">
        <QuestionCircleOutlined style={{ color: 'rgba(0, 0, 0, 0.45)', cursor: 'help' }} />
      </Tooltip>
    </Space>
  );
}

function formatWecomConfig(meta?: Record<string, string>) {
  const target = meta?.wecomTarget === 'group' ? '客户群' : '客户';
  const msgType =
    meta?.wecomMsgType === 'link'
      ? '图文链接'
      : meta?.wecomMsgType === 'miniprogram'
        ? '小程序卡片'
        : '文本';
  const content = (meta?.wecomContent || meta?.wecomMpTitle || '').trim();
  if (!content) return `企微·${target}·${msgType}`;
  return `企微·${target}·${content.slice(0, 12)}${content.length > 12 ? '…' : ''}`;
}

const WEEKDAY_OPTIONS = [
  { value: '周一', label: '周一' },
  { value: '周二', label: '周二' },
  { value: '周三', label: '周三' },
  { value: '周四', label: '周四' },
  { value: '周五', label: '周五' },
  { value: '周六', label: '周六' },
  { value: '周日', label: '周日' },
];

const DAY_OF_MONTH_OPTIONS = Array.from({ length: 31 }, (_, i) => ({
  value: String(i + 1),
  label: String(i + 1),
}));

const NTH_OPTIONS = [
  { value: '1', label: '1' },
  { value: '2', label: '2' },
  { value: '3', label: '3' },
  { value: '4', label: '4' },
];

function startNodeCode(id: string) {
  let n = 0;
  for (let i = 0; i < id.length; i += 1) n = (n * 31 + id.charCodeAt(i)) >>> 0;
  return String(200000000 + (n % 90000000));
}

/** 周期性执行：每日固定时刻（避开睡眠/扰民时段） */
const PERIOD_EXEC_EARLIEST = '09:00';
const PERIOD_EXEC_LATEST = '21:00';
const PERIOD_EXEC_DEFAULT = '10:00';

function parseHmToMinutes(hm?: string): number {
  const m = String(hm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return -1;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** 兼容旧画布 periodExecStart/End：优先 periodExecAt */
function resolvePeriodExecAt(meta?: Record<string, string>) {
  return (
    String(meta?.periodExecAt || '').trim() ||
    String(meta?.periodExecStart || '').trim() ||
    PERIOD_EXEC_DEFAULT
  );
}

function clampPeriodExecAt(at?: string) {
  let t = at || PERIOD_EXEC_DEFAULT;
  const earliest = parseHmToMinutes(PERIOD_EXEC_EARLIEST);
  const latest = parseHmToMinutes(PERIOD_EXEC_LATEST);
  const m = parseHmToMinutes(t);
  if (m < 0 || m < earliest || m > latest) t = PERIOD_EXEC_DEFAULT;
  return { periodExecAt: t };
}

/** TimePicker：禁用 09:00 前、21:00 后的小时 */
function periodExecDisabledTime() {
  return {
    disabledHours: () => [
      ...Array.from({ length: 9 }, (_, i) => i),
      ...Array.from({ length: 3 }, (_, i) => 22 + i),
    ],
  };
}

function selectedAudienceCenters(meta?: Record<string, string>): string[] {
  return String(meta?.audienceCenters || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Demo：按标签适用平台拆分人数；各平台人数之和可大于去重后总数（跨平台同一人只计一次） */
function buildTagCountByCenter(total: number, centers: string[]): Record<string, number> {
  if (!centers.length) return {};
  if (centers.length === 1) return { [centers[0]]: total };
  const weights = centers.map((_, i) => 10 + ((i * 7 + total) % 9));
  const wSum = weights.reduce((a, b) => a + b, 0) || 1;
  // 略放大后再按权重分配，模拟跨平台重叠（如 50+70+23 > 123）
  const inflated = Math.max(total + centers.length, Math.round(total * (1 + 0.15 * (centers.length - 1))));
  const result: Record<string, number> = {};
  let left = inflated;
  centers.forEach((c, i) => {
    if (i === centers.length - 1) {
      result[c] = Math.max(1, left);
      return;
    }
    const n = Math.max(1, Math.round((inflated * weights[i]) / wSum));
    result[c] = n;
    left -= n;
  });
  return result;
}

function displayTagCount(
  t: { count: number; centers: string[]; countByCenter: Record<string, number> },
  platformFilter: string,
): number {
  if (!platformFilter || platformFilter === '全部') return t.count;
  if (!t.centers.includes(platformFilter)) return 0;
  return t.countByCenter[platformFilter] ?? 0;
}

const PICK_AUDIENCE_TIP =
  '多选人群标签时，右侧「且 / 或」表示取交集还是并集。平台选「全部」看标签总人数；选某一平台后，列表人数变为该平台人数。';

function formatStartConfig(meta?: Record<string, string>) {
  const mode = meta?.execMode || 'immediate';
  if (mode === 'immediate') return '即时执行';
  if (mode === 'schedule') {
    return meta?.scheduleAt ? `定时执行 · ${meta.scheduleAt}` : '定时执行';
  }
  const at = clampPeriodExecAt(resolvePeriodExecAt(meta)).periodExecAt;
  const period = meta?.periodType || 'day';
  if (period === 'day') {
    return `周期性 · 每${meta?.dayEvery || '1'}天 · ${at}`;
  }
  if (period === 'week') {
    return `周期性 · 每${meta?.weekEvery || '1'}周的${meta?.weekDay || '周一'} · ${at}`;
  }
  const monthMode = meta?.monthMode || 'day';
  if (monthMode === 'day') {
    return `周期性 · 每月第${meta?.monthDay || '1'}天 · ${at}`;
  }
  if (monthMode === 'lastDay') {
    return `周期性 · 每月倒数第${meta?.monthLastDay || '1'}天 · ${at}`;
  }
  if (monthMode === 'nthWeekday') {
    return `周期性 · 每月第${meta?.monthNth || '1'}个${meta?.monthWeekday || '周一'} · ${at}`;
  }
  return `周期性 · 每月倒数第${meta?.monthLastNth || '1'}个${meta?.monthLastWeekday || '周一'} · ${at}`;
}

const iconByType: Record<string, React.ReactNode> = {
  开始: <CaretRightOutlined />,
  人群: <ApartmentOutlined />,
  查询: <SearchOutlined />,
  触达: <MessageOutlined />,
  等待: <HistoryOutlined />,
  处理: <ApartmentOutlined />,
  判断: <PartitionOutlined />,
  结束: <AimOutlined />,
  优惠: <GiftOutlined />,
  数据: <TagsOutlined />,
  响应: <PartitionOutlined />,
  行为: <ThunderboltOutlined />,
};

const colorByType: Record<string, string> = {
  开始: '#faad14',
  人群: '#52c41a',
  查询: '#52c41a',
  触达: '#f5222d',
  等待: '#faad14',
  处理: '#fa8c16',
  判断: '#722ed1',
  结束: '#8c8c8c',
  优惠: '#f5222d',
  数据: '#13c2c2',
  响应: '#722ed1',
  行为: '#fa8c16',
};

function resolvedSourceSide(edge: CanvasEdge): PortSide {
  return edge.sourceSide || 'right';
}

function resolvedTargetSide(edge: CanvasEdge): PortSide {
  return edge.targetSide || 'left';
}

/** 挑选连线锚点：同一锚点可连多条，优先用偏好面 */
function pickPortSides(
  from: CanvasNode,
  to: CanvasNode,
  preferred?: { sourceSide?: PortSide; targetSide?: PortSide },
): { sourceSide: PortSide; targetSide: PortSide } {
  const auto = autoPortSides(from, to);
  return {
    sourceSide: preferred?.sourceSide || auto.sourceSide,
    targetSide: preferred?.targetSide || auto.targetSide,
  };
}

const ActivityDesign: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { pathname } = useLocation();
  const { initialState } = useModel('@@initialState');
  const access = useAccess();
  const { options: centerOptions } = useAllowedCenters();
  const CURRENT_USER = String(initialState?.currentUser?.username || 'demo');
  const canExecute = !!access.canActivityExecute;
  const isTemplate = pathname.includes('/crowd-marketing/template/');
  const [data, setData] = useState<any>();
  const dataRef = useRef(data);
  dataRef.current = data;
  const flowChangeRef = useRef<() => Promise<void>>(async () => {});
  const designHydratedRef = useRef(false);
  const persistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [loading, setLoading] = useState(false);
  const [toolboxKeyword, setToolboxKeyword] = useState('');
  const [nodeKeyword, setNodeKeyword] = useState('');
  const [zoom, setZoom] = useState(100);
  const [pan, setPan] = useState({ x: 48, y: 48 });
  const [panning, setPanning] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [marquee, setMarquee] = useState<{
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  } | null>(null);
  const [nodes, setNodes] = useState<CanvasNode[]>([]);
  const [edges, setEdges] = useState<CanvasEdge[]>([]);
  /** 多选；末项为「主选中」（新增节点默认连到它） */
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectedId = selectedIds[selectedIds.length - 1] || '';
  const [selectedEdgeId, setSelectedEdgeId] = useState<string>('');
  const [configNode, setConfigNode] = useState<CanvasNode | null>(null);
  const [saveTplOpen, setSaveTplOpen] = useState(false);
  const [saveTplName, setSaveTplName] = useState('');
  const [infoOpen, setInfoOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [crowdOptions, setCrowdOptions] = useState<
    { id: string; name: string; count: number; catalog: string }[]
  >([]);
  const [tagOptions, setTagOptions] = useState<
    {
      group: string;
      tag: string;
      count: number;
      key: string;
      centers: string[];
      countByCenter: Record<string, number>;
    }[]
  >([]);
  const [tagFilter, setTagFilter] = useState<'all' | 'recent' | 'fav'>('all');
  /** 选人·人群标签：平台筛选（全部 | 单平台），影响列表展示人数 */
  const [tagPlatformFilter, setTagPlatformFilter] = useState<string>('全部');
  const [audienceKeyword, setAudienceKeyword] = useState('');
  const [couponOptions, setCouponOptions] = useState<
    {
      id: string;
      name: string;
      type: string;
      validFrom: string;
      validTo: string;
      stock: number;
      tip?: string;
      center?: string;
    }[]
  >([]);
  const [couponKeyword, setCouponKeyword] = useState('');
  const [couponTypeFilter, setCouponTypeFilter] = useState<string>('全部');
  const [smsTemplateOptions, setSmsTemplateOptions] = useState<
    { label: string; value: string; content: string }[]
  >([]);
  const [linkPreview, setLinkPreview] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [testResult, setTestResult] = useState<TestRunResult | null>(null);
  const [testResultMode, setTestResultMode] = useState<'modal' | 'drawer'>('modal');
  const nodeDrag = useRef<{
    startX: number;
    startY: number;
    origins: { id: string; x: number; y: number }[];
  } | null>(null);
  const panDrag = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const marqueeDrag = useRef<{ x0: number; y0: number } | null>(null);
  const spaceHeldRef = useRef(false);
  const linkDrag = useRef<{ sourceId: string; sourceSide: PortSide } | null>(null);
  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const canvasReadOnlyRef = useRef(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  zoomRef.current = zoom;
  panRef.current = pan;
  nodesRef.current = nodes;
  edgesRef.current = edges;

  useEffect(() => {
    designHydratedRef.current = false;
    setLoading(true);
    const url = isTemplate
      ? `/api/crowd-marketing/templates/local/${id}`
      : `/api/crowd-marketing/activities/${id}`;
    request(url)
      .then((res: any) => {
        // 兼容 { data: detail } / 已解包 detail
        const detail = res?.data?.nodes || res?.data?.name ? res.data : res?.nodes ? res : res?.data;
        setData(detail);
        const apiNodes: any[] = detail?.nodes || [];
        if (apiNodes.length) {
          const hasCoords = apiNodes.some((n) => typeof n.x === 'number' && typeof n.y === 'number');
          const mapped = hasCoords
            ? apiNodes.map((n, i) => ({
                id: n.id || `n${i}`,
                name: normalizeCanvasNodeName(n.name),
                type: n.type || '触达',
                config: n.config,
                meta: n.meta,
                x: Number(n.x),
                y: Number(n.y),
              }))
            : applyJudgeBranchLayout(layoutFlowNodes(apiNodes));
          setNodes(mapped);
          // 已保存过的画布（含 edges: []）原样还原，绝不因空连线再自动串线
          if (Array.isArray(detail?.edges)) {
            setEdges(detail.edges as CanvasEdge[]);
          } else {
            setEdges(buildDefaultEdges(mapped));
          }
          setSelectedIds(mapped[0]?.id ? [mapped[0].id] : []);
        } else {
          // 空白兜底：仅「开始」，其余由用户配置
          const start = { id: 'n1', name: '开始', type: '开始', x: 120, y: 160 };
          setNodes([start]);
          setEdges([]);
          setSelectedIds([start.id]);
        }
        setSelectedEdgeId('');
      })
      .finally(() => {
        setLoading(false);
        // 下一帧再允许自动保存，避免把初始加载当成编辑
        window.setTimeout(() => {
          designHydratedRef.current = true;
        }, 0);
      });
  }, [id, isTemplate]);

  useEffect(() => {
    request('/api/customer-asset/crowds', { params: { current: 1, pageSize: 200 } }).then(
      (res) => {
        setCrowdOptions(
          (res?.data || []).map(
            (c: { id: string; name: string; count: number; catalog?: string }) => ({
              id: c.id,
              name: c.name,
              count: c.count,
              catalog: c.catalog || '未分类',
            }),
          ),
        );
      },
    );
    request('/api/tag-center/person-tags').then((res) => {
      setTagOptions(
        (res?.data || []).map(
          (
            t: { group: string; tag: string; count: number; centers?: string[] },
            idx: number,
          ) => {
            const centers =
              t.centers?.length
                ? t.centers
                : [MARKETING_CENTERS[idx % MARKETING_CENTERS.length]];
            const count = t.count || 0;
            return {
              group: t.group,
              tag: t.tag,
              count,
              key: tagIdentity(t.group, t.tag),
              centers,
              countByCenter: buildTagCountByCenter(count, centers),
            };
          },
        ),
      );
    });
    request('/api/system/sms-templates/approved')
      .then((res) => {
        const rows = Array.isArray(res?.data) ? res.data : [];
        setSmsTemplateOptions(
          rows.map((t: { id: string; name: string; preview?: string; content?: string }) => ({
            value: t.id,
            label: t.name,
            content: t.preview || t.content || '',
          })),
        );
      })
      .catch(() => setSmsTemplateOptions([]));
  }, []);

  useEffect(() => {
    if (configNode?.type === '人群') {
      setAudienceKeyword('');
      setTagFilter('all');
      const pf = configNode.meta?.tagPlatformFilter || '全部';
      setTagPlatformFilter(pf);
      if (
        (configNode.meta?.audienceSource || 'tag') === 'tag' &&
        !selectedAudienceCenters(configNode.meta).length &&
        centerOptions.length
      ) {
        const centers =
          pf !== '全部' ? pf : centerOptions.map((o) => o.value).join(',');
        setConfigNode({
          ...configNode,
          meta: { ...configNode.meta, audienceCenters: centers, tagPlatformFilter: pf },
        });
      }
    }
    if (configNode?.name === '发短信') {
      request('/api/system/sms-templates/approved')
        .then((res) => {
          const rows = Array.isArray(res?.data) ? res.data : [];
          setSmsTemplateOptions(
            rows.map((t: { id: string; name: string; preview?: string; content?: string }) => ({
              value: t.id,
              label: t.name,
              content: t.preview || t.content || '',
            })),
          );
        })
        .catch(() => setSmsTemplateOptions([]));
    }
    if (configNode?.name === '小程序发券' || configNode?.name === '发优惠券') {
      setCouponKeyword('');
      setCouponTypeFilter('全部');
      request('/api/crowd-marketing/coupons').then((res) => {
        setCouponOptions(res?.data || []);
      });
    }
  }, [configNode?.id, configNode?.type, configNode?.name, id]);

  /** 集合节点：连线变化时自动推导选人1/选人2，无需下拉配置 */
  useEffect(() => {
    setNodes((prev) => {
      let changed = false;
      const next = prev.map((node) => {
        if (!isSetOpNodeName(node.name)) return node;
        const patched = applySetOpFromEdges(node, prev, edges);
        if (
          patched.config !== node.config ||
          patched.meta?.setOpBaseId !== node.meta?.setOpBaseId ||
          patched.meta?.setOpExcludeIds !== node.meta?.setOpExcludeIds ||
          patched.meta?.setOpSourceIds !== node.meta?.setOpSourceIds ||
          patched.meta?.setOpBaseLabel !== node.meta?.setOpBaseLabel ||
          patched.meta?.setOpExcludeLabels !== node.meta?.setOpExcludeLabels ||
          patched.meta?.setOpSourceLabels !== node.meta?.setOpSourceLabels
        ) {
          changed = true;
          return patched;
        }
        return node;
      });
      return changed ? next : prev;
    });
  }, [edges]);

  const filteredCouponOptions = useMemo(() => {
    const k = couponKeyword.trim();
    let list = couponOptions;
    if (couponTypeFilter && couponTypeFilter !== '全部') {
      list = list.filter((c) => c.type === couponTypeFilter);
    }
    if (k) {
      list = list.filter((c) => c.id.includes(k) || c.name.includes(k));
    }
    return list;
  }, [couponOptions, couponKeyword, couponTypeFilter]);

  const filteredTagOptions = useMemo(() => {
    const k = audienceKeyword.trim();
    let list = tagOptions;
    if (tagFilter !== 'all') {
      const keys =
        tagFilter === 'fav'
          ? new Set(getFavoriteTagKeys(CURRENT_USER))
          : new Set(getRecentTagKeys(CURRENT_USER));
      list = list.filter((t) => keys.has(t.key));
    }
    if (tagPlatformFilter && tagPlatformFilter !== '全部') {
      list = list.filter((t) => t.centers.includes(tagPlatformFilter));
    }
    if (k) {
      list = list.filter((t) => t.group.includes(k) || t.tag.includes(k));
    }
    return list;
  }, [tagOptions, tagFilter, CURRENT_USER, audienceKeyword, tagPlatformFilter]);

  const tagGroupsForPick = useMemo(() => {
    const map = new Map<string, typeof filteredTagOptions>();
    filteredTagOptions.forEach((t) => {
      const arr = map.get(t.group) || [];
      arr.push(t);
      map.set(t.group, arr);
    });
    return Array.from(map.entries()).map(([group, tags]) => ({ group, tags }));
  }, [filteredTagOptions]);

  const filteredCrowdOptions = useMemo(() => {
    const k = audienceKeyword.trim();
    if (!k) return crowdOptions;
    return crowdOptions.filter(
      (c) => c.name.includes(k) || c.catalog.includes(k) || c.id.includes(k),
    );
  }, [crowdOptions, audienceKeyword]);

  const crowdGroupsForPick = useMemo(() => {
    const map = new Map<string, typeof filteredCrowdOptions>();
    filteredCrowdOptions.forEach((c) => {
      const cat = c.catalog || '未分类';
      const arr = map.get(cat) || [];
      arr.push(c);
      map.set(cat, arr);
    });
    return Array.from(map.entries()).map(([catalog, items]) => ({ catalog, items }));
  }, [filteredCrowdOptions]);

  const filteredToolbox = useMemo(() => {
    const k = toolboxKeyword.trim();
    return TOOLBOX_PHASE1.map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          !k ||
          item.name.includes(k) ||
          (item.displayName || '').includes(k) ||
          item.type.includes(k),
      ),
    })).filter((g) => g.items.length);
  }, [toolboxKeyword]);

  const visibleNodes = useMemo(() => {
    const k = nodeKeyword.trim();
    if (!k) return nodes;
    return nodes.filter((n) => n.name.includes(k) || n.type.includes(k));
  }, [nodes, nodeKeyword]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, CanvasNode>();
    nodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [nodes]);

  const addEdge = (
    source: string,
    target: string,
    sides?: { sourceSide?: PortSide; targetSide?: PortSide },
  ) => {
    if (canvasReadOnlyRef.current) {
      message.warning(`当前状态「${dataRef.current?.status}」画布只读，不可连线`);
      return false;
    }
    if (!source || !target || source === target) return false;
    if (edgesRef.current.some((e) => e.source === source && e.target === target)) {
      message.warning('连线已存在');
      return false;
    }
    const sourceNode = nodesRef.current.find((n) => n.id === source);
    const targetNode = nodesRef.current.find((n) => n.id === target);
    if (!sourceNode || !targetNode) return false;

    let label: string | undefined;
    if (isJudgeNode(sourceNode)) {
      const outs = edgesRef.current.filter((e) => e.source === source);
      if (outs.length >= 2) {
        message.warning('「是否购买」最多两条出边：已购买 / 未购买');
        return false;
      }
      const used = new Set(outs.map((e) => e.label).filter(Boolean));
      label = JUDGE_BRANCH_LABELS.find((l) => !used.has(l)) || JUDGE_BRANCH_LABELS[outs.length];
    }
    if (isSplitNode(sourceNode)) {
      const groups = parseSplitGroups(sourceNode.meta);
      const outs = edgesRef.current.filter((e) => e.source === source);
      if (!groups.length) {
        message.warning('请先配置拆分组');
        return false;
      }
      if (outs.length >= groups.length) {
        message.warning(`「拆分」最多 ${groups.length} 条出边（与拆分组数一致）`);
        return false;
      }
      // 拆分/去重出边不在连线上挂名称
    }
    if (isPriorityDedupeNode(sourceNode)) {
      const rows = parseDedupePriority(sourceNode.meta);
      const outs = edgesRef.current.filter((e) => e.source === source);
      if (rows.length < 2) {
        message.warning('请先设置排重优先级');
        return false;
      }
      if (outs.length >= rows.length) {
        message.warning(`「去重」最多 ${rows.length} 条出边`);
        return false;
      }
    }
    if (targetNode.name === '排除' && isAudienceNode(sourceNode)) {
      const inbound = inboundAudienceNodes(target, nodesRef.current, edgesRef.current);
      if (inbound.length >= 2) {
        message.warning('「排除」最多连接 2 个选人节点');
        return false;
      }
    }

    // 同一锚点可连多条；未指定面时按相对位置自动选
    const picked = pickPortSides(sourceNode, targetNode, {
      sourceSide: sides?.sourceSide,
      targetSide: sides?.targetSide,
    });
    const sourceSide = picked.sourceSide;
    const targetSide = picked.targetSide;
    const dup = edgesRef.current.some(
      (e) =>
        e.source === source &&
        e.target === target &&
        resolvedSourceSide(e) === sourceSide &&
        resolvedTargetSide(e) === targetSide &&
        (e.label || '') === (label || ''),
    );
    if (dup) {
      message.warning('相同连线已存在');
      return false;
    }

    const edge: CanvasEdge = {
      id: `e_${source}_${target}_${Date.now()}`,
      source,
      target,
      sourceSide,
      targetSide,
      ...(label ? { label } : {}),
    };
    edgesRef.current = [...edgesRef.current, edge];
    setEdges(edgesRef.current);
    return true;
  };

  const addNode = (item: ToolboxItem, at?: { x: number; y: number }) => {
    if (!guardEditable('添加节点')) return;
    const nid = `n_${Date.now()}`;
    const scale = zoom / 100;
    const rect = canvasRef.current?.getBoundingClientRect();
    const viewW = rect?.width || 800;
    const viewH = rect?.height || 500;
    const next: CanvasNode = {
      id: nid,
      name: item.name,
      type: item.type,
      x:
        at?.x ??
        (viewW / 2 - pan.x) / scale - 64 + (Math.random() - 0.5) * 80,
      y:
        at?.y ??
        (viewH / 2 - pan.y) / scale - 46 + (Math.random() - 0.5) * 60,
      config: item.defaultConfig || '待配置',
      ...(item.key === 'sms'
        ? (() => {
            const seed =
              smsTemplateOptions[0] ||
              (() => {
                const e = resolveSmsLibraryEntry('A');
                return e
                  ? { value: e.id, label: e.name, content: e.content }
                  : { value: '', label: '', content: '' };
              })();
            return {
              meta: {
                smsChannel: 'normal',
                smsTemplateKey: seed.value || 'A',
                smsContent: seed.content,
                smsMaxSend: '2',
              },
              config: formatSmsConfig({
                smsTemplateKey: seed.value || 'A',
                smsContent: seed.content,
              }),
            };
          })()
        : item.key === 'wecom'
          ? {
              meta: {
                wecomTarget: 'customer',
                wecomMsgType: 'text',
                wecomContent: '您好，为您送上专属活动提醒，详情见小程序。',
              },
              config: '企微·客户·文本',
            }
          : item.key === 'mp_coupon'
            ? {
                meta: {
                  couponId: '',
                  couponIds: '',
                  couponName: '',
                  couponNames: '',
                  couponCount: '1',
                },
                config: '请选择优惠券',
              }
        : item.key === 'points'
          ? {
              meta: {
                points: String(Math.min(100, getPointsMax())),
              },
              config: `赠送 ${Math.min(100, getPointsMax())} 积分`,
            }
          : item.key === 'wait'
            ? {
                meta: { waitAmount: '3', waitUnit: 'day', waitDays: '3' },
                config: '等待 3 天',
              }
            : item.key === 'judge'
              ? {
                  meta: {
                    purchaseScope: 'any',
                  },
                  config: '是否购买（到达时判定·任意订单）',
                }
            : item.key === 'random'
            ? {
                meta: { sampleMode: 'count', sampleSize: '10000' },
                config: '随机抽取 10000 人',
              }
              : item.key === 'dedupe'
              ? {
                  meta: { dedupePriorityJson: '[]' },
                  config: '请连接上游并设置排重优先级',
                }
              : item.key === 'split'
                ? (() => {
                    const groups = defaultSplitGroups();
                    const meta = { splitGroupsJson: JSON.stringify(groups) };
                    return { meta, config: formatSplitConfig(meta) };
                  })()
              : item.key === 'set_exclude'
                ? {
                    meta: {
                      setOpBaseId: '',
                      setOpBaseLabel: '',
                      setOpExcludeIds: '',
                      setOpExcludeLabels: '',
                    },
                    config: '请配置：从谁排除谁（最多 2 个选人）',
                  }
                : item.key === 'set_union'
                  ? {
                      meta: { setOpSourceIds: '', setOpSourceLabels: '' },
                      config: '请将至少 2 个选人连入本节点',
                    }
                  : item.key === 'set_intersect'
                    ? {
                        meta: { setOpSourceIds: '', setOpSourceLabels: '' },
                        config: '请将至少 2 个选人连入本节点',
                      }
                    : item.key === 'end'
                      ? { config: '旅程结束' }
                      : {}),
    };
    setNodes((prev) => [...prev, next]);
    if (selectedId && selectedId !== nid) {
      addEdge(selectedId, nid);
    }
    setSelectedIds([nid]);
    setSelectedEdgeId('');
    message.success(`已添加节点「${item.name}」${selectedId ? '并连到当前选中节点' : ''}（演示）`);
    void flowChangeRef.current();
  };

  const deleteNode = (nodeId?: string) => {
    if (!guardEditable('删除节点')) return;
    const ids = nodeId ? [nodeId] : selectedIdsRef.current;
    if (!ids.length) {
      message.warning('请先选中要删除的节点');
      return;
    }
    const removeIds = new Set<string>();
    let skippedStart = false;
    ids.forEach((tid) => {
      const target = nodesRef.current.find((n) => n.id === tid);
      if (!target) return;
      if (target.type === '开始') {
        skippedStart = true;
        return;
      }
      cascadeBranchStubIds(tid, nodesRef.current).forEach((id) => removeIds.add(id));
    });
    if (!removeIds.size) {
      if (skippedStart) message.warning('开始节点不可删除');
      return;
    }
    setNodes((prev) => prev.filter((n) => !removeIds.has(n.id)));
    setEdges((prev) =>
      prev.filter((e) => !removeIds.has(e.source) && !removeIds.has(e.target)),
    );
    setSelectedIds((prev) => prev.filter((id) => !removeIds.has(id)));
    const n = removeIds.size;
    message.success(n > 1 ? `已删除 ${n} 个节点` : '已删除节点');
    void flowChangeRef.current();
  };

  const deleteEdge = (edgeId?: string) => {
    if (!guardEditable('删除连线')) return;
    const targetId = edgeId || selectedEdgeId;
    if (!targetId) return;
    setEdges((prev) => prev.filter((e) => e.id !== targetId));
    if (selectedEdgeId === targetId) setSelectedEdgeId('');
    message.success('已删除连线');
    void flowChangeRef.current();
  };

  const clientToWorld = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    const scale = zoomRef.current / 100;
    const p = panRef.current;
    return {
      x: (clientX - (rect?.left || 0) - p.x) / scale,
      y: (clientY - (rect?.top || 0) - p.y) / scale,
    };
  };

  const findNodeAt = (worldX: number, worldY: number, excludeId?: string) => {
    const pad = 10; // 含四边锚点外沿，松手更易命中
    for (let i = nodesRef.current.length - 1; i >= 0; i -= 1) {
      const n = nodesRef.current[i];
      if (excludeId && n.id === excludeId) continue;
      const { w, h } = nodeSize(n);
      if (
        worldX >= n.x - pad &&
        worldX <= n.x + w + pad &&
        worldY >= n.y - pad &&
        worldY <= n.y + h + pad
      ) {
        return n;
      }
    }
    return null;
  };

  const onNodeMouseDown = (e: React.MouseEvent, node: CanvasNode) => {
    if ((e.target as HTMLElement).closest('.canvas-port')) return;
    e.stopPropagation();
    e.preventDefault();
    // 按住空格时优先拖动画布，不拖节点
    if (spaceHeldRef.current) {
      setPanning(true);
      panDrag.current = {
        startX: e.clientX,
        startY: e.clientY,
        origX: panRef.current.x,
        origY: panRef.current.y,
      };
      return;
    }
    setSelectedEdgeId('');
    const already = selectedIdsRef.current.includes(node.id);
    const nextIds = already ? selectedIdsRef.current : [node.id];
    if (!already) setSelectedIds([node.id]);
    const origins = nextIds
      .map((id) => {
        const n = nodesRef.current.find((x) => x.id === id);
        return n ? { id: n.id, x: n.x, y: n.y } : null;
      })
      .filter(Boolean) as { id: string; x: number; y: number }[];
    nodeDrag.current = {
      startX: e.clientX,
      startY: e.clientY,
      origins: origins.length ? origins : [{ id: node.id, x: node.x, y: node.y }],
    };
  };

  const onPortMouseDown = (e: React.MouseEvent, node: CanvasNode, side: PortSide) => {
    e.stopPropagation();
    e.preventDefault();
    if (canvasReadOnly) {
      message.warning(`当前状态「${data?.status}」画布只读，不可连线`);
      return;
    }
    setSelectedIds([node.id]);
    setSelectedEdgeId('');
    const from = portPoint(node, side);
    linkDrag.current = { sourceId: node.id, sourceSide: side };
    setLinkPreview({ x1: from.x, y1: from.y, x2: from.x, y2: from.y });
  };

  const onStageMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 && e.button !== 1) return;
    if ((e.target as HTMLElement).closest('.canvas-node, .canvas-edge-hit')) return;
    setSelectedEdgeId('');
    // 按住空格（或中键）拖动画布；否则框选
    if (spaceHeldRef.current || e.button === 1) {
      e.preventDefault();
      setSelectedIds([]);
      setPanning(true);
      panDrag.current = {
        startX: e.clientX,
        startY: e.clientY,
        origX: pan.x,
        origY: pan.y,
      };
      return;
    }
    if (e.button !== 0) return;
    const world = clientToWorld(e.clientX, e.clientY);
    setSelectedIds([]);
    marqueeDrag.current = { x0: world.x, y0: world.y };
    setMarquee({ x0: world.x, y0: world.y, x1: world.x, y1: world.y });
  };

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (linkDrag.current) {
        const world = clientToWorld(e.clientX, e.clientY);
        const source = nodesRef.current.find((n) => n.id === linkDrag.current?.sourceId);
        if (!source) return;
        const from = portPoint(source, linkDrag.current.sourceSide);
        setLinkPreview({ x1: from.x, y1: from.y, x2: world.x, y2: world.y });
        return;
      }
      if (nodeDrag.current) {
        const scale = zoomRef.current / 100;
        const dx = (e.clientX - nodeDrag.current.startX) / scale;
        const dy = (e.clientY - nodeDrag.current.startY) / scale;
        const originMap = new Map(nodeDrag.current.origins.map((o) => [o.id, o]));
        setNodes((prev) =>
          prev.map((n) => {
            const o = originMap.get(n.id);
            return o ? { ...n, x: o.x + dx, y: o.y + dy } : n;
          }),
        );
        return;
      }
      if (panDrag.current) {
        setPan({
          x: panDrag.current.origX + (e.clientX - panDrag.current.startX),
          y: panDrag.current.origY + (e.clientY - panDrag.current.startY),
        });
        return;
      }
      if (marqueeDrag.current) {
        const world = clientToWorld(e.clientX, e.clientY);
        setMarquee({
          x0: marqueeDrag.current.x0,
          y0: marqueeDrag.current.y0,
          x1: world.x,
          y1: world.y,
        });
      }
    };
    const onUp = (e: MouseEvent) => {
      if (linkDrag.current) {
        const world = clientToWorld(e.clientX, e.clientY);
        const drag = linkDrag.current;
        const target = findNodeAt(world.x, world.y, drag.sourceId);
        if (target) {
          const before = edgesRef.current.length;
          const targetSide = nearestPortSide(target, world.x, world.y);
          if (addEdge(drag.sourceId, target.id, { sourceSide: drag.sourceSide, targetSide })) {
            const created = edgesRef.current[edgesRef.current.length - 1];
            const branch = created?.label ? `（${created.label}）` : '';
            if (edgesRef.current.length > before || created) {
              message.success(`已连接 →「${target.name}」${branch}`);
            }
            void flowChangeRef.current();
          }
        }
        linkDrag.current = null;
        setLinkPreview(null);
      }
      if (marqueeDrag.current) {
        const world = clientToWorld(e.clientX, e.clientY);
        const left = Math.min(marqueeDrag.current.x0, world.x);
        const right = Math.max(marqueeDrag.current.x0, world.x);
        const top = Math.min(marqueeDrag.current.y0, world.y);
        const bottom = Math.max(marqueeDrag.current.y0, world.y);
        const hit =
          right - left < 4 && bottom - top < 4
            ? []
            : nodesRef.current
                .filter((n) => {
                  const { w, h } = nodeSize(n);
                  return n.x + w >= left && n.x <= right && n.y + h >= top && n.y <= bottom;
                })
                .map((n) => n.id);
        setSelectedIds(hit);
      }
      nodeDrag.current = null;
      panDrag.current = null;
      marqueeDrag.current = null;
      setMarquee(null);
      setPanning(false);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return undefined;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const next = Math.min(150, Math.max(50, zoomRef.current - Math.sign(e.deltaY) * 10));
        setZoom(next);
        return;
      }
      setPan((p) => ({
        x: p.x - e.deltaX,
        y: p.y - e.deltaY,
      }));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space' || e.key === ' ') {
        if (!e.repeat) {
          e.preventDefault();
          spaceHeldRef.current = true;
          setSpaceHeld(true);
        } else {
          e.preventDefault();
        }
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (selectedEdgeId) {
          deleteEdge(selectedEdgeId);
        } else if (selectedIdsRef.current.length) {
          deleteNode();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') {
        spaceHeldRef.current = false;
        setSpaceHeld(false);
        panDrag.current = null;
        setPanning(false);
      }
    };
    const onBlur = () => {
      spaceHeldRef.current = false;
      setSpaceHeld(false);
      setPanning(false);
      panDrag.current = null;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [selectedEdgeId, nodes]);

  const edgeBounds = useMemo(() => {
    if (!nodes.length) {
      return { left: -2000, top: -2000, width: 4000, height: 4000 };
    }
    const xs = nodes.map((n) => n.x);
    const ys = nodes.map((n) => n.y);
    const pad = 400;
    const left = Math.min(...xs) - pad;
    const top = Math.min(...ys) - pad;
    const right = Math.max(...xs) + pad + 140;
    const bottom = Math.max(...ys) + pad + 100;
    return { left, top, width: right - left, height: bottom - top };
  }, [nodes]);

  const gridSize = 20 * (zoom / 100);
  const tip = (text: string) => () => message.info(`${text}（演示）`);

  const canvasReadOnly =
    !isTemplate && ['待审批', '进行中', '已暂停', '已结束'].includes(String(data?.status || ''));
  canvasReadOnlyRef.current = canvasReadOnly;
  const canRenameName =
    isTemplate || ['草稿', '已驳回'].includes(String(data?.status || ''));

  const guardEditable = (action?: string) => {
    if (!canvasReadOnlyRef.current) return true;
    message.warning(
      action
        ? `当前状态「${dataRef.current?.status}」为只读，无法${action}`
        : `当前状态「${dataRef.current?.status}」画布只读，不可修改流程`,
    );
    return false;
  };

  const openActivityInfo = () => {
    setEditName(data?.name || '');
    setInfoOpen(true);
  };

  const saveActivityInfo = async () => {
    const name = editName.trim();
    if (!name) {
      message.warning('请填写活动名称');
      return;
    }
    if (!canRenameName) {
      message.warning(`当前状态「${data?.status}」不可修改活动名称`);
      return;
    }
    if (isTemplate || !id) {
      setData((prev: any) => ({ ...prev, name }));
      message.success('已更新名称（演示）');
      setInfoOpen(false);
      return;
    }
    const res = await request<{ success: boolean; errorMessage?: string; data?: any }>(
      `/api/crowd-marketing/activities/${id}`,
      { method: 'PUT', data: { name } },
    );
    if (res?.success === false) {
      message.error(res.errorMessage || '保存失败');
      return;
    }
    setData(res.data || { ...data, name });
    message.success('已更新活动名称');
    setInfoOpen(false);
  };

  const persistDesignNow = async () => {
    if (!id || canvasReadOnlyRef.current) return;
    const payload = {
      nodes: nodesRef.current.map((n) => ({
        id: n.id,
        name: n.name,
        type: n.type,
        config: n.config,
        meta: n.meta,
        x: n.x,
        y: n.y,
      })),
      edges: edgesRef.current.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.label,
        sourceSide: e.sourceSide,
        targetSide: e.targetSide,
      })),
    };
    const url = isTemplate
      ? `/api/crowd-marketing/templates/local/${id}/design`
      : `/api/crowd-marketing/activities/${id}/design`;
    try {
      await request(url, { method: 'PUT', data: payload });
    } catch {
      /* Demo：静默失败，不打断编辑 */
    }
  };

  const schedulePersistDesign = () => {
    if (!designHydratedRef.current || canvasReadOnlyRef.current) return;
    if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
    persistTimerRef.current = setTimeout(() => {
      void persistDesignNow();
    }, 400);
  };

  const invalidateIfNeeded = async () => {
    await persistDesignNow();
    if (isTemplate || !id) return;
    const status = dataRef.current?.status;
    /** 正式执行后只读；仅「已通过」改流程作废审批 */
    if (status !== '已通过') return;
    const res = await request<{ success: boolean; changed?: boolean; data?: any }>(
      `/api/crowd-marketing/activities/${id}/invalidate-approve`,
      { method: 'POST' },
    );
    if (res?.changed) {
      setData(res.data);
      message.warning('流程已变更，需重新提交审批');
    }
  };
  flowChangeRef.current = invalidateIfNeeded;

  /** 编辑态实时保存：关画布再开保持节点位置、连线与锚点 */
  useEffect(() => {
    if (loading || canvasReadOnly) return;
    schedulePersistDesign();
    return () => {
      if (persistTimerRef.current) {
        clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
        if (designHydratedRef.current && !canvasReadOnlyRef.current) {
          void persistDesignNow();
        }
      }
    };
  }, [nodes, edges, loading, canvasReadOnly, id, isTemplate]);

  const handleSubmitApprove = async () => {
    if (!id) return;
    if (!['草稿', '已驳回'].includes(data?.status)) {
      message.warning(`当前状态「${data?.status || '-'}」不可提交审批`);
      return;
    }
    const reachErr = validateMultiReachNames(nodes);
    if (reachErr) {
      message.warning(reachErr);
      return;
    }
    const res = await request<{ success: boolean; errorMessage?: string; data?: any }>(
      `/api/crowd-marketing/activities/${id}/submit-approve`,
      { method: 'POST' },
    );
    if (res?.success === false) {
      message.error(res.errorMessage || '提交失败');
      return;
    }
    setData(res.data);
    message.success('已提交审批');
  };

  const handleFormalRun = async () => {
    if (!id) return;
    if (!canExecute) {
      message.warning('当前账号无正式执行权限');
      return;
    }
    const resume = data?.status === '已暂停';
    if (!['已通过', '已暂停'].includes(data?.status)) {
      message.warning('须审批通过后才能正式执行');
      return;
    }
    const res = await request<{ success: boolean; errorMessage?: string; data?: any }>(
      `/api/crowd-marketing/activities/${id}/formal-run`,
      { method: 'POST', data: { currentUser: CURRENT_USER } },
    );
    if (res?.success === false) {
      message.warning(res.errorMessage || '须审批通过后才能正式执行');
      return;
    }
    setData(res.data);
    message.success(resume ? '已恢复执行' : '已开始正式执行');
  };

  const handlePause = async () => {
    if (!id) return;
    const res = await request<{ success: boolean; errorMessage?: string; data?: any }>(
      `/api/crowd-marketing/activities/${id}/pause`,
      { method: 'POST', data: { currentUser: CURRENT_USER } },
    );
    if (res?.success === false) {
      message.warning(res.errorMessage || '无法暂停');
      return;
    }
    setData(res.data);
    message.success('已暂停');
  };

  const handleTestRun = () => {
    if (isTemplate) {
      message.warning('模板画布仅支持编排，请在活动中测试执行');
      return;
    }
    const reachErr = validateMultiReachNames(nodes);
    if (reachErr) {
      message.warning(reachErr);
      return;
    }
    const result = runCanvasTest(nodes, edges, crowdOptions, tagOptions);
    const mode = pickTestResultPresentation(result);
    setTestResult(result);
    setTestResultMode(mode);
    if (result.ok) {
      message.success('测试执行完成（预检干跑，未正式触达）');
    } else {
      message.warning('测试执行未通过校验');
    }
  };

  const closeTestResult = () => setTestResult(null);

  const renderTestResultBody = (result: TestRunResult) => (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Alert
        type={result.ok ? (result.warnings.length ? 'warning' : 'success') : 'error'}
        showIcon
        message={result.summary}
      />
      {result.errors.length ? (
        <div>
          <Typography.Text strong>错误（须修复）</Typography.Text>
          <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>
            {result.errors.map((e, i) => (
              <li key={`err-${i}`}>
                <Typography.Text type="danger">{e.text}</Typography.Text>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {result.warnings.length ? (
        <div>
          <Typography.Text strong>提醒</Typography.Text>
          <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>
            {result.warnings.map((w, i) => (
              <li key={`warn-${i}`}>
                <Typography.Text type="warning">{w.text}</Typography.Text>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {result.steps.length ? (
        <div>
          <Typography.Text strong>节点人数预估（演示）</Typography.Text>
          <Table
            size="small"
            style={{ marginTop: 8 }}
            pagination={false}
            rowKey="nodeId"
            dataSource={result.steps}
            columns={[
              { title: '节点', dataIndex: 'name', width: 110 },
              {
                title: '预估人数',
                dataIndex: 'count',
                width: 96,
                render: (v: number) => v.toLocaleString(),
              },
              {
                title: '说明',
                dataIndex: 'note',
                render: (text?: string) => (
                  <span style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                    {text || '—'}
                  </span>
                ),
              },
            ]}
          />
        </div>
      ) : null}
      <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
        测试执行不改变活动状态、不写入正式报告；正式触达请审批通过后使用「正式执行」。
      </Typography.Paragraph>
    </Space>
  );

  const statusTagColor = (status?: string) => {
    if (status === '已通过' || status === '进行中') return 'success';
    if (status === '待审批') return 'warning';
    if (status === '已驳回') return 'error';
    if (status === '已暂停') return 'default';
    return 'processing';
  };

  const renderEdgePath = (
    from: CanvasNode,
    to: CanvasNode,
    edge: CanvasEdge,
    selected: boolean,
  ) => {
    const sides = edge.sourceSide && edge.targetSide
      ? { sourceSide: edge.sourceSide, targetSide: edge.targetSide }
      : autoPortSides(from, to);
    const a = portPoint(from, sides.sourceSide);
    const b = portPoint(to, sides.targetSide);
    const x1 = a.x - edgeBounds.left;
    const y1 = a.y - edgeBounds.top;
    const x2 = b.x - edgeBounds.left;
    const y2 = b.y - edgeBounds.top;
    const pts = buildEdgePoints(x1, y1, sides.sourceSide, x2, y2, sides.targetSide);
    const d = pointsToPath(pts);
    const labelAt = pointAlongPath(pts, 0.38);
    const deleteAt = pointAlongPath(pts, 0.55);
    return (
      <g key={edge.id} className={`canvas-edge-group${selected ? ' is-selected' : ''}`}>
        <path
          className="canvas-edge-hit"
          d={d}
          stroke="transparent"
          strokeWidth="14"
          fill="none"
          style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
          onMouseDown={(e) => {
            e.stopPropagation();
            setSelectedEdgeId(edge.id);
            setSelectedIds([]);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            deleteEdge(edge.id);
          }}
        />
        <path
          d={d}
          stroke={selected ? '#1677ff' : '#91caff'}
          strokeWidth={selected ? 2.5 : 2}
          fill="none"
          markerEnd={selected ? 'url(#arrow-active)' : 'url(#arrow)'}
          style={{ pointerEvents: 'none' }}
        />
        {edge.label && isJudgeNode(from) ? (
          <g transform={`translate(${labelAt.x}, ${labelAt.y})`} style={{ pointerEvents: 'none' }}>
            <rect
              className="canvas-edge-label-bg"
              x={-28}
              y={-10}
              width={56}
              height={20}
              rx={4}
            />
            <text className="canvas-edge-label" textAnchor="middle" dominantBaseline="middle" y={1}>
              {edge.label}
            </text>
          </g>
        ) : null}
        {!canvasReadOnly ? (
          <foreignObject
            x={deleteAt.x - 10}
            y={deleteAt.y - 10}
            width={20}
            height={20}
            className="canvas-edge-delete-fo"
          >
            <button
              type="button"
              className="canvas-edge-delete"
              title="删除连线"
              onMouseDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
              }}
              onClick={(e) => {
                e.stopPropagation();
                deleteEdge(edge.id);
              }}
            >
              <DeleteOutlined />
            </button>
          </foreignObject>
        ) : null}
      </g>
    );
  };

  return (
    <PageContainer
      loading={loading}
      className={fullscreen ? 'activity-canvas-page is-fullscreen' : 'activity-canvas-page'}
      {...pageHeader({
        title: (
          <PageLogicTitle
            title={isTemplate ? '模板设计' : '活动设计'}
            moduleId="activity-design"
          />
        ),
        backTo: isTemplate ? '/crowd-marketing/template/local' : '/crowd-marketing/activity',
        crumbs: isTemplate
          ? [
              { title: '营销管理', path: '/crowd-marketing/activity' },
              { title: '营销活动模板', path: '/crowd-marketing/template/local' },
              { title: '模板设计' },
            ]
          : [
              { title: '营销管理', path: '/crowd-marketing/activity' },
              { title: '营销活动', path: '/crowd-marketing/activity' },
              { title: '活动设计' },
            ],
      })}
    >
      <div className={`activity-canvas-shell${canvasReadOnly ? ' is-readonly' : ''}`}>
        <div className="activity-canvas-toolbar">
          <div className="activity-canvas-toolbar-meta">
            <Space wrap size={8} align="center">
              <Tag color={isTemplate ? 'processing' : statusTagColor(data?.status)}>
                {isTemplate ? '模板设计' : data?.status || '设计中'}
              </Tag>
              {canvasReadOnly ? (
                <Tag>只读</Tag>
              ) : null}
              <Typography.Text
                strong
                style={{ cursor: 'pointer' }}
                onClick={openActivityInfo}
                title={canRenameName ? '点击修改活动名称' : '查看活动信息'}
              >
                {data?.name || (isTemplate ? '营销活动模板' : '营销活动')}
              </Typography.Text>
              <Typography.Text type="secondary">ID：{data?.id || id}</Typography.Text>
              {!isTemplate && data?.approver ? (
                <Typography.Text type="secondary">审批人：{data.approver}</Typography.Text>
              ) : null}
              <Tooltip
                title={
                  canvasReadOnly
                    ? `当前状态「${data?.status}」画布只读：可查看流程与执行相关操作，不可改节点/连线`
                    : '按住空格拖动画布 · 拖拽空白处框选节点 · Delete 删除 · 锚点拖出连线 · 双击配置节点'
                }
              >
                <Button type="text" size="small" icon={<QuestionCircleOutlined />}>
                  操作说明
                </Button>
              </Tooltip>
            </Space>
          </div>
          <div className="activity-canvas-toolbar-actions">
            <div className="activity-canvas-actions-left">
              {!isTemplate ? (
                <Button
                  type="text"
                  size="small"
                  icon={<SaveOutlined />}
                  onClick={() => {
                    setSaveTplName(`${data?.name || '营销活动'}-模板`);
                    setSaveTplOpen(true);
                  }}
                >
                  保存为模板
                </Button>
              ) : null}
              <Input.Search
                size="small"
                allowClear
                placeholder="搜索节点"
                style={{ width: 160 }}
                onSearch={setNodeKeyword}
              />
              <Button type="text" size="small" onClick={openActivityInfo}>
                {isTemplate ? '模板信息' : '活动信息'}
              </Button>
              <Button type="text" size="small" icon={<UndoOutlined />} onClick={tip('撤销')}>
                撤销
              </Button>
              <Button type="text" size="small" icon={<RedoOutlined />} onClick={tip('恢复')}>
                恢复
              </Button>
              <Button
                type="text"
                size="small"
                disabled={canvasReadOnly || !nodes.length}
                onClick={() => {
                  if (!guardEditable('自动排版')) return;
                  const synced = autoLayoutByEdges(nodes, edges);
                  setNodes(synced.nodes);
                  setEdges(synced.edges);
                  message.success('已自动排版');
                  void flowChangeRef.current();
                }}
              >
                自动排版
              </Button>
              <Dropdown
                menu={{
                  items: [
                    {
                      key: 'delete',
                      label: '删除',
                      danger: true,
                      icon: <DeleteOutlined />,
                      disabled:
                        canvasReadOnly || (!selectedIds.length && !selectedEdgeId),
                      onClick: () => (selectedEdgeId ? deleteEdge() : deleteNode()),
                    },
                  ],
                }}
              >
                <Button type="text" size="small" icon={<EllipsisOutlined />}>
                  更多
                </Button>
              </Dropdown>
            </div>
            <div className="activity-canvas-actions-right">
              {!isTemplate ? (
                <>
                  {!canvasReadOnly ? (
                    <Button
                      type="text"
                      size="small"
                      icon={<PlayCircleOutlined />}
                      onClick={handleTestRun}
                    >
                      测试执行
                    </Button>
                  ) : null}
                  {canExecute && data?.status === '已通过' ? (
                    <Button
                      type="text"
                      size="small"
                      icon={<CloudUploadOutlined />}
                      onClick={handleFormalRun}
                    >
                      正式执行
                    </Button>
                  ) : null}
                  {canExecute && data?.status === '已暂停' ? (
                    <Button
                      type="text"
                      size="small"
                      icon={<CloudUploadOutlined />}
                      onClick={handleFormalRun}
                    >
                      恢复执行
                    </Button>
                  ) : null}
                  {data?.status === '进行中' ? (
                    <Button
                      type="text"
                      size="small"
                      icon={<PauseCircleOutlined />}
                      onClick={handlePause}
                    >
                      暂停
                    </Button>
                  ) : null}
                  {['草稿', '已驳回'].includes(data?.status) ? (
                    <Button type="text" size="small" onClick={handleSubmitApprove}>
                      提交审批
                    </Button>
                  ) : null}
                  {['进行中', '已暂停', '已结束'].includes(data?.status) ? (
                    <Button
                      type="text"
                      size="small"
                      onClick={() => history.push(`/crowd-marketing/activity/report/${id}`)}
                    >
                      执行结果
                    </Button>
                  ) : null}
                </>
              ) : null}
              <Space size={0}>
                <Button
                  type="text"
                  size="small"
                  icon={<ZoomOutOutlined />}
                  onClick={() => setZoom((z) => Math.max(50, z - 10))}
                />
                <Dropdown
                  menu={{
                    items: [50, 75, 100, 125, 150].map((v) => ({
                      key: String(v),
                      label: `${v}%`,
                      onClick: () => setZoom(v),
                    })),
                  }}
                >
                  <Button type="text" size="small">
                    {zoom}%
                  </Button>
                </Dropdown>
                <Button
                  type="text"
                  size="small"
                  icon={<ZoomInOutlined />}
                  onClick={() => setZoom((z) => Math.min(150, z + 10))}
                />
                <Tooltip title={fullscreen ? '退出全屏' : '全屏'}>
                  <Button
                    type="text"
                    size="small"
                    icon={fullscreen ? <CompressOutlined /> : <ExpandOutlined />}
                    onClick={() => setFullscreen((v) => !v)}
                  />
                </Tooltip>
              </Space>
            </div>
          </div>
        </div>

        <div className="activity-canvas-body">
          <aside className="activity-canvas-toolbox">
            <div className="toolbox-title">
              工具栏
              {canvasReadOnly ? (
                <Typography.Text type="secondary" style={{ fontSize: 12, marginLeft: 8 }}>
                  只读
                </Typography.Text>
              ) : null}
            </div>
            <Input
              allowClear
              prefix={<SearchOutlined />}
              placeholder="搜索节点"
              value={toolboxKeyword}
              onChange={(e) => setToolboxKeyword(e.target.value)}
              style={{ marginBottom: 8 }}
            />
            <Collapse
              size="small"
              ghost
              defaultActiveKey={filteredToolbox.map((g) => g.key)}
              items={filteredToolbox.map((group) => ({
                key: group.key,
                label: group.label,
                children: (
                  <div className="toolbox-list">
                    {group.items.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        className="toolbox-item"
                        disabled={canvasReadOnly}
                        onClick={() => addNode(item)}
                        title={
                          canvasReadOnly
                            ? '当前状态画布只读'
                            : '点击添加到画布；若已选中节点会自动连线'
                        }
                      >
                        <span className="toolbox-icon" style={{ color: item.color }}>
                          {item.icon}
                        </span>
                        <span>{item.displayName || item.name}</span>
                      </button>
                    ))}
                  </div>
                ),
              }))}
            />
          </aside>

          <main
            className={`activity-canvas-stage${panning ? ' is-panning' : ''}${
              spaceHeld && !panning ? ' is-space-ready' : ''
            }${marquee ? ' is-marquee' : ''}${linkPreview ? ' is-linking' : ''}`}
            ref={canvasRef}
            onMouseDown={onStageMouseDown}
            style={{
              backgroundSize: `${gridSize}px ${gridSize}px`,
              backgroundPosition: `${pan.x}px ${pan.y}px`,
            }}
          >
            <div
              className="activity-canvas-viewport"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom / 100})`,
              }}
            >
              <svg
                className="activity-canvas-edges"
                width={edgeBounds.width}
                height={edgeBounds.height}
                style={{ left: edgeBounds.left, top: edgeBounds.top, pointerEvents: 'auto' }}
              >
                {edges.map((edge) => {
                  const from = nodeMap.get(edge.source);
                  const to = nodeMap.get(edge.target);
                  if (!from || !to) return null;
                  return renderEdgePath(from, to, edge, selectedEdgeId === edge.id);
                })}
                {linkPreview ? (
                  <path
                    d={`M ${linkPreview.x1 - edgeBounds.left} ${linkPreview.y1 - edgeBounds.top} L ${
                      linkPreview.x2 - edgeBounds.left
                    } ${linkPreview.y2 - edgeBounds.top}`}
                    stroke="#1677ff"
                    strokeWidth="2"
                    strokeDasharray="6 4"
                    fill="none"
                    style={{ pointerEvents: 'none' }}
                  />
                ) : null}
                <defs>
                  <marker
                    id="arrow"
                    markerWidth="8"
                    markerHeight="8"
                    refX="6"
                    refY="3"
                    orient="auto"
                  >
                    <path d="M0,0 L6,3 L0,6 Z" fill="#91caff" />
                  </marker>
                  <marker
                    id="arrow-active"
                    markerWidth="8"
                    markerHeight="8"
                    refX="6"
                    refY="3"
                    orient="auto"
                  >
                    <path d="M0,0 L6,3 L0,6 Z" fill="#1677ff" />
                  </marker>
                </defs>
              </svg>

              {marquee ? (
                <div
                  className="canvas-marquee"
                  style={{
                    left: Math.min(marquee.x0, marquee.x1),
                    top: Math.min(marquee.y0, marquee.y1),
                    width: Math.abs(marquee.x1 - marquee.x0),
                    height: Math.abs(marquee.y1 - marquee.y0),
                  }}
                />
              ) : null}

              {visibleNodes.map((node) => {
                const isStart = node.type === '开始';
                const color = colorByType[node.type] || '#1677ff';
                const isSelected = selectedIds.includes(node.id);
                return (
                  <div
                    key={node.id}
                    className={`canvas-node ${isSelected ? 'is-selected' : ''} ${
                      isStart ? 'is-start' : ''
                    }`}
                    style={{ left: node.x, top: node.y, ['--node-color' as string]: color }}
                    onMouseDown={(e) => onNodeMouseDown(e, node)}
                    onDoubleClick={() => {
                      if (isBranchStubNode(node)) {
                        message.info('分支出口节点，请配置上游的拆分/去重节点');
                        return;
                      }
                      if (canvasReadOnly) {
                        message.info(`当前状态「${data?.status}」只读，可查看节点配置但不可保存修改`);
                      }
                      if (node.name === '加积分') {
                        const maxPoints = getPointsMax();
                        const raw = Number(node.meta?.points || '100');
                        const points = String(
                          Math.min(maxPoints, Math.max(1, Number.isFinite(raw) ? raw : 100)),
                        );
                        const nextMeta = { ...node.meta, points };
                        setConfigNode({
                          ...node,
                          meta: nextMeta,
                          config: formatPointsConfig(nextMeta),
                        });
                        return;
                      }
                      setConfigNode(node);
                    }}
                  >
                    {!isStart && isSelected && selectedIds.length === 1 && !canvasReadOnly ? (
                      <button
                        type="button"
                        className="canvas-node-delete"
                        title="删除节点"
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteNode(node.id);
                        }}
                      >
                        <DeleteOutlined />
                      </button>
                    ) : null}
                    <div className="canvas-node-icon">
                      {node.name === '随机抽取' ? (
                        <ThunderboltOutlined />
                      ) : node.name === '去重' || node.name === '排重' ? (
                        <FilterOutlined />
                      ) : node.name === '拆分' ? (
                        <SplitCellsOutlined />
                      ) : node.name === '排除' ? (
                        <DiffOutlined />
                      ) : node.name === '合并' ? (
                        <MergeCellsOutlined />
                      ) : node.name === '交集' ? (
                        <ClusterOutlined />
                      ) : (
                        iconByType[node.type] || <FormOutlined />
                      )}
                    </div>
                    <div className="canvas-node-label">{node.name}</div>
                    {!isStart && (() => {
                      const shortDesc = formatNodeCardDesc(node);
                      const fullDesc = formatNodeCardFullDesc(node);
                      if (!shortDesc && !fullDesc) return null;
                      return (
                        <Tooltip
                          title={
                            <div style={{ maxWidth: 360, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                              {fullDesc}
                            </div>
                          }
                          mouseEnterDelay={0.4}
                          placement="bottom"
                        >
                          <div className="canvas-node-desc">{shortDesc || fullDesc}</div>
                        </Tooltip>
                      );
                    })()}
                    {!canvasReadOnly
                      ? PORT_SIDES.map((side) => (
                          <span
                            key={side}
                            className={`canvas-port canvas-port-${side}`}
                            title="拖出连线（四边均可）"
                            onMouseDown={(e) => onPortMouseDown(e, node, side)}
                          />
                        ))
                      : null}
                  </div>
                );
              })}
            </div>

            <div className="activity-canvas-minimap">
              <div className="minimap-title">缩略图</div>
              <div className="minimap-body">
                {nodes.map((n) => {
                  const xs = nodes.map((x) => x.x);
                  const ys = nodes.map((x) => x.y);
                  const minX = Math.min(...xs) - 80;
                  const minY = Math.min(...ys) - 80;
                  const spanX = Math.max(Math.max(...xs) - minX + 160, 400);
                  const spanY = Math.max(Math.max(...ys) - minY + 160, 300);
                  return (
                    <span
                      key={n.id}
                      className="minimap-dot"
                      style={{
                        left: `${((n.x - minX) / spanX) * 100}%`,
                        top: `${((n.y - minY) / spanY) * 100}%`,
                        background: colorByType[n.type] || '#1677ff',
                      }}
                    />
                  );
                })}
              </div>
            </div>
          </main>
        </div>
      </div>

      <Modal
        title={(() => {
          const logicId =
            (configNode && NODE_LOGIC_IDS[configNode.name]) ||
            (configNode?.type === '开始' ? 'canvas-node-start' : undefined) ||
            (configNode?.type === '结束' ? 'canvas-node-end' : undefined);
          const tip =
            configNode?.name === '去重' || configNode?.name === '排重'
              ? DEDUPE_SCOPE_TIP
              : configNode?.name === '拆分'
                ? SPLIT_TIP
                : configNode?.name === '排除'
                  ? EXCLUDE_TIP
                  : isWecomNode(configNode?.name)
                    ? WECOM_TIP
                    : configNode?.name === '是否购买'
                      ? JUDGE_TIP
                      : configNode?.name === '是否访问'
                        ? VISIT_TIP
                        : configNode?.type === '人群' || configNode?.name === '选人'
                          ? PICK_AUDIENCE_TIP
                          : undefined;
          const main =
            configNode?.type === '开始'
              ? `开始节点（节点代码：${startNodeCode(configNode.id)}）`
              : `配置节点 · ${configNode?.name || ''}`;
          return (
            <Space size={6} wrap>
              <span>{main}</span>
              {tip ? (
                <Tooltip title={tip} placement="bottomLeft">
                  <QuestionCircleOutlined
                    style={{ color: 'rgba(0,0,0,0.45)', fontSize: 14, cursor: 'help' }}
                  />
                </Tooltip>
              ) : null}
              {logicId ? <ModuleLogicButton moduleId={logicId} size="small" /> : null}
            </Space>
          );
        })()}
        open={!!configNode}
        onCancel={() => setConfigNode(null)}
        okText={canvasReadOnly ? '关闭' : '确定'}
        cancelButtonProps={canvasReadOnly ? { style: { display: 'none' } } : undefined}
        onOk={() => {
          if (configNode) {
            if (canvasReadOnly) {
              message.warning(`当前状态「${data?.status}」只读，未保存修改`);
              setConfigNode(null);
              return;
            }
            if (configNode.type === '人群') {
              const nodeName = String(configNode.meta?.audienceNodeName || '').trim();
              if (!nodeName) {
                message.warning('请填写节点名称');
                return;
              }
              const nameDup = nodes.some(
                (n) =>
                  n.id !== configNode.id &&
                  isAudienceNode(n) &&
                  String(n.meta?.audienceNodeName || '').trim() === nodeName,
              );
              if (nameDup) {
                message.warning('同一画布内选人节点名称不可重复');
                return;
              }
              const source = configNode.meta?.audienceSource || 'tag';
              if (source === 'tag' && !selectedTagKeys(configNode.meta).length) {
                message.warning('请至少选择一个人群标签（多选为并集）');
                return;
              }
              if (source === 'rule') {
                const cond = parseAudienceRuleConditions(configNode.meta);
                if (!hasAnyDimCondition(cond)) {
                  message.warning('请至少填写一个维度筛选条件');
                  return;
                }
              }
              if (!selectedAudienceCenters(configNode.meta).length) {
                message.warning('请选择平台');
                return;
              }
            }
            if (isSetOpNodeName(configNode.name)) {
              const synced = applySetOpFromEdges(configNode, nodes, edges);
              Object.assign(configNode, synced);
              const inbound = inboundAudienceNodes(configNode.id, nodes, edges);
              if (configNode.name === '排除') {
                if (inbound.length > 2) {
                  message.warning('「排除」最多连接 2 个选人节点');
                  return;
                }
                if (!configNode.meta?.setOpBaseId || !configNode.meta?.setOpExcludeIds) {
                  message.warning('请配置「从谁排除谁」（需连入 2 个选人并选择双方）');
                  return;
                }
              } else if (inbound.length < 2) {
                message.warning(`请将至少 2 个选人连入「${configNode.name}」`);
                return;
              }
            }
            if (configNode.name === '发短信') {
              const content = String(configNode.meta?.smsContent || '').trim();
              if (!content) {
                message.warning('请选择短信模板或填写模板内容');
                return;
              }
            }
            if (isWecomNode(configNode.name)) {
              const msgType = configNode.meta?.wecomMsgType || 'text';
              if (msgType === 'miniprogram') {
                if (!String(configNode.meta?.wecomMpTitle || '').trim()) {
                  message.warning('请填写小程序卡片标题');
                  return;
                }
                if (!String(configNode.meta?.wecomMpPath || '').trim()) {
                  message.warning('请填写小程序路径');
                  return;
                }
              } else if (!String(configNode.meta?.wecomContent || '').trim()) {
                message.warning('请填写企微消息内容');
                return;
              }
            }
            if (configNode.name === '小程序发券' || configNode.name === '发优惠券') {
              if (!selectedCouponIds(configNode.meta).length) {
                message.warning('请勾选至少一张优惠券');
                return;
              }
              const n = Number(configNode.meta?.couponCount || '1');
              if (!Number.isFinite(n) || n < 1) {
                message.warning('请填写发券张数（至少 1）');
                return;
              }
            }
            if (configNode.type === '开始') {
              const name = String(configNode.name || '').trim();
              if (!name) {
                message.warning('请填写节点名称');
                return;
              }
              const mode = configNode.meta?.execMode || 'immediate';
              if (mode === 'schedule' && !String(configNode.meta?.scheduleAt || '').trim()) {
                message.warning('请选择定时执行时间');
                return;
              }
              if (mode === 'periodic') {
                if (
                  !String(configNode.meta?.rangeStart || '').trim() ||
                  !String(configNode.meta?.rangeEnd || '').trim()
                ) {
                  message.warning('请选择执行时间范围');
                  return;
                }
                const win = clampPeriodExecAt(resolvePeriodExecAt(configNode.meta));
                const atM = parseHmToMinutes(win.periodExecAt);
                if (
                  atM < parseHmToMinutes(PERIOD_EXEC_EARLIEST) ||
                  atM > parseHmToMinutes(PERIOD_EXEC_LATEST)
                ) {
                  message.warning(
                    `每日执行时间须在 ${PERIOD_EXEC_EARLIEST}–${PERIOD_EXEC_LATEST} 内，避免睡眠时段向用户发短信`,
                  );
                  return;
                }
                /** 写回钳制后的固定时刻，防止脏数据落库 */
                configNode.meta = {
                  ...configNode.meta,
                  ...win,
                };
              }
            }
            if (configNode.type === '结束') {
              // 只读节点，无需校验
            }
            if (configNode.name === '是否购买') {
              const scope = configNode.meta?.purchaseScope || 'any';
              if (scope === 'category') {
                const cats = (configNode.meta?.purchaseCategories || '')
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
                if (!cats.length) {
                  message.warning('请选择至少一个商品类目');
                  return;
                }
              }
            }
            if (configNode.name === '是否访问') {
              const actions = (configNode.meta?.visitBehaviorActions || '')
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
              if (!actions.length) {
                message.warning('请至少选择一个行为动作（对齐打标规则·用户行为）');
                return;
              }
            }
            if (configNode.name === '加积分') {
              const n = Number(configNode.meta?.points);
              const maxPoints = getPointsMax();
              if (!Number.isFinite(n) || n < 1) {
                message.warning('请填写积分数量（至少 1）');
                return;
              }
              if (n > maxPoints) {
                message.warning(`积分数量不能超过系统上限 ${maxPoints}`);
                return;
              }
            }
            if (isReachNode(configNode)) {
              const reachCount = nodes.filter(isReachNode).length;
              const reachName = String(configNode.meta?.reachName || '').trim();
              if (reachCount > 1 && !reachName) {
                message.warning('画布存在多个触达节点时，须填写触达名称');
                return;
              }
              const nextMeta = applyReachIdentity(configNode.meta, {
                activityId: String(id || data?.id || 'draft'),
                nodeId: configNode.id,
                reachName,
              });
              if (configNode.name === '发短信') {
                const maxSend = Number(nextMeta.smsMaxSend || '1');
                if (!Number.isFinite(maxSend) || maxSend < 1 || maxSend > 10) {
                  message.warning('发送次数请填写 1～10 的整数');
                  return;
                }
                nextMeta.smsMaxSend = String(Math.floor(maxSend));
              }
              Object.assign(configNode, {
                meta: nextMeta,
              });
            }
            if (configNode.name === '随机抽取') {
              const mode = configNode.meta?.sampleMode || 'count';
              if (mode === 'ratio') {
                const r = Number(configNode.meta?.sampleRatio);
                if (!Number.isFinite(r) || r <= 0 || r > 100) {
                  message.warning('请填写 1～100 的抽取比例');
                  return;
                }
              } else {
                const n = Number(configNode.meta?.sampleSize);
                if (!Number.isFinite(n) || n < 1) {
                  message.warning('请填写抽取人数（至少 1）');
                  return;
                }
              }
            }
            if (configNode.name === '去重' || configNode.name === '排重') {
              const inbound = inboundNodesForDedupe(configNode.id, nodes, edges);
              if (inbound.length < 2) {
                message.warning('请至少将 2 个上游节点连入「去重」后再设置优先级');
                return;
              }
              const rows = mergeDedupePriorityRows(
                parseDedupePriority(configNode.meta),
                inbound.map((n) => ({
                  id: n.id,
                  type: n.type,
                  label: audienceShortLabel(n),
                })),
              );
              if (rows.some((r) => !String(r.outputName || '').trim())) {
                message.warning('请填写每一行的输出显示名称');
                return;
              }
              configNode.meta = {
                ...configNode.meta,
                dedupePriorityJson: JSON.stringify(rows),
              };
              configNode.config = formatPriorityDedupeConfig(configNode.meta);
            }
            if (configNode.name === '拆分') {
              const groups = parseSplitGroups(configNode.meta);
              if (groups.length < 2) {
                message.warning('请至少配置 2 个拆分组');
                return;
              }
              if (groups.some((g) => !String(g.name || '').trim())) {
                message.warning('请填写拆分组名称');
                return;
              }
              const sum = splitRatioSum(groups);
              if (Math.abs(sum - 100) > 0.009) {
                message.warning('拆分组占比合计须为 100%');
                return;
              }
              configNode.config = formatSplitConfig(configNode.meta);
            }
            const savedNode =
              configNode.type === '开始'
                ? {
                    ...configNode,
                    name: String(configNode.name || '开始').trim().slice(0, 40) || '开始',
                    config: formatStartConfig(configNode.meta),
                  }
                : configNode.name === '小程序发券' || configNode.name === '发优惠券'
                ? {
                    ...configNode,
                    meta: {
                      ...configNode.meta,
                      couponCount: String(
                        Number(configNode.meta?.couponCount || '1') || 1,
                      ),
                    },
                    config: formatCouponConfig({
                      ...configNode.meta,
                      couponCount: String(
                        Number(configNode.meta?.couponCount || '1') || 1,
                      ),
                    }),
                  }
                : configNode.name === '选人' || configNode.type === '人群'
                  ? {
                      ...configNode,
                      meta: {
                        ...configNode.meta,
                        audienceNodeName: String(
                          configNode.meta?.audienceNodeName || '',
                        ).trim(),
                      },
                      config:
                        String(configNode.meta?.audienceNodeName || '').trim() ||
                        configNode.config,
                    }
                  : configNode;
            if (savedNode.name === '拆分' || isPriorityDedupeNode(savedNode)) {
              const labels =
                savedNode.name === '拆分'
                  ? parseSplitGroups(savedNode.meta).map((g) => g.name)
                  : parseDedupePriority(savedNode.meta).map(
                      (r) => r.outputName || r.sourceName,
                    );
              const baseNodes = nodes.map((n) =>
                n.id === savedNode.id ? { ...n, ...savedNode } : n,
              );
              const branched = syncLabeledBranchOuts(
                savedNode.id,
                labels,
                baseNodes,
                edges,
              );
              const synced = autoLayoutByEdges(
                branched.nodes as CanvasNode[],
                branched.edges as CanvasEdge[],
              );
              setNodes(synced.nodes);
              setEdges(synced.edges);
            } else {
              setNodes((prev) =>
                prev.map((n) => (n.id === savedNode.id ? { ...n, ...savedNode } : n)),
              );
            }
            message.success('已保存节点配置（演示）');
            void flowChangeRef.current();
          }
          setConfigNode(null);
        }}
        destroyOnHidden
        width={
          configNode?.type === '开始' ||
          (configNode?.type === '人群' && configNode.meta?.audienceSource === 'rule') ||
          configNode?.name === '小程序发券' ||
          configNode?.name === '发优惠券' ||
          configNode?.name === '去重' ||
          configNode?.name === '排重' ||
          configNode?.name === '拆分'
            ? 960
            : 640
        }
        styles={
          configNode?.type === '人群' || configNode?.name === '选人'
            ? { body: { maxHeight: 'min(70vh, 560px)', overflowY: 'auto' } }
            : undefined
        }
      >
        {configNode?.type === '人群' ? (
          <Form layout="vertical">
            <Form.Item label="节点名称" required>
              <Input
                maxLength={40}
                showCount
                placeholder="请填写节点名称"
                disabled={canvasReadOnly}
                value={configNode.meta?.audienceNodeName || ''}
                onChange={(e) => {
                  const audienceNodeName = e.target.value.slice(0, 40);
                  setConfigNode({
                    ...configNode,
                    meta: { ...configNode.meta, audienceNodeName },
                    config: audienceNodeName.trim() || configNode.config,
                  });
                }}
              />
            </Form.Item>
            <Form.Item label="选人来源" required>
              <Radio.Group
                value={
                  configNode.meta?.audienceSource === 'rule' ? 'rule' : 'tag'
                }
                onChange={(e) => {
                  const source = e.target.value as string;
                  setAudienceKeyword('');
                  setTagPlatformFilter('全部');
                  let config = '请选择人群标签';
                  let meta = { ...configNode.meta, audienceSource: source };
                  if (source === 'tag') {
                    const autofill = tagNamesForAutofill(
                      selectedTagKeys(configNode.meta),
                      tagOptions,
                      configNode.meta?.tagLogic,
                    );
                    if (autofill) {
                      meta = { ...meta, audienceNodeName: autofill };
                      config = autofill;
                    } else {
                      config = configNode.meta?.audienceNodeName || '请选择人群标签';
                    }
                    setTagFilter('all');
                  } else if (source === 'rule') {
                    config =
                      String(configNode.meta?.audienceNodeName || '').trim() ||
                      (hasAnyDimCondition(parseAudienceRuleConditions(configNode.meta))
                        ? '按维度筛选人'
                        : '请配置维度筛选');
                    if (!meta.ruleConditionsJson) {
                      meta = {
                        ...meta,
                        ruleConditionsJson: JSON.stringify(emptyTagRuleConditions()),
                      };
                    }
                  }
                  setConfigNode({
                    ...configNode,
                    name: '选人',
                    meta,
                    config,
                  });
                }}
              >
                <Radio value="tag">人群标签</Radio>
                <Radio value="rule">按维度筛选人</Radio>
              </Radio.Group>
            </Form.Item>
            {(configNode.meta?.audienceSource || 'tag') === 'tag' ? (
              <>
                <Form.Item label="平台" style={{ marginBottom: 12 }} required>
                  <Select
                    value={tagPlatformFilter}
                    options={[
                      { value: '全部', label: '全部' },
                      ...centerOptions,
                    ]}
                    disabled={canvasReadOnly || !centerOptions.length}
                    placeholder="请选择平台"
                    onChange={(v: string) => {
                      const next = v || '全部';
                      setTagPlatformFilter(next);
                      const audienceCenters =
                        next === '全部'
                          ? centerOptions.map((o) => o.value).join(',')
                          : next;
                      setConfigNode({
                        ...configNode,
                        meta: {
                          ...configNode.meta,
                          audienceCenters,
                          tagPlatformFilter: next,
                        },
                      });
                    }}
                  />
                </Form.Item>
                <Form.Item style={{ marginBottom: 12 }}>
                  <Input.Search
                    allowClear
                    placeholder="搜索分类 / 标签名称"
                    value={audienceKeyword}
                    onChange={(e) => setAudienceKeyword(e.target.value)}
                  />
                </Form.Item>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    marginBottom: 8,
                    flexWrap: 'wrap',
                  }}
                >
                  <Space size={12} wrap>
                    <span>
                      人群标签 <Typography.Text type="danger">*</Typography.Text>
                    </span>
                    <Radio.Group
                      size="small"
                      value={tagFilter}
                      onChange={(e) => setTagFilter(e.target.value)}
                      options={[
                        { value: 'all', label: '全部' },
                        { value: 'recent', label: '最近常用' },
                        { value: 'fav', label: '个人收藏' },
                      ]}
                    />
                  </Space>
                  <Radio.Group
                    size="small"
                    value={configNode.meta?.tagLogic === 'and' ? 'and' : 'or'}
                    onChange={(e) => {
                      const tagLogic = e.target.value as string;
                      const keys = selectedTagKeys(configNode.meta);
                      const picked = keys
                        .map((k) => tagOptions.find((x) => x.key === k))
                        .filter(Boolean) as typeof tagOptions;
                      const joiner = tagLogic === 'and' ? '∩' : '∪';
                      const label =
                        picked.length === 0
                          ? '请选择人群标签'
                          : picked.length === 1
                            ? `人群标签：${picked[0].tag}`
                            : `人群标签：${picked.map((x) => x.tag).join(joiner)}`;
                      const autofill = tagNamesForAutofill(keys, tagOptions, tagLogic);
                      setConfigNode({
                        ...configNode,
                        meta: {
                          ...configNode.meta,
                          tagLogic,
                          tagName: label,
                          ...(autofill ? { audienceNodeName: autofill } : {}),
                        },
                        config: autofill || label,
                      });
                    }}
                    options={[
                      { value: 'and', label: '且' },
                      { value: 'or', label: '或' },
                    ]}
                  />
                </div>
                <Form.Item
                  required
                  style={{ marginBottom: 8 }}
                  colon={false}
                  label={null}
                  extra={
                    selectedTagKeys(configNode.meta).length
                      ? `已选 ${selectedTagKeys(configNode.meta).length} 个（${
                          configNode.meta?.tagLogic === 'and' ? '且=交集' : '或=并集'
                        }）：${configNode.meta?.tagName || ''}`
                      : '按分类展示，可多选；右侧「且/或」控制多标签关系'
                  }
                >
                  <div
                    style={{
                      maxHeight: 280,
                      overflow: 'auto',
                      border: '1px solid #f0f0f0',
                      borderRadius: 8,
                      padding: '12px 12px 4px',
                    }}
                  >
                    {!tagGroupsForPick.length ? (
                      <Empty
                        description={
                          tagFilter !== 'all' || tagPlatformFilter !== '全部'
                            ? '当前筛选下无标签'
                            : '无匹配标签'
                        }
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                      />
                    ) : (
                      tagGroupsForPick.map((g) => (
                        <div key={g.group} style={{ marginBottom: 16 }}>
                          <div style={{ fontWeight: 600, marginBottom: 8 }}>{g.group}</div>
                          <Space wrap size={[8, 8]}>
                            {g.tags.map((t) => {
                              const keys = selectedTagKeys(configNode.meta);
                              const selected = keys.includes(t.key);
                              const showCount = displayTagCount(t, tagPlatformFilter);
                              return (
                                <Button
                                  key={t.key}
                                  size="small"
                                  type={selected ? 'primary' : 'default'}
                                  onClick={() => {
                                    const nextKeys = selected
                                      ? keys.filter((k) => k !== t.key)
                                      : [...keys, t.key];
                                    const picked = nextKeys
                                      .map((k) => tagOptions.find((x) => x.key === k))
                                      .filter(Boolean) as typeof tagOptions;
                                    const joiner =
                                      configNode.meta?.tagLogic === 'and' ? '∩' : '∪';
                                    const label =
                                      picked.length === 0
                                        ? '请选择人群标签'
                                        : picked.length === 1
                                          ? `人群标签：${picked[0].tag}`
                                          : `人群标签：${picked.map((x) => x.tag).join(joiner)}`;
                                    const autofill = tagNamesForAutofill(
                                      nextKeys,
                                      tagOptions,
                                      configNode.meta?.tagLogic,
                                    );
                                    const audienceCenters =
                                      tagPlatformFilter === '全部'
                                        ? selectedAudienceCenters(configNode.meta).length
                                          ? configNode.meta?.audienceCenters ||
                                            centerOptions.map((o) => o.value).join(',')
                                          : centerOptions.map((o) => o.value).join(',')
                                        : tagPlatformFilter;
                                    setConfigNode({
                                      ...configNode,
                                      meta: {
                                        ...configNode.meta,
                                        audienceSource: 'tag',
                                        tagKeys: nextKeys.join(','),
                                        tagKey: nextKeys[0] || '',
                                        tagGroup: picked[0]?.group || '',
                                        tagName: label,
                                        tagLogic: configNode.meta?.tagLogic === 'and' ? 'and' : 'or',
                                        audienceCenters,
                                        tagPlatformFilter,
                                        ...(autofill ? { audienceNodeName: autofill } : {}),
                                      },
                                      config: autofill || label,
                                      name: '选人',
                                    });
                                  }}
                                >
                                  {t.tag}
                                  <Typography.Text
                                    type={selected ? undefined : 'secondary'}
                                    style={{
                                      marginLeft: 6,
                                      fontSize: 12,
                                      color: selected ? 'rgba(255,255,255,0.85)' : undefined,
                                    }}
                                  >
                                    {showCount}人
                                  </Typography.Text>
                                </Button>
                              );
                            })}
                          </Space>
                        </div>
                      ))
                    )}
                  </div>
                </Form.Item>
              </>
            ) : (
              <>
                <Form.Item
                  label="维度筛选"
                  required
                  extra="与「新建人群标签」打标规则同款：组内且、组间或；至少填一个条件"
                >
                  <TagRuleConditionsEditor
                    value={parseAudienceRuleConditions(configNode.meta)}
                    onChange={(next) => {
                      setConfigNode({
                        ...configNode,
                        name: '选人',
                        meta: {
                          ...configNode.meta,
                          audienceSource: 'rule',
                          ruleConditionsJson: JSON.stringify(next),
                        },
                        config: hasAnyDimCondition(next) ? '按维度筛选人' : '请配置维度筛选',
                      });
                    }}
                  />
                </Form.Item>
                <Form.Item
                  label="平台"
                  required
                  extra="多选；仅展示当前账号有权限的平台"
                >
                  <Select
                    mode="multiple"
                    allowClear
                    placeholder="请选择平台"
                    disabled={canvasReadOnly}
                    options={centerOptions}
                    value={selectedAudienceCenters(configNode.meta)}
                    onChange={(vals) => {
                      setConfigNode({
                        ...configNode,
                        meta: {
                          ...configNode.meta,
                          audienceCenters: (vals || []).join(','),
                        },
                      });
                    }}
                    maxTagCount="responsive"
                  />
                </Form.Item>
              </>
            )}
          </Form>
        ) : configNode?.name === '排除' ||
          configNode?.name === '合并' ||
          configNode?.name === '交集' ? (
          <Form layout="vertical">
            {(() => {
              const live = applySetOpFromEdges(configNode, nodes, edges);
              const inbound = inboundAudienceNodes(configNode.id, nodes, edges);
              if (configNode.name === '排除') {
                const options = inbound.slice(0, 2).map((n) => ({
                  value: n.id,
                  label: audienceShortLabel(n),
                }));
                const baseId = live.meta?.setOpBaseId || undefined;
                const excludeId =
                  String(live.meta?.setOpExcludeIds || '')
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean)[0] || undefined;
                const applyExcludePair = (nextBase?: string, nextEx?: string) => {
                  const base = inbound.find((n) => n.id === nextBase);
                  const ex = inbound.find((n) => n.id === nextEx);
                  const meta = {
                    ...configNode.meta,
                    setOpBaseId: base?.id || '',
                    setOpBaseLabel: base ? audienceShortLabel(base) : '',
                    setOpExcludeIds: ex?.id || '',
                    setOpExcludeLabels: ex ? audienceShortLabel(ex) : '',
                  };
                  const next = { ...configNode, meta };
                  setConfigNode({ ...next, config: formatSetOpConfig(next) });
                };
                return (
                  <>
                    {inbound.length < 2 ? (
                      <Typography.Text type="warning" style={{ display: 'block', marginBottom: 12 }}>
                        请先将 2 个选人节点连入本节点（当前 {inbound.length} 个）
                      </Typography.Text>
                    ) : null}
                    <Form.Item label="排除关系" required>
                      <Space wrap align="center">
                        <span>从</span>
                        <Select
                          style={{ minWidth: 160 }}
                          placeholder="选人 A"
                          disabled={canvasReadOnly || options.length < 1}
                          options={options}
                          value={baseId}
                          onChange={(v) => {
                            const nextEx = v === excludeId ? undefined : excludeId;
                            applyExcludePair(v, nextEx);
                          }}
                        />
                        <Tooltip title="交换双方">
                          <Button
                            type="text"
                            icon={<SwapOutlined style={{ color: '#1677ff' }} />}
                            disabled={canvasReadOnly || !baseId || !excludeId}
                            onClick={() => applyExcludePair(excludeId, baseId)}
                          />
                        </Tooltip>
                        <span style={{ color: '#1677ff' }}>排除</span>
                        <Select
                          style={{ minWidth: 160 }}
                          placeholder="选人 B"
                          disabled={canvasReadOnly || options.length < 2}
                          options={options}
                          value={excludeId}
                          onChange={(v) => {
                            const nextBase = v === baseId ? undefined : baseId;
                            applyExcludePair(nextBase, v);
                          }}
                        />
                      </Space>
                    </Form.Item>
                    <Form.Item label="当前结果">
                      <Typography.Text>{live.config || '尚未配置'}</Typography.Text>
                    </Form.Item>
                  </>
                );
              }
              if (configNode.name === '合并') {
                return (
                  <>
                    <Alert
                      type="info"
                      showIcon
                      style={{ marginBottom: 12 }}
                      message="连线说明"
                      description={
                        <span>
                          将两个（或多个）<b>选人</b> 同时连入「合并」：结果 = 这些人合在一起（并集，同一人只保留一次）。
                          无需在此下拉配置。
                        </span>
                      }
                    />
                    <Form.Item label="当前连线结果">
                      <Typography.Text>
                        {live.config || '尚未连入选人'}
                        {inbound.length < 2 ? (
                          <Typography.Text type="warning">（至少连入 2 个选人）</Typography.Text>
                        ) : null}
                      </Typography.Text>
                    </Form.Item>
                  </>
                );
              }
              return (
                <>
                  <Alert
                    type="info"
                    showIcon
                    style={{ marginBottom: 12 }}
                    message="连线说明（建议）"
                    description={
                      <span>
                        将两个（或多个）<b>选人</b> 同时连入「交集」：结果 = 同时落在每个选人里的人（交集）。
                        典型场景：高意向 ∩ 沉默召回、会员 ∩ 浏览过某专题。连线方式与「合并」相同，语义不同。
                      </span>
                    }
                  />
                  <Form.Item label="当前连线结果">
                    <Typography.Text>
                      {live.config || '尚未连入选人'}
                      {inbound.length < 2 ? (
                        <Typography.Text type="warning">（至少连入 2 个选人）</Typography.Text>
                      ) : null}
                    </Typography.Text>
                  </Form.Item>
                </>
              );
            })()}
          </Form>
        ) : configNode?.type === '等待' ? (
          <Form layout="vertical">
            <Form.Item label={<LabelTip label="等待时长" tip={WAIT_TIP} />} required>
              <Space.Compact style={{ width: '100%' }}>
                <InputNumber
                  min={0}
                  max={9999}
                  style={{ width: '60%' }}
                  value={Number(
                    configNode.meta?.waitAmount ?? configNode.meta?.waitDays ?? '3',
                  )}
                  onChange={(v) => {
                    const waitAmount = String(Math.max(0, Number(v) || 0));
                    const nextMeta = {
                      ...configNode.meta,
                      waitAmount,
                      waitDays: waitAmount,
                      waitUnit: configNode.meta?.waitUnit || 'day',
                    };
                    setConfigNode({
                      ...configNode,
                      meta: nextMeta,
                      config: formatWaitConfig(nextMeta),
                    });
                  }}
                />
                <Select
                  style={{ width: '40%' }}
                  value={configNode.meta?.waitUnit || 'day'}
                  options={[
                    { value: 'day', label: '天' },
                    { value: 'hour', label: '小时' },
                  ]}
                  onChange={(waitUnit) => {
                    const nextMeta = { ...configNode.meta, waitUnit };
                    setConfigNode({
                      ...configNode,
                      meta: nextMeta,
                      config: formatWaitConfig(nextMeta),
                    });
                  }}
                />
              </Space.Compact>
            </Form.Item>
          </Form>
        ) : configNode?.name === '是否购买' ? (
          <Form layout="vertical">
            <Form.Item label="判定范围" required>
              <Radio.Group
                value={configNode.meta?.purchaseScope || 'any'}
                onChange={(e) => {
                  const purchaseScope = e.target.value as string;
                  const nextMeta = { ...configNode.meta, purchaseScope };
                  setConfigNode({
                    ...configNode,
                    meta: nextMeta,
                    config: formatJudgeConfig(nextMeta),
                  });
                }}
              >
                {PURCHASE_SCOPE_OPTIONS.map((o) => (
                  <Radio key={o.value} value={o.value}>
                    {o.label}
                  </Radio>
                ))}
              </Radio.Group>
            </Form.Item>
            {(configNode.meta?.purchaseScope || 'any') === 'category' ? (
              <Form.Item label="商品类目" required>
                <Select
                  mode="multiple"
                  allowClear
                  placeholder="选择类目（多选为并集）"
                  options={PRODUCT_CATEGORY_OPTIONS}
                  value={(configNode.meta?.purchaseCategories || '')
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean)}
                  onChange={(cats: string[]) => {
                    const purchaseCategories = cats.join(',');
                    const nextMeta = { ...configNode.meta, purchaseCategories };
                    setConfigNode({
                      ...configNode,
                      meta: nextMeta,
                      config: formatJudgeConfig(nextMeta),
                    });
                  }}
                />
              </Form.Item>
            ) : null}
            <Form.Item label="分支说明">
              <Space direction="vertical" size={4}>
                <Tag color="success">已购买 → 通常连到「结束」</Tag>
                <Tag color="warning">未购买 → 通常连到「小程序发券」等继续触达</Tag>
              </Space>
            </Form.Item>
            <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
              从本节点右侧圆点拖出连线，将自动标注「已购买」「未购买」（最多两条）。
            </Typography.Paragraph>
          </Form>
        ) : configNode?.name === '是否访问' ? (
          <Form layout="vertical">
            <Form.Item
              label="行为动作"
              required
              extra="对齐「新建人群标签 · 打标维度 · 用户行为」：选中后联动附属条件"
            >
              <Select
                mode="multiple"
                allowClear
                placeholder="浏览 / 活动访问 / …"
                options={VISIT_BEHAVIOR_ACTION_OPTIONS}
                value={(configNode.meta?.visitBehaviorActions || '')
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)}
                onChange={(actions: string[]) => {
                  const nextMeta = patchVisitActions(configNode.meta, actions || []);
                  setConfigNode({
                    ...configNode,
                    meta: nextMeta,
                    config: formatVisitConfig(nextMeta),
                  });
                }}
              />
            </Form.Item>
            {(configNode.meta?.visitBehaviorActions || '')
              .split(',')
              .includes('浏览') ? (
              <>
                <div className="ant-form-item" style={visitCascadeItemStyle}>
                  <div className="ant-form-item-label" style={{ textAlign: 'left', padding: 0 }}>
                    <label style={{ height: 'auto' }}>浏览页面</label>
                  </div>
                  <Cascader
                    multiple
                    allowClear
                    changeOnSelect
                    placeholder="频道 / 页面（联级）"
                    style={{ width: '100%' }}
                    options={BROWSE_PAGE_CASCADE}
                    value={parseVisitJsonPaths(configNode.meta?.visitBrowsePages)}
                    onChange={(paths) => {
                      const next = (paths as string[][] | undefined)?.filter((p) => p?.length);
                      const nextMeta = {
                        ...configNode.meta,
                        visitBrowsePages: next?.length ? JSON.stringify(next) : '',
                      };
                      setConfigNode({
                        ...configNode,
                        meta: nextMeta,
                        config: formatVisitConfig(nextMeta),
                      });
                    }}
                    maxTagCount="responsive"
                    showCheckedStrategy={Cascader.SHOW_CHILD}
                  />
                </div>
                <Form.Item label="浏览时长(秒)">
                  <InputNumber
                    style={{ width: '100%' }}
                    min={0}
                    placeholder="可选"
                    value={
                      configNode.meta?.visitBrowseDuration
                        ? Number(configNode.meta.visitBrowseDuration)
                        : undefined
                    }
                    onChange={(v) => {
                      const nextMeta = {
                        ...configNode.meta,
                        visitBrowseDuration: v != null ? String(v) : '',
                      };
                      setConfigNode({
                        ...configNode,
                        meta: nextMeta,
                        config: formatVisitConfig(nextMeta),
                      });
                    }}
                  />
                </Form.Item>
              </>
            ) : null}
            {(configNode.meta?.visitBehaviorActions || '').split(',').includes('加购') ? (
              <div className="ant-form-item" style={visitCascadeItemStyle}>
                <div className="ant-form-item-label" style={{ textAlign: 'left', padding: 0 }}>
                  <label style={{ height: 'auto' }}>加购商品</label>
                </div>
                <Cascader
                  multiple
                  allowClear
                  changeOnSelect
                  placeholder="品类 / 商品（联级）"
                  style={{ width: '100%' }}
                  options={CART_PRODUCT_CASCADE}
                  value={parseVisitJsonPaths(configNode.meta?.visitCartProducts)}
                  onChange={(paths) => {
                    const next = (paths as string[][] | undefined)?.filter((p) => p?.length);
                    const nextMeta = {
                      ...configNode.meta,
                      visitCartProducts: next?.length ? JSON.stringify(next) : '',
                    };
                    setConfigNode({
                      ...configNode,
                      meta: nextMeta,
                      config: formatVisitConfig(nextMeta),
                    });
                  }}
                  maxTagCount="responsive"
                  showCheckedStrategy={Cascader.SHOW_CHILD}
                />
              </div>
            ) : null}
            {(configNode.meta?.visitBehaviorActions || '').split(',').includes('分享') ? (
              <div className="ant-form-item" style={visitCascadeItemStyle}>
                <div className="ant-form-item-label" style={{ textAlign: 'left', padding: 0 }}>
                  <label style={{ height: 'auto' }}>分享活动</label>
                </div>
                <Cascader
                  multiple
                  allowClear
                  changeOnSelect
                  placeholder="类型 / 活动（联级）"
                  style={{ width: '100%' }}
                  options={SHARE_ACTIVITY_CASCADE}
                  value={parseVisitJsonPaths(configNode.meta?.visitShareActivities)}
                  onChange={(paths) => {
                    const next = (paths as string[][] | undefined)?.filter((p) => p?.length);
                    const nextMeta = {
                      ...configNode.meta,
                      visitShareActivities: next?.length ? JSON.stringify(next) : '',
                    };
                    setConfigNode({
                      ...configNode,
                      meta: nextMeta,
                      config: formatVisitConfig(nextMeta),
                    });
                  }}
                  maxTagCount="responsive"
                  showCheckedStrategy={Cascader.SHOW_CHILD}
                />
              </div>
            ) : null}
            {(configNode.meta?.visitBehaviorActions || '').split(',').includes('登录') ? (
              <Form.Item label="登录渠道">
                <Select
                  mode="multiple"
                  allowClear
                  options={CHANNEL_CODE_OPTIONS}
                  value={(configNode.meta?.visitLoginChannels || '')
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean)}
                  onChange={(v: string[]) => {
                    const nextMeta = {
                      ...configNode.meta,
                      visitLoginChannels: v?.length ? v.join(',') : '',
                    };
                    setConfigNode({
                      ...configNode,
                      meta: nextMeta,
                      config: formatVisitConfig(nextMeta),
                    });
                  }}
                />
              </Form.Item>
            ) : null}
            {(configNode.meta?.visitBehaviorActions || '').split(',').includes('活动访问') ? (
              <div className="ant-form-item" style={visitCascadeItemStyle}>
                <div className="ant-form-item-label" style={{ textAlign: 'left', padding: 0 }}>
                  <label style={{ height: 'auto' }}>访问渠道/专题</label>
                </div>
                <Cascader
                  multiple
                  allowClear
                  changeOnSelect
                  placeholder="渠道类型 / 入口"
                  style={{ width: '100%' }}
                  options={VISIT_CHANNEL_CASCADE}
                  value={parseVisitJsonPaths(configNode.meta?.visitVisitChannels)}
                  onChange={(paths) => {
                    const next = (paths as string[][] | undefined)?.filter((p) => p?.length);
                    const nextMeta = {
                      ...configNode.meta,
                      visitVisitChannels: next?.length ? JSON.stringify(next) : '',
                    };
                    setConfigNode({
                      ...configNode,
                      meta: nextMeta,
                      config: formatVisitConfig(nextMeta),
                    });
                  }}
                  maxTagCount="responsive"
                  showCheckedStrategy={Cascader.SHOW_CHILD}
                />
              </div>
            ) : null}
            {(configNode.meta?.visitBehaviorActions || '').split(',').includes('活动参与') ? (
              <div className="ant-form-item" style={visitCascadeItemStyle}>
                <div className="ant-form-item-label" style={{ textAlign: 'left', padding: 0 }}>
                  <label style={{ height: 'auto' }}>参与专题分类</label>
                </div>
                <Cascader
                  multiple
                  allowClear
                  changeOnSelect
                  placeholder="专题 / 分类"
                  style={{ width: '100%' }}
                  options={JOIN_SPECIAL_CASCADE}
                  value={parseVisitJsonPaths(configNode.meta?.visitJoinSpecials)}
                  onChange={(paths) => {
                    const next = (paths as string[][] | undefined)?.filter((p) => p?.length);
                    const nextMeta = {
                      ...configNode.meta,
                      visitJoinSpecials: next?.length ? JSON.stringify(next) : '',
                    };
                    setConfigNode({
                      ...configNode,
                      meta: nextMeta,
                      config: formatVisitConfig(nextMeta),
                    });
                  }}
                  maxTagCount="responsive"
                  showCheckedStrategy={Cascader.SHOW_CHILD}
                />
              </div>
            ) : null}
            {(configNode.meta?.visitBehaviorActions || '').split(',').includes('搜索') ? (
              <Form.Item label="搜索关键词">
                <Input
                  allowClear
                  placeholder="可空=任意搜索"
                  value={configNode.meta?.visitSearchQuery || ''}
                  onChange={(e) => {
                    const nextMeta = {
                      ...configNode.meta,
                      visitSearchQuery: e.target.value || '',
                    };
                    setConfigNode({
                      ...configNode,
                      meta: nextMeta,
                      config: formatVisitConfig(nextMeta),
                    });
                  }}
                />
              </Form.Item>
            ) : null}
            {(configNode.meta?.visitBehaviorActions || '')
              .split(',')
              .includes('商品详情点击') ? (
              <div className="ant-form-item" style={visitCascadeItemStyle}>
                <div className="ant-form-item-label" style={{ textAlign: 'left', padding: 0 }}>
                  <label style={{ height: 'auto' }}>详情商品</label>
                </div>
                <Cascader
                  multiple
                  allowClear
                  changeOnSelect
                  placeholder="品类 / 商品（联级）"
                  style={{ width: '100%' }}
                  options={CART_PRODUCT_CASCADE}
                  value={parseVisitJsonPaths(configNode.meta?.visitDetailProducts)}
                  onChange={(paths) => {
                    const next = (paths as string[][] | undefined)?.filter((p) => p?.length);
                    const nextMeta = {
                      ...configNode.meta,
                      visitDetailProducts: next?.length ? JSON.stringify(next) : '',
                    };
                    setConfigNode({
                      ...configNode,
                      meta: nextMeta,
                      config: formatVisitConfig(nextMeta),
                    });
                  }}
                  maxTagCount="responsive"
                  showCheckedStrategy={Cascader.SHOW_CHILD}
                />
              </div>
            ) : null}
            <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
              本节点不分支：配置完成后从右侧锚点直连下游（如「是否购买」），无需标注已访问/未访问。
            </Typography.Paragraph>
          </Form>
        ) : configNode?.type === '触达' ? (
          <Form layout="vertical">
            <Form.Item
              label={<LabelTip label="触达名称" tip={REACH_NAME_TIP} />}
              required={nodes.filter(isReachNode).length > 1}
            >
              <Input
                maxLength={40}
                showCount
                disabled={canvasReadOnly}
                placeholder="如：中秋长短信礼遇"
                value={configNode.meta?.reachName || ''}
                onChange={(e) => {
                  const nextMeta = applyReachIdentity(configNode.meta, {
                    activityId: String(id || data?.id || 'draft'),
                    nodeId: configNode.id,
                    reachName: e.target.value,
                  });
                  setConfigNode({ ...configNode, meta: nextMeta });
                }}
              />
            </Form.Item>
            {configNode.name === '发短信' ? (
              <>
                <Form.Item label="短信类型" required>
                  <Select
                    value={configNode.meta?.smsChannel || 'normal'}
                    options={SMS_CHANNEL_TYPES.map((t) => ({ value: t.value, label: t.label }))}
                    onChange={(v) => {
                      const nextMeta = { ...configNode.meta, smsChannel: v };
                      setConfigNode({
                        ...configNode,
                        meta: nextMeta,
                        config: formatSmsConfig(nextMeta),
                      });
                    }}
                  />
                </Form.Item>
                <Form.Item label="短信模板" required>
                  <Select
                    value={configNode.meta?.smsTemplateKey}
                    disabled={canvasReadOnly}
                    placeholder={
                      smsTemplateOptions.length
                        ? '请选择已通过的短信模板'
                        : '暂无已通过模板，请先到系统管理-短信模板审批'
                    }
                    options={smsTemplateOptions.map((t) => ({
                      value: t.value,
                      label: t.label,
                    }))}
                    notFoundContent="暂无已通过模板"
                    onChange={(key) => {
                      const preset = smsTemplateOptions.find((t) => t.value === key);
                      const nextMeta = {
                        ...configNode.meta,
                        smsTemplateKey: key,
                        smsContent:
                          preset?.content ||
                          resolveSmsLibraryEntry(key)?.content ||
                          configNode.meta?.smsContent ||
                          '',
                      };
                      setConfigNode({
                        ...configNode,
                        meta: nextMeta,
                        config: formatSmsConfig(nextMeta),
                      });
                    }}
                  />
                </Form.Item>
                <Form.Item label={<LabelTip label="短信内容" tip={SMS_CONTENT_TIP} />}>
                  <Input.TextArea
                    rows={4}
                    value={
                      configNode.meta?.smsContent ||
                      resolveSmsLibraryEntry(configNode.meta?.smsTemplateKey)?.content ||
                      ''
                    }
                    disabled
                    readOnly
                    placeholder="选择已通过模板后展示内容（只读）"
                  />
                </Form.Item>
                <Form.Item
                  label={<LabelTip label="发送次数" tip={SMS_MAX_SEND_TIP} />}
                  required
                >
                  <Input
                    type="number"
                    min={1}
                    max={10}
                    disabled={canvasReadOnly}
                    value={configNode.meta?.smsMaxSend || '2'}
                    onChange={(e) => {
                      setConfigNode({
                        ...configNode,
                        meta: { ...configNode.meta, smsMaxSend: e.target.value },
                      });
                    }}
                    addonAfter="次"
                    style={{ maxWidth: 200 }}
                  />
                </Form.Item>
              </>
            ) : isWecomNode(configNode.name) ? (
              <>
                <Form.Item label="发送对象" required>
                  <Radio.Group
                    value={configNode.meta?.wecomTarget || 'customer'}
                    onChange={(e) => {
                      const nextMeta = {
                        ...configNode.meta,
                        wecomTarget: e.target.value as string,
                      };
                      setConfigNode({
                        ...configNode,
                        meta: nextMeta,
                        config: formatWecomConfig(nextMeta),
                      });
                    }}
                  >
                    <Radio value="customer">客户（外部联系人）</Radio>
                    <Radio value="group">客户群</Radio>
                  </Radio.Group>
                </Form.Item>
                <Form.Item label="消息类型" required>
                  <Select
                    value={configNode.meta?.wecomMsgType || 'text'}
                    options={[
                      { value: 'text', label: '文本' },
                      { value: 'link', label: '图文链接' },
                      { value: 'miniprogram', label: '小程序卡片' },
                    ]}
                    onChange={(wecomMsgType) => {
                      const nextMeta = { ...configNode.meta, wecomMsgType };
                      setConfigNode({
                        ...configNode,
                        meta: nextMeta,
                        config: formatWecomConfig(nextMeta),
                      });
                    }}
                  />
                </Form.Item>
                {(configNode.meta?.wecomMsgType || 'text') === 'miniprogram' ? (
                  <>
                    <Form.Item label="卡片标题" required>
                      <Input
                        value={configNode.meta?.wecomMpTitle || ''}
                        placeholder="如：会员专属活动"
                        onChange={(e) => {
                          const wecomMpTitle = e.target.value;
                          const nextMeta = { ...configNode.meta, wecomMpTitle };
                          setConfigNode({
                            ...configNode,
                            meta: nextMeta,
                            config: formatWecomConfig(nextMeta),
                          });
                        }}
                      />
                    </Form.Item>
                    <Form.Item label="小程序路径" required>
                      <Input
                        value={configNode.meta?.wecomMpPath || ''}
                        placeholder="如：pages/index/index"
                        onChange={(e) =>
                          setConfigNode({
                            ...configNode,
                            meta: { ...configNode.meta, wecomMpPath: e.target.value },
                          })
                        }
                      />
                    </Form.Item>
                  </>
                ) : (
                  <Form.Item
                    label={
                      (configNode.meta?.wecomMsgType || 'text') === 'link'
                        ? '链接文案/URL'
                        : '消息内容'
                    }
                    required
                  >
                    <Input.TextArea
                      rows={3}
                      value={configNode.meta?.wecomContent || ''}
                      placeholder={
                        (configNode.meta?.wecomMsgType || 'text') === 'link'
                          ? '标题 + 链接地址'
                          : '填写企微消息正文'
                      }
                      onChange={(e) => {
                        const wecomContent = e.target.value;
                        const nextMeta = { ...configNode.meta, wecomContent };
                        setConfigNode({
                          ...configNode,
                          meta: nextMeta,
                          config: formatWecomConfig(nextMeta),
                        });
                      }}
                    />
                  </Form.Item>
                )}
              </>
            ) : configNode.name === '小程序发券' || configNode.name === '发优惠券' ? (
              <>
                <Form.Item label="优惠券" required extra="勾选要发放的优惠券；支持按 ID / 名称 / 类型筛选">
                  <Space wrap style={{ marginBottom: 12 }}>
                    <Input.Search
                      allowClear
                      placeholder="优惠券ID / 名称"
                      style={{ width: 260 }}
                      value={couponKeyword}
                      onChange={(e) => setCouponKeyword(e.target.value)}
                      onSearch={(v) => setCouponKeyword(v)}
                    />
                    <Select
                      style={{ width: 140 }}
                      value={couponTypeFilter}
                      options={[
                        { value: '全部', label: '全部类型' },
                        { value: '减免', label: '减免' },
                        { value: '折扣', label: '折扣' },
                      ]}
                      onChange={(v) => setCouponTypeFilter(v)}
                    />
                  </Space>
                  <Table
                    size="small"
                    rowKey="id"
                    pagination={{ pageSize: 5, showSizeChanger: false }}
                    dataSource={filteredCouponOptions}
                    scroll={{ x: 780 }}
                    locale={{ emptyText: couponOptions.length ? '无匹配优惠券' : '暂无可用券' }}
                    rowSelection={{
                      type: 'checkbox',
                      selectedRowKeys: selectedCouponIds(configNode.meta),
                      getCheckboxProps: () => ({ disabled: canvasReadOnly }),
                      onChange: (keys) => {
                        const ids = keys.map(String);
                        const picked = couponOptions.filter((c) => ids.includes(c.id));
                        const nextMeta = {
                          ...configNode.meta,
                          couponIds: ids.join(','),
                          couponId: ids[0] || '',
                          couponNames: picked.map((c) => c.name).join(','),
                          couponName: picked[0]?.name || '',
                          couponCount: configNode.meta?.couponCount || '1',
                        };
                        setConfigNode({
                          ...configNode,
                          meta: nextMeta,
                          config: formatCouponConfig(nextMeta),
                        });
                      },
                    }}
                    columns={[
                      {
                        title: '优惠券ID',
                        dataIndex: 'id',
                        width: 200,
                        ellipsis: true,
                      },
                      {
                        title: '优惠券名称',
                        dataIndex: 'name',
                        width: 140,
                        ellipsis: true,
                      },
                      {
                        title: '类型',
                        dataIndex: 'type',
                        width: 72,
                        render: (v: string) => (
                          <Tag color={v === '折扣' ? 'purple' : 'blue'}>{v}</Tag>
                        ),
                      },
                      {
                        title: '有效期',
                        key: 'valid',
                        width: 280,
                        render: (_: unknown, row) =>
                          `${row.validFrom || '-'} ~ ${row.validTo || '-'}`,
                      },
                      {
                        title: '库存数量',
                        dataIndex: 'stock',
                        width: 96,
                        align: 'right',
                        render: (v: number) => (v ?? 0).toLocaleString(),
                      },
                    ]}
                  />
                </Form.Item>
                <Form.Item label="每人张数" required>
                  <InputNumber
                    min={1}
                    max={99}
                    style={{ width: '100%' }}
                    disabled={canvasReadOnly}
                    value={Number(configNode.meta?.couponCount || '1')}
                    onChange={(v) => {
                      const couponCount = String(Math.max(1, Number(v) || 1));
                      const nextMeta = { ...configNode.meta, couponCount };
                      setConfigNode({
                        ...configNode,
                        meta: nextMeta,
                        config: formatCouponConfig(nextMeta),
                      });
                    }}
                  />
                </Form.Item>
              </>
            ) : configNode.name === '加积分' ? (
              <>
                <Form.Item
                  label={<LabelTip label="积分数量" tip={POINTS_TIP} />}
                  required
                >
                  <InputNumber
                    min={1}
                    max={getPointsMax()}
                    style={{ width: '100%' }}
                    value={Number(configNode.meta?.points || '100')}
                    onChange={(v) => {
                      const maxPoints = getPointsMax();
                      const points = String(
                        Math.min(maxPoints, Math.max(1, Number(v) || 1)),
                      );
                      const nextMeta = { ...configNode.meta, points };
                      setConfigNode({
                        ...configNode,
                        meta: nextMeta,
                        config: formatPointsConfig(nextMeta),
                      });
                    }}
                  />
                </Form.Item>
              </>
            ) : (
              <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
                未知触达类型，请删除后从工具箱重新添加。
              </Typography.Paragraph>
            )}
          </Form>
        ) : configNode?.name === '随机抽取' ? (
          <Form layout="vertical">
            <Form.Item label={<LabelTip label="抽取方式" tip={RANDOM_TIP} />} required>
              <Radio.Group
                value={configNode.meta?.sampleMode || 'count'}
                onChange={(e) => {
                  const sampleMode = e.target.value as string;
                  const nextMeta = { ...configNode.meta, sampleMode };
                  setConfigNode({
                    ...configNode,
                    meta: nextMeta,
                    config: formatRandomSampleConfig(nextMeta),
                  });
                }}
              >
                <Radio value="count">按人数</Radio>
                <Radio value="ratio">按比例</Radio>
              </Radio.Group>
            </Form.Item>
            {(configNode.meta?.sampleMode || 'count') === 'ratio' ? (
              <Form.Item label="抽取比例（%）" required>
                <InputNumber
                  min={1}
                  max={100}
                  style={{ width: '100%' }}
                  value={Number(configNode.meta?.sampleRatio || '20')}
                  onChange={(v) => {
                    const sampleRatio = String(Math.min(100, Math.max(1, Number(v) || 1)));
                    const nextMeta = { ...configNode.meta, sampleMode: 'ratio', sampleRatio };
                    setConfigNode({
                      ...configNode,
                      meta: nextMeta,
                      config: formatRandomSampleConfig(nextMeta),
                    });
                  }}
                />
              </Form.Item>
            ) : (
              <Form.Item label="抽取人数" required>
                <InputNumber
                  min={1}
                  max={99999999}
                  style={{ width: '100%' }}
                  value={Number(configNode.meta?.sampleSize || '10000')}
                  onChange={(v) => {
                    const sampleSize = String(Math.max(1, Number(v) || 1));
                    const nextMeta = { ...configNode.meta, sampleMode: 'count', sampleSize };
                    setConfigNode({
                      ...configNode,
                      meta: nextMeta,
                      config: formatRandomSampleConfig(nextMeta),
                    });
                  }}
                />
              </Form.Item>
            )}
            <Form.Item label="随机种子">
              <Input
                allowClear
                placeholder="留空则自动生成"
                value={configNode.meta?.sampleSeed || ''}
                onChange={(e) =>
                  setConfigNode({
                    ...configNode,
                    meta: { ...configNode.meta, sampleSeed: e.target.value },
                  })
                }
              />
            </Form.Item>
          </Form>
        ) : configNode?.name === '拆分' ? (
          <Form layout="vertical">
            {(() => {
              const groups =
                parseSplitGroups(configNode.meta).length >= 2
                  ? parseSplitGroups(configNode.meta)
                  : defaultSplitGroups();
              const sum = splitRatioSum(groups);
              const updateGroups = (next: SplitGroup[]) => {
                const meta = {
                  ...configNode.meta,
                  splitGroupsJson: JSON.stringify(next),
                };
                setConfigNode({
                  ...configNode,
                  meta,
                  config: formatSplitConfig(meta),
                });
              };
              return (
                <>
                  <Table
                    size="small"
                    pagination={false}
                    rowKey={(_, i) => `split_${i}`}
                    dataSource={groups}
                    columns={[
                      {
                        title: '编号',
                        width: 64,
                        render: (_, __, i) => i + 1,
                      },
                      {
                        title: '拆分组名称',
                        render: (_, row, i) => (
                          <Input
                            value={row.name}
                            disabled={canvasReadOnly}
                            placeholder={`拆分组${i + 1}`}
                            onChange={(e) => {
                              const next = groups.map((g, idx) =>
                                idx === i ? { ...g, name: e.target.value } : g,
                              );
                              updateGroups(next);
                            }}
                          />
                        ),
                      },
                      {
                        title: '占比',
                        width: 140,
                        render: (_, row, i) => (
                          <Space>
                            <InputNumber
                              min={0}
                              max={100}
                              precision={2}
                              value={row.ratio}
                              disabled={canvasReadOnly}
                              onChange={(v) => {
                                const next = groups.map((g, idx) =>
                                  idx === i
                                    ? { ...g, ratio: Math.max(0, Number(v) || 0) }
                                    : g,
                                );
                                updateGroups(next);
                              }}
                            />
                            <span>%</span>
                          </Space>
                        ),
                      },
                      {
                        title: '操作',
                        width: 88,
                        render: (_, __, i) => (
                          <Space>
                            <Button
                              type="text"
                              danger
                              size="small"
                              icon={<DeleteOutlined />}
                              disabled={canvasReadOnly || groups.length <= 2}
                              onClick={() =>
                                updateGroups(groups.filter((_, idx) => idx !== i))
                              }
                            />
                            {i === groups.length - 1 ? (
                              <Button
                                type="text"
                                size="small"
                                icon={<PlusOutlined />}
                                disabled={canvasReadOnly || groups.length >= 10}
                                onClick={() =>
                                  updateGroups([
                                    ...groups,
                                    {
                                      name: `拆分组${groups.length + 1}`,
                                      ratio: 0,
                                    },
                                  ])
                                }
                              />
                            ) : null}
                          </Space>
                        ),
                      },
                    ]}
                  />
                  <div style={{ marginTop: 12 }}>
                    <Typography.Text>
                      合计：{sum.toFixed(2)}%
                    </Typography.Text>
                    {Math.abs(sum - 100) > 0.009 ? (
                      <Typography.Text type="danger" style={{ marginLeft: 12 }}>
                        合计{sum > 100 ? '超过' : '不足'}100%，请调整拆分组占比
                      </Typography.Text>
                    ) : null}
                  </div>
                </>
              );
            })()}
          </Form>
        ) : configNode?.name === '去重' || configNode?.name === '排重' ? (
          <Form layout="vertical">
            {(() => {
              const inbound = inboundNodesForDedupe(configNode.id, nodes, edges).map(
                (n) => ({
                  id: n.id,
                  type: n.type,
                  label: audienceShortLabel(n),
                }),
              );
              const rows = mergeDedupePriorityRows(
                parseDedupePriority(configNode.meta),
                inbound,
              );
              const updateRows = (next: DedupePriorityRow[]) => {
                const meta = {
                  ...configNode.meta,
                  dedupePriorityJson: JSON.stringify(next),
                };
                setConfigNode({
                  ...configNode,
                  meta,
                  config: formatPriorityDedupeConfig(meta),
                });
              };
              return (
                <>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      marginBottom: 8,
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <Typography.Text type="secondary">
                      设置排重优先级（拖动表格整行调整优先级）
                    </Typography.Text>
                    <Typography.Text type="secondary">Y轴排序</Typography.Text>
                  </div>
                  {inbound.length < 2 ? (
                    <Alert
                      type="warning"
                      showIcon
                      style={{ marginBottom: 12 }}
                      message={`请先将至少 2 个上游节点连入「去重」（当前 ${inbound.length} 个）`}
                    />
                  ) : null}
                  <Table
                    size="small"
                    pagination={false}
                    rowKey={(r) => r.sourceId}
                    dataSource={rows}
                    columns={[
                      {
                        title: '优先级',
                        width: 72,
                        render: (_, __, i) => i + 1,
                      },
                      {
                        title: '输入节点类型',
                        dataIndex: 'sourceType',
                        width: 120,
                      },
                      {
                        title: '输入节点名称',
                        dataIndex: 'sourceName',
                        width: 160,
                      },
                      {
                        title: '输出显示名称',
                        render: (_, row, i) => (
                          <Input
                            value={row.outputName}
                            disabled={canvasReadOnly}
                            onChange={(e) => {
                              const next = rows.map((r, idx) =>
                                idx === i
                                  ? { ...r, outputName: e.target.value }
                                  : r,
                              );
                              updateRows(next);
                            }}
                          />
                        ),
                      },
                    ]}
                    onRow={(_, index) => {
                      const i = index ?? 0;
                      return {
                        draggable: !canvasReadOnly,
                        onDragStart: (e) => {
                          e.dataTransfer.setData('text/plain', String(i));
                          e.dataTransfer.effectAllowed = 'move';
                        },
                        onDragOver: (e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                        },
                        onDrop: (e) => {
                          e.preventDefault();
                          const from = Number(e.dataTransfer.getData('text/plain'));
                          const to = i;
                          if (!Number.isFinite(from) || from === to) return;
                          const next = [...rows];
                          const [moved] = next.splice(from, 1);
                          if (!moved) return;
                          next.splice(to, 0, moved);
                          updateRows(next);
                        },
                        style: { cursor: canvasReadOnly ? 'default' : 'grab' },
                      };
                    }}
                  />
                  <Form.Item label="当前结果" style={{ marginTop: 16, marginBottom: 0 }}>
                    {rows.length < 2 ? (
                      <Typography.Text type="secondary">连入上游并调整优先级后，此处实时展示各路输出</Typography.Text>
                    ) : (
                      <div style={{ lineHeight: 1.8 }}>
                        {rows.map((r, i) => {
                          const out = String(r.outputName || r.sourceName || '').trim() || `第${i + 1}路`;
                          if (i === 0) {
                            return (
                              <div key={r.sourceId}>
                                {i + 1}. 「{out}」：基准保留
                              </div>
                            );
                          }
                          const higher = rows
                            .slice(0, i)
                            .map((x) => `「${String(x.outputName || x.sourceName).trim()}」`)
                            .join('、');
                          return (
                            <div key={r.sourceId}>
                              {i + 1}. 「{out}」：排除 {higher} 中重复人
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </Form.Item>
                </>
              );
            })()}
          </Form>
        ) : configNode?.type === '开始' ? (
          <Form layout="vertical">
            <Form.Item label="节点名称" required>
              <Input
                value={configNode.name}
                maxLength={40}
                showCount
                disabled={canvasReadOnly}
                onChange={(e) =>
                  setConfigNode({
                    ...configNode,
                    name: e.target.value.slice(0, 40),
                  })
                }
              />
            </Form.Item>
            <Form.Item label="执行方式" required>
              <Radio.Group
                value={configNode.meta?.execMode || 'immediate'}
                disabled={canvasReadOnly}
                onChange={(e) => {
                  const execMode = String(e.target.value);
                  let nextMeta = { ...configNode.meta, execMode };
                  if (execMode === 'periodic') {
                    nextMeta = {
                      ...nextMeta,
                      ...clampPeriodExecAt(resolvePeriodExecAt(nextMeta)),
                    };
                  }
                  setConfigNode({
                    ...configNode,
                    meta: nextMeta,
                    config: formatStartConfig(nextMeta),
                  });
                }}
              >
                <Space direction="vertical" size={8}>
                  <Radio value="immediate">即时执行</Radio>
                  <Radio value="schedule">定时执行</Radio>
                  <Radio value="periodic">周期性执行</Radio>
                </Space>
              </Radio.Group>
            </Form.Item>
            {(configNode.meta?.execMode || 'immediate') === 'schedule' ? (
              <Form.Item label="执行时间" required>
                <DatePicker
                  showTime
                  style={{ width: '100%' }}
                  disabled={canvasReadOnly}
                  value={
                    configNode.meta?.scheduleAt
                      ? dayjs(configNode.meta.scheduleAt)
                      : undefined
                  }
                  onChange={(v: Dayjs | null) => {
                    const scheduleAt = v ? v.format('YYYY-MM-DD HH:mm:ss') : '';
                    const nextMeta = { ...configNode.meta, scheduleAt };
                    setConfigNode({
                      ...configNode,
                      meta: nextMeta,
                      config: formatStartConfig(nextMeta),
                    });
                  }}
                />
              </Form.Item>
            ) : null}
            {(configNode.meta?.execMode || 'immediate') === 'periodic' ? (
              <>
                <Form.Item label="执行周期" required>
                  <Radio.Group
                    value={configNode.meta?.periodType || 'day'}
                    disabled={canvasReadOnly}
                    onChange={(e) => {
                      const periodType = String(e.target.value);
                      const nextMeta = { ...configNode.meta, periodType };
                      setConfigNode({
                        ...configNode,
                        meta: nextMeta,
                        config: formatStartConfig(nextMeta),
                      });
                    }}
                    style={{ width: '100%' }}
                  >
                    <Space direction="vertical" size={12} style={{ width: '100%' }}>
                      <Radio value="day">
                        <Space size={8} wrap>
                          <span>按天</span>
                          <span>每</span>
                          <InputNumber
                            min={1}
                            max={365}
                            size="small"
                            disabled={
                              canvasReadOnly || (configNode.meta?.periodType || 'day') !== 'day'
                            }
                            value={Number(configNode.meta?.dayEvery || '1')}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(v) => {
                              const dayEvery = String(Math.max(1, Number(v) || 1));
                              const nextMeta = {
                                ...configNode.meta,
                                periodType: 'day',
                                dayEvery,
                              };
                              setConfigNode({
                                ...configNode,
                                meta: nextMeta,
                                config: formatStartConfig(nextMeta),
                              });
                            }}
                          />
                          <span>天</span>
                        </Space>
                      </Radio>
                      <Radio value="week">
                        <Space size={8} wrap>
                          <span>按周</span>
                          <span>每</span>
                          <Select
                            size="small"
                            style={{ width: 64 }}
                            disabled={canvasReadOnly || configNode.meta?.periodType !== 'week'}
                            options={NTH_OPTIONS}
                            value={configNode.meta?.weekEvery || '1'}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(weekEvery) => {
                              const nextMeta = {
                                ...configNode.meta,
                                periodType: 'week',
                                weekEvery,
                              };
                              setConfigNode({
                                ...configNode,
                                meta: nextMeta,
                                config: formatStartConfig(nextMeta),
                              });
                            }}
                          />
                          <span>周的</span>
                          <Select
                            size="small"
                            style={{ width: 88 }}
                            disabled={canvasReadOnly || configNode.meta?.periodType !== 'week'}
                            options={WEEKDAY_OPTIONS}
                            value={configNode.meta?.weekDay || '周一'}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(weekDay) => {
                              const nextMeta = {
                                ...configNode.meta,
                                periodType: 'week',
                                weekDay,
                              };
                              setConfigNode({
                                ...configNode,
                                meta: nextMeta,
                                config: formatStartConfig(nextMeta),
                              });
                            }}
                          />
                          <span>执行一次</span>
                        </Space>
                      </Radio>
                      <Radio value="month">
                        <Space direction="vertical" size={8} style={{ marginTop: 4 }}>
                          <span>按月</span>
                          <Radio.Group
                            value={configNode.meta?.monthMode || 'day'}
                            disabled={canvasReadOnly || configNode.meta?.periodType !== 'month'}
                            onChange={(e) => {
                              const monthMode = String(e.target.value);
                              const nextMeta = {
                                ...configNode.meta,
                                periodType: 'month',
                                monthMode,
                              };
                              setConfigNode({
                                ...configNode,
                                meta: nextMeta,
                                config: formatStartConfig(nextMeta),
                              });
                            }}
                          >
                            <Space direction="vertical" size={8}>
                              <Radio value="day">
                                <Space size={8} wrap>
                                  <span>每个月的第</span>
                                  <Select
                                    size="small"
                                    style={{ width: 64 }}
                                    disabled={
                                      canvasReadOnly ||
                                      configNode.meta?.periodType !== 'month' ||
                                      (configNode.meta?.monthMode || 'day') !== 'day'
                                    }
                                    options={DAY_OF_MONTH_OPTIONS}
                                    value={configNode.meta?.monthDay || '1'}
                                    onClick={(e) => e.stopPropagation()}
                                    onChange={(monthDay) => {
                                      const nextMeta = {
                                        ...configNode.meta,
                                        periodType: 'month',
                                        monthMode: 'day',
                                        monthDay,
                                      };
                                      setConfigNode({
                                        ...configNode,
                                        meta: nextMeta,
                                        config: formatStartConfig(nextMeta),
                                      });
                                    }}
                                  />
                                  <span>天</span>
                                </Space>
                              </Radio>
                              <Radio value="lastDay">
                                <Space size={8} wrap>
                                  <span>每个月的倒数第</span>
                                  <Select
                                    size="small"
                                    style={{ width: 64 }}
                                    disabled={
                                      canvasReadOnly ||
                                      configNode.meta?.periodType !== 'month' ||
                                      configNode.meta?.monthMode !== 'lastDay'
                                    }
                                    options={NTH_OPTIONS}
                                    value={configNode.meta?.monthLastDay || '1'}
                                    onClick={(e) => e.stopPropagation()}
                                    onChange={(monthLastDay) => {
                                      const nextMeta = {
                                        ...configNode.meta,
                                        periodType: 'month',
                                        monthMode: 'lastDay',
                                        monthLastDay,
                                      };
                                      setConfigNode({
                                        ...configNode,
                                        meta: nextMeta,
                                        config: formatStartConfig(nextMeta),
                                      });
                                    }}
                                  />
                                  <span>天</span>
                                </Space>
                              </Radio>
                              <Radio value="nthWeekday">
                                <Space size={8} wrap>
                                  <span>每个月的第</span>
                                  <Select
                                    size="small"
                                    style={{ width: 64 }}
                                    disabled={
                                      canvasReadOnly ||
                                      configNode.meta?.periodType !== 'month' ||
                                      configNode.meta?.monthMode !== 'nthWeekday'
                                    }
                                    options={NTH_OPTIONS}
                                    value={configNode.meta?.monthNth || '1'}
                                    onClick={(e) => e.stopPropagation()}
                                    onChange={(monthNth) => {
                                      const nextMeta = {
                                        ...configNode.meta,
                                        periodType: 'month',
                                        monthMode: 'nthWeekday',
                                        monthNth,
                                      };
                                      setConfigNode({
                                        ...configNode,
                                        meta: nextMeta,
                                        config: formatStartConfig(nextMeta),
                                      });
                                    }}
                                  />
                                  <span>个</span>
                                  <Select
                                    size="small"
                                    style={{ width: 88 }}
                                    disabled={
                                      canvasReadOnly ||
                                      configNode.meta?.periodType !== 'month' ||
                                      configNode.meta?.monthMode !== 'nthWeekday'
                                    }
                                    options={WEEKDAY_OPTIONS}
                                    value={configNode.meta?.monthWeekday || '周一'}
                                    onClick={(e) => e.stopPropagation()}
                                    onChange={(monthWeekday) => {
                                      const nextMeta = {
                                        ...configNode.meta,
                                        periodType: 'month',
                                        monthMode: 'nthWeekday',
                                        monthWeekday,
                                      };
                                      setConfigNode({
                                        ...configNode,
                                        meta: nextMeta,
                                        config: formatStartConfig(nextMeta),
                                      });
                                    }}
                                  />
                                  <span>执行一次</span>
                                </Space>
                              </Radio>
                              <Radio value="lastNthWeekday">
                                <Space size={8} wrap>
                                  <span>每个月的倒数第</span>
                                  <Select
                                    size="small"
                                    style={{ width: 64 }}
                                    disabled={
                                      canvasReadOnly ||
                                      configNode.meta?.periodType !== 'month' ||
                                      configNode.meta?.monthMode !== 'lastNthWeekday'
                                    }
                                    options={NTH_OPTIONS}
                                    value={configNode.meta?.monthLastNth || '1'}
                                    onClick={(e) => e.stopPropagation()}
                                    onChange={(monthLastNth) => {
                                      const nextMeta = {
                                        ...configNode.meta,
                                        periodType: 'month',
                                        monthMode: 'lastNthWeekday',
                                        monthLastNth,
                                      };
                                      setConfigNode({
                                        ...configNode,
                                        meta: nextMeta,
                                        config: formatStartConfig(nextMeta),
                                      });
                                    }}
                                  />
                                  <span>个</span>
                                  <Select
                                    size="small"
                                    style={{ width: 88 }}
                                    disabled={
                                      canvasReadOnly ||
                                      configNode.meta?.periodType !== 'month' ||
                                      configNode.meta?.monthMode !== 'lastNthWeekday'
                                    }
                                    options={WEEKDAY_OPTIONS}
                                    value={configNode.meta?.monthLastWeekday || '周一'}
                                    onClick={(e) => e.stopPropagation()}
                                    onChange={(monthLastWeekday) => {
                                      const nextMeta = {
                                        ...configNode.meta,
                                        periodType: 'month',
                                        monthMode: 'lastNthWeekday',
                                        monthLastWeekday,
                                      };
                                      setConfigNode({
                                        ...configNode,
                                        meta: nextMeta,
                                        config: formatStartConfig(nextMeta),
                                      });
                                    }}
                                  />
                                  <span>执行一次</span>
                                </Space>
                              </Radio>
                            </Space>
                          </Radio.Group>
                        </Space>
                      </Radio>
                    </Space>
                  </Radio.Group>
                </Form.Item>
                <Form.Item
                  label="每日执行时间"
                  required
                  extra={`固定时刻；须在 ${PERIOD_EXEC_EARLIEST}–${PERIOD_EXEC_LATEST} 内；${PERIOD_EXEC_LATEST} 至次日 ${PERIOD_EXEC_EARLIEST} 为睡眠时段，禁止周期触发发短信等触达。`}
                >
                  <TimePicker
                    format="HH:mm"
                    style={{ width: '100%' }}
                    disabled={canvasReadOnly}
                    allowClear={false}
                    disabledTime={() => periodExecDisabledTime()}
                    value={dayjs(
                      resolvePeriodExecAt(configNode.meta),
                      'HH:mm',
                    )}
                    onChange={(v) => {
                      const raw = v ? v.format('HH:mm') : PERIOD_EXEC_DEFAULT;
                      const win = clampPeriodExecAt(raw);
                      if (
                        parseHmToMinutes(raw) < parseHmToMinutes(PERIOD_EXEC_EARLIEST) ||
                        parseHmToMinutes(raw) > parseHmToMinutes(PERIOD_EXEC_LATEST)
                      ) {
                        message.warning(
                          `不可选睡眠时段，已自动限制在 ${PERIOD_EXEC_EARLIEST}–${PERIOD_EXEC_LATEST}`,
                        );
                      }
                      const nextMeta = { ...configNode.meta, ...win };
                      setConfigNode({
                        ...configNode,
                        meta: nextMeta,
                        config: formatStartConfig(nextMeta),
                      });
                    }}
                  />
                </Form.Item>
                <Form.Item label="执行时间范围" required>
                  <DatePicker.RangePicker
                    showTime
                    style={{ width: '100%' }}
                    disabled={canvasReadOnly}
                    value={
                      configNode.meta?.rangeStart && configNode.meta?.rangeEnd
                        ? [
                            dayjs(configNode.meta.rangeStart),
                            dayjs(configNode.meta.rangeEnd),
                          ]
                        : undefined
                    }
                    onChange={(vals) => {
                      const rangeStart =
                        vals?.[0] ? vals[0].format('YYYY-MM-DD HH:mm:ss') : '';
                      const rangeEnd =
                        vals?.[1] ? vals[1].format('YYYY-MM-DD HH:mm:ss') : '';
                      const nextMeta = { ...configNode.meta, rangeStart, rangeEnd };
                      setConfigNode({
                        ...configNode,
                        meta: nextMeta,
                        config: formatStartConfig(nextMeta),
                      });
                    }}
                  />
                </Form.Item>
              </>
            ) : null}
          </Form>
        ) : configNode?.type === '结束' ? (
          <Form layout="vertical">
            <Form.Item label="说明">
              <Typography.Paragraph style={{ marginBottom: 0 }}>
                旅程结束，无需业务配置。将分支或触达结果汇入本节点即可。
              </Typography.Paragraph>
            </Form.Item>
          </Form>
        ) : (
          <Form layout="vertical">
            <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
              该节点类型暂无专用配置，请从工具箱重新添加标准节点。
            </Typography.Paragraph>
          </Form>
        )}
      </Modal>
      <Modal
        title={isTemplate ? '模板信息' : '活动信息'}
        open={infoOpen}
        onCancel={() => setInfoOpen(false)}
        onOk={() => {
          if (!canRenameName) {
            setInfoOpen(false);
            return;
          }
          return saveActivityInfo();
        }}
        okText={canRenameName ? '保存' : '关闭'}
        cancelButtonProps={canRenameName ? undefined : { style: { display: 'none' } }}
        destroyOnHidden
      >
        <Form layout="vertical">
          <Form.Item label="活动名称" required={canRenameName}>
            <Input
              value={editName}
              disabled={!canRenameName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="请输入活动名称"
            />
          </Form.Item>
          {!isTemplate ? (
            <>
              <Form.Item label="活动 ID">
                <Input value={data?.id || id} disabled />
              </Form.Item>
              <Form.Item label="状态">
                <Input value={data?.status || '--'} disabled />
              </Form.Item>
              <Form.Item label="审批人">
                <Input value={data?.approver || '--'} disabled />
              </Form.Item>
            </>
          ) : null}
          {!canRenameName ? (
            <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
              仅「草稿 / 已驳回」可修改活动名称；当前为只读查看。
            </Typography.Paragraph>
          ) : null}
        </Form>
      </Modal>
      {!isTemplate ? (
        <Modal
          title="保存为模板"
          open={saveTplOpen}
          onCancel={() => setSaveTplOpen(false)}
          onOk={async () => {
            const name = saveTplName.trim();
            if (!name) {
              message.warning('请填写模板名称');
              return;
            }
            await request('/api/crowd-marketing/templates/local', {
              method: 'POST',
              data: {
                name,
                catalog: data?.catalog || '未分类',
              },
            });
            message.success('已保存为模板，可在营销管理 · 营销活动模板中查看');
            setSaveTplOpen(false);
          }}
          destroyOnHidden
        >
          <Form layout="vertical">
            <Form.Item label="模板名称" required>
              <Input
                value={saveTplName}
                onChange={(e) => setSaveTplName(e.target.value)}
                placeholder="请输入模板名称"
              />
            </Form.Item>
          </Form>
        </Modal>
      ) : null}
      <Modal
        title="测试执行结果"
        open={!!testResult && testResultMode === 'modal'}
        onCancel={closeTestResult}
        footer={[
          <Button key="close" type="primary" onClick={closeTestResult}>
            知道了
          </Button>,
        ]}
        destroyOnHidden
        width={520}
      >
        {testResult ? renderTestResultBody(testResult) : null}
      </Modal>
      <Drawer
        title="测试执行结果"
        open={!!testResult && testResultMode === 'drawer'}
        onClose={closeTestResult}
        width={640}
        destroyOnHidden
      >
        {testResult ? renderTestResultBody(testResult) : null}
      </Drawer>
    </PageContainer>
  );
};

export default ActivityDesign;
