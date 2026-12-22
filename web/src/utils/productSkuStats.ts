import { MARKETING_CENTERS } from './centers';

/**
 * 首页「商品经营概览」演示数据源。
 *
 * 统计最小单位是「商品下的子规格（SKU）」，不是商品（SPU）。
 * 三个指标的口径：
 * 1. 交易商品数（SKU）：区间内出现过有效订单的子规格，按 SKU 去重计数；
 *    同一 SKU 多次下单只算 1 个，已取消 / 已退款订单不计入。
 * 2. 累计商品数（SKU）：截至区间最后一天，已创建的子规格总量（含区间之前创建的存量）。
 * 3. 新增商品数（SKU）：创建日期（createdAt）落在区间内、且当前为上架状态的子规格数量；
 *    已下架的子规格不计入（含区间内新建后又下架的）。
 *
 * 正式环境应改为从商品中心读取子规格建档时间、从订单中心读取订单行 SKU 明细；
 * 这里用固定种子的伪随机生成，保证同一台机器刷新后数字稳定。
 */

export type ProductSkuStats = {
  /** 交易商品数（SKU）：区间内有效订单的去重 SKU 数 */
  tradedSkuCount: number;
  /** 累计商品数（SKU）：截至区间结束日已创建的子规格总量 */
  totalSkuCount: number;
  /** 新增商品数（SKU）：区间内创建且当前上架的子规格数 */
  newSkuCount: number;
  /** 区间内创建但当前已下架、未计入新增的数量（用于说明口径） */
  newSkuOffShelfCount: number;
  /** 统计区间起（YYYY-MM-DD） */
  rangeStart: string;
  /** 统计区间止（YYYY-MM-DD） */
  rangeEnd: string;
  /** 区间自然天数 */
  rangeDays: number;
  /** 当前账号可见平台的子规格总量 */
  skuCatalogSize: number;
};

type SkuRecord = {
  productName: string;
  center: string;
  specName: string;
  /** 子规格上下架状态：新增商品数只统计上架 */
  status: '上架' | '下架';
  /** 子规格建档日期（新增商品数口径） */
  createdAt: string;
  /** 建档距今天数，用于按时间排序取样 */
  dayOffset: number;
};

/** 单日成交概况：按 SKU 下标压成位图，区间查询时直接按位或再统计 */
type DailyTrade = {
  date: string;
  bits: Uint8Array;
};

const TOTAL_PRODUCTS = 9860;
const TOTAL_SKUS = 46800;

/** 商品管理页汇总卡与首页看板共用同一套演示总量，避免两处数字对不上 */
export const PRODUCT_SKU_TOTALS = {
  productCount: TOTAL_PRODUCTS,
  skuCount: TOTAL_SKUS,
};

/** 建档时间跨度：最近 730 天（约 24 个月） */
const CATALOG_SPAN_DAYS = 730;
/** 订单时间跨度：最近 720 天 */
const ORDER_SPAN_DAYS = 720;

const BASE_PRODUCT_NAMES = [
  '乐和乐都双主题乐园年卡',
  '抚仙湖旅居大巴6日游',
  '重庆市歌舞团成人夜校艺术课程',
  '啄木鸟多功能登机箱20英寸',
  '五粮液普五第八代52度500ml',
  '黄金游轮重庆-宜昌豪华标间4天3晚',
  '天友百特轻酸奶250g*10',
  '金刀峡景区大门票',
  '千年金山红178纪念茶100g',
  '奇趣动物来敲门图书套装',
  '洞利萨柬埔寨茉莉香米5KG',
  '统景两江假日酒店',
  '长江奇迹神龙架航次五天四晚',
  '重庆国际马戏城门票',
  '川西小环线4天3晚',
  '重宾粽礼寻香蒲',
];

const SPEC_NAMES = ['默认规格', '升级规格', '尊享规格', '家庭装', '礼盒装', '企业版'];

/** 固定种子：保证每次刷新同一台机器拿到同一份演示数据 */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

function formatDate(d: Date) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function shiftDays(base: Date, offset: number) {
  const d = new Date(base);
  d.setDate(base.getDate() + offset);
  return d;
}

