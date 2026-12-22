/** 画布「测试运行」：静态校验 + 干跑人数预估（不改活动状态、不真实触达） */

import { getPointsMax } from '@/utils/pointsConfigStore';
import { validateMultiReachNames } from './canvasReach';

export type CanvasNodeLike = {
  id: string;
  name: string;
  type: string;
  config?: string;
  meta?: Record<string, string>;
};

export type CanvasEdgeLike = {
  id: string;
  source: string;
  target: string;
  label?: string;
};

export type TestIssue = { level: 'error' | 'warning'; nodeId?: string; text: string };

export type TestFunnelStep = {
  nodeId: string;
  name: string;
  count: number;
  note?: string;
};

export type TestRunResult = {
  ok: boolean;
  errors: TestIssue[];
  warnings: TestIssue[];
  steps: TestFunnelStep[];
  summary: string;
};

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

function isJudge(n: CanvasNodeLike) {
  return n.type === '判断' || n.name === '是否购买';
}

function isAudience(n: CanvasNodeLike) {
  return n.type === '人群' || n.name === '选人' || n.name === '营销历史';
}

function isPickAudience(n: CanvasNodeLike) {
  return n.name === '选人' || (n.type === '人群' && n.name !== '营销历史');
}

function hasMarketingHistoryCondition(meta?: Record<string, string>) {
  try {
    const raw = meta?.mhConfigJson;
    if (!raw) return false;
    const parsed = JSON.parse(raw) as {
      slots?: { key?: string; activityIds?: string[]; lastJoinTime?: unknown; joinCount?: Record<string, unknown> }[];
    };
    const slots = parsed?.slots || [];
    return slots.some((s) => {
      if (s.key === 'activities') return !!(s.activityIds && s.activityIds.length);
      if (s.key === 'lastJoin') return !!s.lastJoinTime;
      if (s.key === 'joinCount') {
        const c = s.joinCount || {};
        if (!c.recentAmount || !c.op) return false;
        if (c.op === 'BETWEEN') return c.min != null && c.max != null;
        return c.value != null;
      }
      return false;
    });
  } catch {
    return false;
  }
}

function isCoupon(n: CanvasNodeLike) {
  return n.name === '小程序发券';
}

function isReach(n: CanvasNodeLike) {
  return (
    n.name === '发短信' ||
    isCoupon(n) ||
    n.name === '加积分' ||
    n.name === '充值' ||
    n.name === '订阅消息推送'
  );
}

