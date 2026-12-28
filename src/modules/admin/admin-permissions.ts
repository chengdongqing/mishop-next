export const permissions = [
  {
    group: "运营总览",
    key: "canReadOverview",
    label: "查看运营总览",
    description: "销售统计、排行榜、商品和库存概况",
    requires: null,
  },
  {
    group: "商品管理",
    key: "canReadCatalog",
    label: "查看商品",
    description: "查看商品、分类、规格、库存和成本",
    requires: null,
  },
  {
    group: "商品管理",
    key: "canCreateProduct",
    label: "新建商品",
    description: "创建未上架的商品草稿",
    requires: "canReadCatalog",
  },
  {
    group: "商品管理",
    key: "canEditCatalog",
    label: "编辑商品",
    description: "维护商品资料、SKU、价格和库存",
    requires: "canReadCatalog",
  },
  {
    group: "商品管理",
    key: "canPublish",
    label: "发布商品",
    description: "商品上下架",
    requires: "canReadCatalog",
  },
  {
    group: "商品管理",
    key: "canManageTaxonomy",
    label: "分类与标签",
    description: "维护分类及商品标签",
    requires: "canReadCatalog",
  },
  {
    group: "订单管理",
    key: "canReadOrders",
    label: "查看订单",
    description: "订单数据与交易详情",
    requires: null,
  },
  {
    group: "订单管理",
    key: "canFulfillOrders",
    label: "配货",
    description: "将已付款订单转为待发货",
    requires: "canReadOrders",
  },
  {
    group: "订单管理",
    key: "canShipOrders",
    label: "发货",
    description: "填写物流信息并确认发货",
    requires: "canReadOrders",
  },
  {
    group: "订单管理",
    key: "canCloseOrders",
    label: "关闭订单",
    description: "关闭未付款订单并释放库存",
    requires: "canReadOrders",
  },
  {
    group: "订单管理",
    key: "canReviewReturns",
    label: "售后审核",
    description: "审核或驳回售后申请",
    requires: "canReadOrders",
  },
  {
    group: "订单管理",
    key: "canReceiveReturns",
    label: "退货签收",
    description: "确认收到客户退货",
    requires: "canReadOrders",
  },
  {
    group: "客户管理",
    key: "canReadCustomers",
    label: "查看客户",
    description: "查看客户档案及订单摘要",
    requires: null,
  },
  {
    group: "客户管理",
    key: "canManageCustomers",
    label: "客户账号管理",
    description: "查看联系信息、登录与在线状态，启用或禁用客户",
    requires: "canReadCustomers",
  },
  {
    group: "客户管理",
    key: "canRevokeSessions",
    label: "强制下线",
    description: "撤销客户现有登录会话",
    requires: "canReadCustomers",
  },
  {
    group: "客户管理",
    key: "canReadBehavior",
    label: "查看行为统计",
    description: "查看客户行为记录及有总览权限时的汇总",
    requires: "canReadCustomers",
  },
  {
    group: "运营配置",
    key: "canManageReviews",
    label: "评价管理",
    description: "处理违规评价、恢复展示并保留审核依据",
    requires: null,
  },
  {
    group: "运营配置",
    key: "canManageContent",
    label: "首页管理",
    description: "维护首页、导航和快捷入口",
    requires: null,
  },
  {
    group: "运营配置",
    key: "canManageVideos",
    label: "视频管理",
    description: "维护视频、封面及展示顺序",
    requires: null,
  },
  {
    group: "运营配置",
    key: "canManageLegal",
    label: "法律文档管理",
    description: "维护并发布法律文档",
    requires: null,
  },
  {
    group: "运营配置",
    key: "canManageLaunches",
    label: "首发管理",
    description: "管理首发活动（同时须有商品编辑及发布权限）",
    requires: null,
  },
  {
    group: "运营配置",
    key: "canManageFlashSales",
    label: "闪购管理",
    description: "管理闪购场次及活动价格（同时须有商品编辑及发布权限）",
    requires: null,
  },
  {
    group: "系统管理",
    key: "canManageAppearance",
    label: "商城外观管理",
    description: "修改全站外观（包括黑白模式）",
    requires: null,
  },
  {
    group: "系统管理",
    key: "canReadDiagnostics",
    label: "查看日志诊断",
    description: "查看运行日志、IP、登录身份及近期安全审计；仅授权可信岗位",
    requires: null,
  },
] as const;
export type PermissionKey = (typeof permissions)[number]["key"];
export type Permissions = Record<PermissionKey, boolean>;
export const emptyPermissions = Object.fromEntries(
  permissions.map(({ key }) => [key, false]),
) as Permissions;
export function togglePermission(old: Permissions, key: PermissionKey, checked: boolean) {
  const next = { ...old, [key]: checked };
  for (const p of permissions) {
    if (checked && p.key === key && p.requires) next[p.requires] = true;
    if (!checked && p.requires === key) next[p.key] = false;
  }
  return next;
}
export function combineRoles(roles: { grants: Record<string, boolean> }[]): Permissions {
  const result = { ...emptyPermissions };
  for (const { key } of permissions) result[key] = roles.some((role) => role.grants[key] === true);
  return result;
}
export function validGrant(g: Permissions) {
  return (
    permissions.some((p) => g[p.key]) &&
    permissions.every((p) => !g[p.key] || !p.requires || g[p.requires])
  );
}
export const permissionTemplates: Record<string, { name: string; grant: Partial<Permissions> }> = {
  catalog: {
    name: "商品运营",
    grant: {
      canReadCatalog: true,
      canEditCatalog: true,
      canManageTaxonomy: true,
      canCreateProduct: true,
      canPublish: true,
    },
  },
  orders: {
    name: "订单履约",
    grant: {
      canReadOrders: true,
      canFulfillOrders: true,
      canReceiveReturns: true,
      canReviewReturns: true,
      canCloseOrders: true,
      canShipOrders: true,
    },
  },
  content: {
    name: "内容运营",
    grant: {
      canManageContent: true,
      canManageVideos: true,
      canManageLegal: true,
      canManageLaunches: true,
      canManageFlashSales: true,
    },
  },
  customer: {
    name: "客户运营",
    grant: {
      canReadCustomers: true,
      canManageCustomers: true,
      canReadBehavior: true,
      canRevokeSessions: true,
    },
  },
  reviews: { name: "评价审核", grant: { canManageReviews: true } },
  read: {
    name: "运营只读",
    grant: { canReadOverview: true, canReadCatalog: true, canReadOrders: true },
  },
};

// Campaign grants may come from a different role than the catalog grants.
export function canManageCampaign(
  grant: Pick<Permissions, "canEditCatalog" | "canPublish">,
  campaign: boolean,
) {
  return campaign && grant.canEditCatalog && grant.canPublish;
}