/** 把首页区间编码（month / halfYear / custom:A_B / 3d / 7d / 30d）解析成具体日期 */
export function resolveStatRange(range: string): {
  start: string;
  end: string;
  days: number;
} {
  const today = startOfToday();
  let start = today;
  let end = today;

  if (range.startsWith('custom:')) {
    const part = range.slice('custom:'.length);
    const [a, b] = part.split('_');
    const parsedStart = a ? new Date(`${a}T00:00:00`) : null;
    const parsedEnd = b ? new Date(`${b}T00:00:00`) : null;
    if (parsedStart && parsedEnd && !Number.isNaN(parsedStart.getTime())) {
      start = parsedStart;
      end = !Number.isNaN(parsedEnd.getTime()) ? parsedEnd : today;
    } else {
      start = new Date(today.getFullYear(), today.getMonth(), 1);
    }
  } else if (range === 'halfYear') {
    start = shiftDays(today, -179);
  } else if (range === 'week' || range === '7d') {
    start = shiftDays(today, -6);
  } else if (range === '3d') {
    start = shiftDays(today, -2);
  } else if (range === '30d') {
    start = shiftDays(today, -29);
  } else {
    // month：默认本月（当月 1 号 → 今天）
    start = new Date(today.getFullYear(), today.getMonth(), 1);
  }

  if (start > end) {
    const tmp = start;
    start = end;
    end = tmp;
  }
  const days = Math.max(
    1,
    Math.round((end.getTime() - start.getTime()) / (24 * 3600 * 1000)) + 1,
  );
  return { start: formatDate(start), end: formatDate(end), days };
}

const rand = mulberry32(20260101);
const today = startOfToday();

/** 子规格台账（商品 → 子规格）；4.68 万条，字段尽量轻 */
function buildSkuCatalog(): SkuRecord[] {
  const list: SkuRecord[] = [];
  const dateCache = new Map<number, string>();
  const dateOf = (offset: number) => {
    const hit = dateCache.get(offset);
    if (hit) return hit;
    const text = formatDate(shiftDays(today, -offset));
    dateCache.set(offset, text);
    return text;
  };

  const specsPerProduct: number[] = [];
  for (let i = 0; i < TOTAL_PRODUCTS; i += 1) specsPerProduct.push(4);
  // 差额补给前若干个商品，凑满 46800 个（9860 * 4 = 39440）
  let extra = TOTAL_SKUS - TOTAL_PRODUCTS * 4;
  for (let i = 0; i < TOTAL_PRODUCTS && extra > 0; i += 1) {
    specsPerProduct[i] += 1;
    extra -= 1;
  }

  for (let i = 0; i < TOTAL_PRODUCTS; i += 1) {
    const baseName = BASE_PRODUCT_NAMES[i % BASE_PRODUCT_NAMES.length];
    const productName =
      i < BASE_PRODUCT_NAMES.length
        ? baseName
        : `${baseName} ${Math.floor(i / BASE_PRODUCT_NAMES.length) + 1}期`;
    const center = MARKETING_CENTERS[i % MARKETING_CENTERS.length];
    for (let si = 0; si < specsPerProduct[i]; si += 1) {
      // 幂次偏移：越近的时间建档越密，模拟平台持续上新的形态
      const offset = Math.round(CATALOG_SPAN_DAYS * Math.pow(rand(), 2.2));
      list.push({
        productName,
        center,
        specName: SPEC_NAMES[si % SPEC_NAMES.length],
        status: rand() < 0.18 ? '下架' : '上架',
        createdAt: dateOf(offset),
        dayOffset: offset,
      });
    }
  }
  return list;
}

let SKU_CATALOG: SkuRecord[] = [];
let BITSET_BYTES = 0;

/**
 * 每日成交位图（已支付 / 已完成才置位，已取消、已退款不计）。
 * 用位图代替订单行数组：区间查询只需按位或，内存从几百 MB 降到几 MB。
 */
