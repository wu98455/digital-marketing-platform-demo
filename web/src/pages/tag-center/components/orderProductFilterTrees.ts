/**
 * 订单维 · 商品侧联级树（Demo 样例；后续随「商品标签」列表替换）
 * Cascader multiple：勾父=全选子级；部分子级=父级半选（Ant Design 默认行为）
 */

export type OrderCascaderNode = {
  label: string;
  value: string;
  children?: OrderCascaderNode[];
};

/** 商品名称：一级规格名称 → 二级子规格 */
export const ORDER_PRODUCT_NAME_TREE: OrderCascaderNode[] = [
  {
    label: '乐和乐都双主题乐园年卡',
    value: '乐和乐都双主题乐园年卡',
    children: [
      { label: '成人年卡', value: '成人年卡' },
      { label: '亲子年卡', value: '亲子年卡' },
      { label: '老年年卡', value: '老年年卡' },
    ],
  },
  {
    label: '乐和乐都门票',
    value: '乐和乐都门票',
    children: [
      { label: '成人票', value: '成人票' },
      { label: '儿童票', value: '儿童票' },
      { label: '亲子票', value: '亲子票' },
    ],
  },
  {
    label: '金刀峡门票',
    value: '金刀峡门票',
    children: [
      { label: '成人票', value: '成人票' },
      { label: '儿童票', value: '儿童票' },
      { label: '优待票', value: '优待票' },
    ],
  },
  {
    label: '金刀峡溪降',
    value: '金刀峡溪降',
    children: [
      { label: '溪降体验票', value: '溪降体验票' },
      { label: '溪降亲子票', value: '溪降亲子票' },
    ],
  },
  {
    label: '阿依河漂流',
    value: '阿依河漂流',
    children: [
      { label: '漂流成人票', value: '漂流成人票' },
      { label: '漂流亲子票', value: '漂流亲子票' },
    ],
  },
  {
    label: '温泉票',
    value: '温泉票',
    children: [
      { label: '成人温泉', value: '成人温泉' },
      { label: '亲子温泉', value: '亲子温泉' },
    ],
  },
  {
    label: '水世界门票',
    value: '水世界门票',
    children: [
      { label: '全日票', value: '全日票' },
      { label: '半日票', value: '半日票' },
    ],
  },
  {
    label: '武隆民宿套房',
    value: '武隆民宿套房',
    children: [
      { label: '大床房', value: '大床房' },
      { label: '双床房', value: '双床房' },
    ],
  },
  {
    label: '国企优品·茗茶礼盒',
    value: '国企优品·茗茶礼盒',
    children: [
      { label: '红茶礼盒', value: '红茶礼盒' },
      { label: '岩茶礼盒', value: '岩茶礼盒' },
    ],
  },
];

/** 商品ID：一级商品ID → 二级子规格ID */
export const ORDER_PRODUCT_ID_TREE: OrderCascaderNode[] = [
  {
    label: 'e39657b0626c986227ea684897438d38',
    value: 'e39657b0626c986227ea684897438d38',
    children: [
      { label: '11821', value: '11821' },
      { label: '11822', value: '11822' },
      { label: '11823', value: '11823' },
    ],
  },
  {
    label: 'a1b2c3d4e5f678901234567890abcdef',
    value: 'a1b2c3d4e5f678901234567890abcdef',
    children: [
      { label: '22001', value: '22001' },
      { label: '22002', value: '22002' },
    ],
  },
  {
    label: 'f0e1d2c3b4a5968778695a4b3c2d1e0f',
    value: 'f0e1d2c3b4a5968778695a4b3c2d1e0f',
    children: [
      { label: '33011', value: '33011' },
      { label: '33012', value: '33012' },
    ],
  },
];

/** 商品分类：三级树（示意；完整枚举后续替换） */
export const ORDER_PRODUCT_CLASSIFY_TREE: OrderCascaderNode[] = [
  {
    label: '酒水乳饮',
    value: '酒水乳饮',
    children: [
      {
        label: '乳制品',
        value: '乳制品',
        children: [
          { label: '纯牛奶', value: '纯牛奶' },
          { label: '酸奶', value: '酸奶' },
        ],
      },
      {
        label: '茗茶',
        value: '茗茶',
        children: [
          { label: '红茶', value: '红茶' },
          { label: '白茶', value: '白茶' },
          { label: '岩茶', value: '岩茶' },
          { label: '普洱茶', value: '普洱茶' },
          { label: '乌龙茶', value: '乌龙茶' },
          { label: '其他茶', value: '其他茶' },
        ],
      },
      {
        label: '饮料/饮用水',
        value: '饮料/饮用水',
        children: [
          { label: '矿泉水', value: '矿泉水' },
          { label: '功能饮料', value: '功能饮料' },
        ],
      },
    ],
  },
  {
    label: '生鲜果蔬',
    value: '生鲜果蔬',
    children: [
      {
        label: '新鲜水果',
        value: '新鲜水果',
        children: [
          { label: '蓝莓', value: '蓝莓' },
          { label: '苹果', value: '苹果' },
          { label: '梨子', value: '梨子' },
          { label: '奇异果', value: '奇异果' },
          { label: '柚子', value: '柚子' },
          { label: '菠萝', value: '菠萝' },
        ],
      },
      {
        label: '海鲜水产',
        value: '海鲜水产',
        children: [
          { label: '虾类', value: '虾类' },
          { label: '鱼类', value: '鱼类' },
        ],
      },
    ],
  },
  {
    label: '家居百货',
    value: '家居百货',
    children: [
      {
        label: '收纳整理',
        value: '收纳整理',
        children: [
          { label: '收纳箱', value: '收纳箱' },
          { label: '衣架', value: '衣架' },
        ],
      },
    ],
  },
  {
    label: '美妆个护',
    value: '美妆个护',
    children: [
      {
        label: '面部护理',
        value: '面部护理',
        children: [
          { label: '面膜', value: '面膜' },
          { label: '洁面', value: '洁面' },
        ],
      },
    ],
  },
];