function validateNodeConfig(node: CanvasNodeLike, companyId?: string): TestIssue[] {
  const issues: TestIssue[] = [];
  const push = (level: 'error' | 'warning', text: string) =>
    issues.push({ level, nodeId: node.id, text: `「${node.name}」${text}` });

  if (node.name === '营销历史') {
    if (!String(node.meta?.audienceNodeName || '').trim()) {
      push('error', '未填写节点名称');
    }
    if (!hasMarketingHistoryCondition(node.meta)) {
      push('error', '未配置有效的营销历史条件');
    }
  } else if (isPickAudience(node)) {
    if (!String(node.meta?.audienceNodeName || '').trim()) {
      push('error', '未填写节点名称');
    }
    const source = node.meta?.audienceSource || 'tag';
    if (source === 'tag' && !selectedTagKeys(node.meta).length) {
      push('error', '未选择人群标签');
    }
    if (
      (source === 'tag' || source === 'rule') &&
      !String(node.meta?.audienceCenters || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean).length
    ) {
      push('error', '未选择平台');
    }
    if (source === 'rule') {
      try {
        const raw = node.meta?.ruleConditionsJson;
        const cond = raw ? JSON.parse(raw) : null;
        const has =
          cond &&
          typeof cond === 'object' &&
          Object.values(cond).some(
            (dim: any) =>
              Array.isArray(dim?.groups) &&
              dim.groups.some(
                (g: any) => g && typeof g === 'object' && Object.keys(g).some((k) => {
                  const v = g[k];
                  return v !== undefined && v !== null && String(v).trim() !== '';
                }),
              ),
          );
        if (!has) push('error', '未配置维度筛选条件');
      } catch {
        push('error', '维度筛选条件无效');
      }
    }
  }

  if (node.name === '排除') {
    if (!node.meta?.setOpBaseId || !String(node.meta?.setOpExcludeIds || '').trim()) {
      push('error', '请配置「从谁排除谁」（最多 2 个目标人群节点）');
    }
  }
  if (node.name === '合并' || node.name === '交集') {
    const ids = String(node.meta?.setOpSourceIds || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (ids.length < 2) push('error', '请将至少 2 个目标人群节点连入本节点');
  }

  if (node.name === '发短信') {
    if (!String(node.meta?.smsContent || '').trim()) {
      push('error', '未填写短信模板内容');
    }
    const maxSend = Number(node.meta?.smsMaxSend || '1');
    if (!Number.isFinite(maxSend) || maxSend < 1 || maxSend > 10) {
      push('error', '失败重发上限须为 1～10 的整数');
    }
  }

  if (isCoupon(node)) {
    if (!node.meta?.couponId) push('error', '未选择优惠券');
    const n = Number(node.meta?.couponCount || '1');
    if (!Number.isFinite(n) || n < 1) push('error', '发券张数需至少为 1');
  }

  if (node.name === '加积分' || node.name === '充值') {
    const isRecharge = node.name === '充值';
    const n = Number(node.meta?.points);
    const max = getPointsMax(companyId);
    if (!Number.isFinite(n) || n < 1) {
      push('error', isRecharge ? '充值优品值需至少为 1' : '积分数量需至少为 1');
    } else if (max != null && n > max) {
      push('error', `${isRecharge ? '充值优品值' : '积分数量'}不能超过上限 ${max}`);
    }
  }

  if (node.name === '订阅消息推送') {
    if (!String(node.meta?.subscribePlatform || '').trim()) push('error', '未选择平台');
    if (!String(node.meta?.subscribeTemplateId || '').trim()) push('error', '未选择消息模板');
  }

  if (node.name === '随机抽取') {
    const mode = node.meta?.sampleMode || 'count';
    if (mode === 'ratio') {
      const r = Number(node.meta?.sampleRatio);
      if (!Number.isFinite(r) || r <= 0 || r > 100) {
        push('error', '抽取比例需在 1～100');
      }
    } else {
      const n = Number(node.meta?.sampleSize);
      if (!Number.isFinite(n) || n < 1) push('error', '抽取人数需至少为 1');
    }
  }

  if (node.name === '去重' || node.name === '排重') {
    try {
      const rows = JSON.parse(node.meta?.dedupePriorityJson || '[]');
      if (!Array.isArray(rows) || rows.length < 2) {
        push('error', '请连接至少 2 路上游并设置排重优先级');
      } else if (rows.some((r: any) => !String(r?.outputName || '').trim())) {
        push('error', '请填写输出显示名称');
      } else {
        const names = rows.map((r: any) => String(r?.outputName || '').trim());
        if (new Set(names).size !== names.length) {
          push('error', '输出显示名称不可重复');
        }
      }
    } catch {
      push('error', '排重优先级配置无效');
    }
  }

  if (node.name === '拆分') {
    try {
      const groups = JSON.parse(node.meta?.splitGroupsJson || '[]');
      if (!Array.isArray(groups) || groups.length < 2) {
        push('error', '请至少配置 2 个拆分组');
      } else {
        const sum = groups.reduce((s: number, g: any) => s + (Number(g?.ratio) || 0), 0);
        if (Math.abs(sum - 100) > 0.009) push('error', '拆分组占比合计须为 100%');
        if (groups.some((g: any) => !String(g?.name || '').trim())) {
          push('error', '请填写拆分组名称');
        }
      }
    } catch {
      push('error', '拆分配置无效');
    }
  }

  if (isJudge(node)) {
    const scope = node.meta?.purchaseScope || 'any';
    if (scope === 'category') {
      const cats = (node.meta?.purchaseCategories || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (!cats.length) push('error', '指定类目时需至少选一个类目');
    }
  }

  if (node.type === '等待') {
    const amount = Number(node.meta?.waitAmount ?? node.meta?.waitDays ?? '3');
    if (!Number.isFinite(amount) || amount < 0) {
      push('error', '等待时长无效');
    }
  }

  return issues;
}

function reachableFrom(
  startId: string,
  edges: CanvasEdgeLike[],
): Set<string> {
  const out = new Map<string, string[]>();
  edges.forEach((e) => {
    const list = out.get(e.source) || [];
    list.push(e.target);
    out.set(e.source, list);
  });
  const seen = new Set<string>();
  const q = [startId];
  while (q.length) {
    const id = q.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    (out.get(id) || []).forEach((t) => q.push(t));
  }
  return seen;
}

export function validateCanvasTest(
  nodes: CanvasNodeLike[],
  edges: CanvasEdgeLike[],
  companyId?: string,
): { errors: TestIssue[]; warnings: TestIssue[] } {
  const errors: TestIssue[] = [];
  const warnings: TestIssue[] = [];
  const start = nodes.find((n) => n.type === '开始');
  const end = nodes.find((n) => n.type === '结束');
  const audience = nodes.find((n) => isAudience(n));

  if (!start) errors.push({ level: 'error', text: '缺少「开始」节点' });
  if (!end) errors.push({ level: 'error', text: '缺少「结束」节点' });
  if (!audience) errors.push({ level: 'error', text: '缺少目标人群节点（选人 / 营销历史）' });

  const pickNames = new Map<string, string>();
  nodes.filter(isAudience).forEach((n) => {
    const name = String(n.meta?.audienceNodeName || '').trim();
    if (!name) return;
    if (pickNames.has(name)) {
      errors.push({
        level: 'error',
        nodeId: n.id,
        text: `目标人群节点名称「${name}」重复`,
      });
    } else {
      pickNames.set(name, n.id);
    }
  });

  if (start && end) {
    const reach = reachableFrom(start.id, edges);
    if (!reach.has(end.id)) {
      errors.push({ level: 'error', text: '从「开始」无法到达「结束」，请检查连线' });
    }
    nodes.forEach((n) => {
      if (n.id === start.id) return;
      if (!reach.has(n.id) && n.type !== '结束') {
        warnings.push({
          level: 'warning',
          nodeId: n.id,
          text: `「${n.name}」未接入从开始出发的主路径`,
        });
      }
    });
  }

  nodes.forEach((n) => {
    validateNodeConfig(n, companyId).forEach((issue) => {
      if (issue.level === 'error') errors.push(issue);
      else warnings.push(issue);
    });
  });

  const reachNameErr = validateMultiReachNames(nodes);
  if (reachNameErr) {
    errors.push({ level: 'error', text: reachNameErr });
  }

  nodes.filter(isJudge).forEach((judge) => {
    const outs = edges.filter((e) => e.source === judge.id);
    const labels = new Set(outs.map((e) => e.label).filter(Boolean));
    if (outs.length < 2) {
      warnings.push({
        level: 'warning',
        nodeId: judge.id,
        text: '「是否购买」建议配置「已购买 / 未购买」两条出边',
      });
    } else {
      if (!labels.has('已购买') || !labels.has('未购买')) {
        warnings.push({
          level: 'warning',
          nodeId: judge.id,
          text: '「是否购买」出边建议标注「已购买」与「未购买」',
        });
      }
    }
    const hasWaitUpstream = (() => {
      if (!start) return false;
      const reverse = new Map<string, string[]>();
      edges.forEach((e) => {
        const list = reverse.get(e.target) || [];
        list.push(e.source);
        reverse.set(e.target, list);
      });
      const seen = new Set<string>();
      const q = [judge.id];
      while (q.length) {
        const id = q.shift()!;
        if (seen.has(id)) continue;
        seen.add(id);
        if (nodes.find((n) => n.id === id)?.type === '等待') return true;
        (reverse.get(id) || []).forEach((s) => q.push(s));
      }
      return false;
    })();
    if (!hasWaitUpstream) {
      warnings.push({
        level: 'warning',
        nodeId: judge.id,
        text: '「是否购买」上游建议有「等待」，便于覆盖等待期内下单',
      });
    }
  });

  if (!nodes.some(isReach)) {
    warnings.push({ level: 'warning', text: '画布尚无触达节点（短信 / 发券 / 加积分 / 充值 / 订阅消息推送）' });
  }

  return { errors, warnings };
}

type CrowdOpt = { id: string; name: string; count: number };
type TagOpt = { key: string; count: number };

function seedAudienceCount(
  node: CanvasNodeLike | undefined,
  crowds: CrowdOpt[],
  tags: TagOpt[],
): { count: number; note: string } {
  if (!node) return { count: 0, note: '无目标人群节点' };
  if (node.name === '营销历史') {
    const n = (node.meta?.mhConfigJson || '').length;
    return {
      count: Math.max(1200, 18000 - Math.min(8000, n * 3)),
      note: '营销历史条件（演示估数）',
    };
  }
  const source = node.meta?.audienceSource || 'crowd';
  if (source === 'crowd') {
    const c = crowds.find((x) => x.id === node.meta?.crowdId);
    const count = c?.count ?? 50000;
    return {
      count,
      note: c ? `目标人群「${c.name}」` : '目标人群（演示默认规模）',
    };
  }
  if (source === 'rule') {
    try {
      const cond = node.meta?.ruleConditionsJson
        ? JSON.parse(node.meta.ruleConditionsJson)
        : {};
      const base = Number(cond && typeof cond === 'object' ? 1 : 0);
      // 演示：维度越细人数越少，放大到活动可用规模
      let score = 12000;
      if (cond && typeof cond === 'object') {
        Object.values(cond).forEach((dim: any) => {
          const groups = Array.isArray(dim?.groups) ? dim.groups : [];
          const filled = groups.filter(
            (g: any) =>
              g &&
              typeof g === 'object' &&
              Object.values(g).some((v) => v !== undefined && v !== null && String(v).trim() !== ''),
          ).length;
          if (filled) score = Math.floor(score * Math.max(0.35, 1 - filled * 0.12));
        });
      }
      const count = Math.max(800, score + base);
      return { count, note: '按维度筛选人（演示估数）' };
    } catch {
      return { count: 0, note: '维度筛选无效' };
    }
  }
  const keys = selectedTagKeys(node.meta);
  if (!keys.length) return { count: 0, note: '未选标签' };
  const sum = keys.reduce((acc, k) => {
    const t = tags.find((x) => x.key === k);
    return acc + (t?.count ?? 8000);
  }, 0);
  // 并集演示：按约 0.72 折算重叠
  const count = Math.max(1, Math.round(sum * 0.72));
  return { count, note: `人群标签并集（${keys.length} 个）` };
}

/** BFS 干跑：按入边汇总人数；判断节点按演示比例拆分 */
export function simulateTestRun(
  nodes: CanvasNodeLike[],
  edges: CanvasEdgeLike[],
  crowds: CrowdOpt[],
  tags: TagOpt[],
): TestFunnelStep[] {
  const start = nodes.find((n) => n.type === '开始');
  if (!start) return [];

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const outs = new Map<string, CanvasEdgeLike[]>();
  edges.forEach((e) => {
    const list = outs.get(e.source) || [];
    list.push(e);
    outs.set(e.source, list);
  });

  const inflow = new Map<string, number>();
  /** 开始节点不计入人数；人数从选人节点起算 */
  inflow.set(start.id, 0);

  const order: string[] = [];
  const seen = new Set<string>();
  const q = [start.id];
  while (q.length) {
    const id = q.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    order.push(id);
    (outs.get(id) || []).forEach((e) => q.push(e.target));
  }

  const steps: TestFunnelStep[] = [];

  order.forEach((id) => {
    const node = byId.get(id);
    if (!node) return;
    let count = Math.max(0, Math.round(inflow.get(id) || 0));
    let note: string | undefined;

    if (node.type === '开始') {
      count = 0;
      note = '旅程入口，人数从下游目标人群节点起算';
    } else if (isAudience(node)) {
      const seed = seedAudienceCount(node, crowds, tags);
      count = seed.count;
      note = seed.note;
      inflow.set(id, count);
    } else if (node.name === '去重' || node.name === '排重') {
      let rows: any[] = [];
      try {
        rows = JSON.parse(node.meta?.dedupePriorityJson || '[]');
      } catch {
        rows = [];
      }
      const n = Array.isArray(rows) ? rows.length : 0;
      note =
        n > 0
          ? `优先级去重（手机号/OneID）· ${n} 路；演示按出边标签分流`
          : '待配置排重优先级';
    } else if (node.name === '拆分') {
      let groups: any[] = [];
      try {
        groups = JSON.parse(node.meta?.splitGroupsJson || '[]');
      } catch {
        groups = [];
      }
      note =
        Array.isArray(groups) && groups.length
          ? `按占比拆分 ${groups.length} 组`
          : '待配置拆分';
    } else if (node.name === '排除') {
      const baseId = node.meta?.setOpBaseId || '';
      const exIds = String(node.meta?.setOpExcludeIds || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const baseNode = byId.get(baseId);
      const baseCount = seedAudienceCount(baseNode, crowds, tags).count;
      let cut = 0;
      exIds.forEach((id) => {
        cut += seedAudienceCount(byId.get(id), crowds, tags).count;
      });
      count = Math.max(0, Math.round(baseCount - cut * 0.55));
      note = `差集演示：主池 ${baseCount.toLocaleString()} − 排除折算`;
    } else if (node.name === '合并') {
      const ids = String(node.meta?.setOpSourceIds || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const sum = ids.reduce(
        (acc, id) => acc + seedAudienceCount(byId.get(id), crowds, tags).count,
        0,
      );
      count = Math.max(0, Math.round(sum * 0.78));
      note = `并集演示（${ids.length} 个目标人群节点）`;
    } else if (node.name === '交集') {
      const ids = String(node.meta?.setOpSourceIds || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const sizes = ids.map((id) => seedAudienceCount(byId.get(id), crowds, tags).count);
      const min = sizes.length ? Math.min(...sizes) : 0;
      count = Math.max(0, Math.round(min * 0.42));
      note = `交集演示（${ids.length} 个目标人群节点）`;
    } else if (node.name === '随机抽取') {
      const mode = node.meta?.sampleMode || 'count';
      if (mode === 'ratio') {
        const r = Number(node.meta?.sampleRatio || 20);
        count = Math.min(count, Math.round((count * r) / 100));
        note = `按 ${r}% 抽取`;
      } else {
        const n = Number(node.meta?.sampleSize || 10000);
        count = Math.min(count, n);
        note = `上限 ${n.toLocaleString()} 人`;
      }
    } else if (node.type === '等待') {
      const amount = Number(node.meta?.waitAmount ?? node.meta?.waitDays ?? '3');
      const unit = node.meta?.waitUnit === 'hour' ? '小时' : '天';
      note =
        amount <= 0
          ? '测试模式：立即进入下一节点'
          : `测试模式：跳过真实等待（配置 ${amount} ${unit}）`;
    } else if (isJudge(node)) {
      note = '到达时判定；演示按 35% 已购买 / 65% 未购买拆分';
    } else if (isReach(node)) {
      note = '模拟将触达（不下发真实渠道）';
    } else if (node.type === '结束') {
      note = '测试结束（活动状态不变）';
    }

    steps.push({ nodeId: id, name: node.name, count, note });

    const edgeList = outs.get(id) || [];
    if (node.type === '开始') {
      // 开始不传人；下游选人自行注入母池规模
      edgeList.forEach((e) => {
        if (!inflow.has(e.target)) inflow.set(e.target, 0);
      });
    } else if (isJudge(node) && edgeList.length) {
      const bought = Math.round(count * 0.35);
      const notBought = Math.max(0, count - bought);
      edgeList.forEach((e) => {
        const add = e.label === '已购买' ? bought : e.label === '未购买' ? notBought : Math.round(count / edgeList.length);
        inflow.set(e.target, (inflow.get(e.target) || 0) + add);
      });
    } else if (node.name === '拆分' && edgeList.length) {
      let groups: { name?: string; ratio?: number }[] = [];
      try {
        groups = JSON.parse(node.meta?.splitGroupsJson || '[]');
      } catch {
        groups = [];
      }
      edgeList.forEach((e) => {
        const g = groups.find((x) => x.name === e.label);
        const ratio = g ? Number(g.ratio) || 0 : 100 / edgeList.length;
        const add = Math.round((count * ratio) / 100);
        inflow.set(e.target, (inflow.get(e.target) || 0) + add);
      });
    } else if ((node.name === '去重' || node.name === '排重') && edgeList.length) {
      const each = Math.round(count / Math.max(1, edgeList.length));
      edgeList.forEach((e, idx) => {
        const add = idx === edgeList.length - 1 ? Math.max(0, count - each * (edgeList.length - 1)) : each;
        inflow.set(e.target, (inflow.get(e.target) || 0) + add);
      });
    } else {
      edgeList.forEach((e) => {
        inflow.set(e.target, (inflow.get(e.target) || 0) + count);
      });
    }
  });

  return steps;
}

/** 内容少用弹窗、多用抽屉：按条目数启发式 */
export function pickTestResultPresentation(result: TestRunResult): 'modal' | 'drawer' {
  const units = result.errors.length + result.warnings.length + result.steps.length;
  if (units > 5 || result.steps.length > 4) return 'drawer';
  return 'modal';
}

export function runCanvasTest(
  nodes: CanvasNodeLike[],
  edges: CanvasEdgeLike[],
  crowds: CrowdOpt[],
  tags: TagOpt[],
  companyId?: string,
): TestRunResult {
  const { errors, warnings } = validateCanvasTest(nodes, edges, companyId);
  const ok = errors.length === 0;
  const steps = ok ? simulateTestRun(nodes, edges, crowds, tags) : [];
  let summary: string;
  if (!ok) {
    summary = `校验未通过：${errors.length} 项错误${warnings.length ? `，另有 ${warnings.length} 项提醒` : ''}。请先修复后再干跑。`;
  } else if (warnings.length) {
    summary = `校验通过（${warnings.length} 项提醒）。已按当前配置干跑预估人数，不改变活动状态、不真实触达。`;
  } else {
    summary = '校验通过。已按当前配置干跑预估人数，不改变活动状态、不真实触达。';
  }
  return { ok, errors, warnings, steps, summary };
}