function buildDailyTrades(): DailyTrade[] {
  const out: DailyTrade[] = [];
  if (!SKU_CATALOG.length) return out;

  // 按建档日期（距今天数）升序的下标序列：某天只能成交「当天之前已建档」的子规格
  const orderedIdx = SKU_CATALOG.map((_, i) => i).sort(
    (a, b) => SKU_CATALOG[a].dayOffset - SKU_CATALOG[b].dayOffset,
  );
  const orderedOffsets = orderedIdx.map((i) => SKU_CATALOG[i].dayOffset);

  /** 首个子规格下标：建档时间不晚于「距今 minOffset 天」之前 */
  const firstTradable = (minOffset: number) => {
    let low = 0;
    let high = orderedOffsets.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (orderedOffsets[mid] >= minOffset) high = mid;
      else low = mid + 1;
    }
    return low;
  };

  for (let offset = ORDER_SPAN_DAYS - 1; offset >= 0; offset -= 1) {
    const date = formatDate(shiftDays(today, -offset));
    const bits = new Uint8Array(BITSET_BYTES);
    const first = firstTradable(offset);
    const usable = orderedOffsets.length - first;
    if (usable > 0) {
      const recency = 0.45 + 0.55 * (1 - offset / ORDER_SPAN_DAYS);
      const count = Math.round((1300 + rand() * 700) * recency);
      for (let i = 0; i < count; i += 1) {
        // 约 14% 为已取消 / 已退款：算订单量，但不计入成交 SKU
        if (rand() < 0.14) continue;
        // 幂次抽样：成交向建档较早、早已跑量的子规格倾斜，保留长尾形态
        const idx = orderedIdx[first + Math.floor(Math.pow(rand(), 1.35) * usable)];
        bits[idx >> 3] |= 1 << (idx & 7);
      }
    }
    out.push({ date, bits });
  }
  return out;
}

let DAILY_TRADES: DailyTrade[] = [];
let demoDataReady = false;

/** 演示数据按需构建：首页首次请求时生成一次，避免拖慢其它页面加载 */
function ensureDemoData() {
  if (demoDataReady) return;
  demoDataReady = true;
  SKU_CATALOG = buildSkuCatalog();
  BITSET_BYTES = Math.ceil(SKU_CATALOG.length / 8);
  DAILY_TRADES = buildDailyTrades();
}

/** 当前可见平台的子规格总量（不分区间） */
export function productSkuCatalogSize(centers?: string[]): number {
  ensureDemoData();
  const allowed = new Set((centers || []).filter(Boolean));
  if (!allowed.size) return SKU_CATALOG.length;
  return SKU_CATALOG.filter((sku) => allowed.has(sku.center)).length;
}

/** 首页「商品经营概览」：按区间 + 平台可见范围统计三个 SKU 指标 */
export function buildProductSkuStats(range: string, centers?: string[]): ProductSkuStats {
  ensureDemoData();
  const { start, end, days } = resolveStatRange(range);
  const allowed = new Set((centers || []).filter(Boolean));
  const inScope = (sku: SkuRecord) => allowed.size === 0 || allowed.has(sku.center);

  let skuCatalogSize = 0;
  // 累计：截至区间最后一天已创建（含区间之前创建的存量，不区分上下架）
  let totalSkuCount = 0;
  // 新增：创建日期落在区间内，且当前仍为上架状态
  let newSkuCount = 0;
  let newSkuOffShelfCount = 0;
  SKU_CATALOG.forEach((sku) => {
    if (!inScope(sku)) return;
    skuCatalogSize += 1;
    if (sku.createdAt <= end) totalSkuCount += 1;
    if (sku.createdAt >= start && sku.createdAt <= end) {
      if (sku.status === '上架') newSkuCount += 1;
      else newSkuOffShelfCount += 1;
    }
  });

  // 交易：区间内有效订单的 SKU 去重（按日位图做「或」，再逐个 SKU 校验平台范围）
  let tradedSkuCount = 0;
  if (SKU_CATALOG.length) {
    const merged = new Uint8Array(BITSET_BYTES);
    DAILY_TRADES.forEach((day) => {
      if (day.date < start || day.date > end) return;
      for (let b = 0; b < BITSET_BYTES; b += 1) merged[b] |= day.bits[b];
    });
    for (let i = 0; i < SKU_CATALOG.length; i += 1) {
      if (!(merged[i >> 3] & (1 << (i & 7)))) continue;
      if (!inScope(SKU_CATALOG[i])) continue;
      tradedSkuCount += 1;
    }
  }

  return {
    tradedSkuCount,
    totalSkuCount,
    newSkuCount,
    newSkuOffShelfCount,
    rangeStart: start,
    rangeEnd: end,
    rangeDays: days,
    skuCatalogSize,
  };
}
