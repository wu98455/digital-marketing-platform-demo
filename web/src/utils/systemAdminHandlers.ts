import {
  appendAudit,
  countUsersByRole,
  deleteMenuNode,
  collectOrgSubtreeKeys,
  checkOrgNodeDeletable,
  deleteOrgNode,
  deleteOrgPerson as removeOrgPerson,
  filterOrgTree,
  findUserByUsername,
  getApproverOptionsForCreator,
  getAuditLogs,
  getOrgCompanyId,
  getOrgKeysForActor,
  getOrgPersons,
  getOrgTreeForActor,
  getUsersForActor,
  isSuperAdmin,
  getEffectiveMenuTree,
  getMenuTreeForAdmin,
  getRoles,
  getUsers,
  pageSlice,
  resetMenusToDefault,
  saveRoles,
  saveUsers,
  saveOrgPersons,
  upsertMenuNode,
  upsertOrgNode,
  upsertOrgPerson as saveOrgPerson,
  type OrgPerson,
  type RoleId,
  type SystemRole,
  type SystemUser,
} from './systemAdminStore';
import { userKeywordMatched } from './userDisplay';

type Ctx = {
  params?: Record<string, any>;
  pathParams?: Record<string, string>;
  data?: any;
};

function slugifyRoleId(name: string) {
  const base = String(name)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9\u4e00-\u9fa5_-]/gi, '')
    .slice(0, 24);
  return `${base || 'role'}-${Date.now().toString(36).slice(-4)}`;
}

type ActorMeta = { actor: string; access?: string };

function getActorMeta(ctx: Ctx): ActorMeta {
  const source = (ctx.data || ctx.params || {}) as Record<string, any>;
  return { actor: String(source.actor || source.currentUser || 'demo'), access: source.actorAccess || source.access };
}

function canAccessCompany(meta: ActorMeta, companyId?: string) {
  if (isSuperAdmin({ username: meta.actor, access: meta.access })) return true;
  return !!companyId && getUsersForActor(meta.actor, meta.access).some((u) => u.companyId === companyId);
}

export const systemAdminHandlers = {
  listUsers({ params = {} }: Ctx) {
    const meta = getActorMeta({ params });
    const requestedCompanyId = params.companyId ? String(params.companyId) : undefined;
    let list = getUsersForActor(meta.actor, meta.access, requestedCompanyId);
    if (params.systemLevel === '1' || params.systemLevel === 1 || params.systemLevel === true) {
      list = list.filter((u) => !u.companyId);
    }
    const { keyword, status, roleId, current = 1, pageSize = 10 } = params;
    if (keyword) {
      list = list.filter(
        (u) => u.username.includes(String(keyword)) || u.name.includes(String(keyword)),
      );
    }
    if (status && status !== '全部') list = list.filter((u) => u.status === status);
    if (roleId && roleId !== '全部') list = list.filter((u) => u.roleId === roleId);
    return pageSlice(list, current, pageSize);
  },

  createUser({ data }: Ctx) {
    const body = (data || {}) as Partial<SystemUser> & { actor?: string; actorAccess?: string };
    const meta = getActorMeta({ data: body });
    if (!body.username || !body.name) return { success: false, errorMessage: '请填写账号与姓名' };
    if (findUserByUsername(String(body.username))) {
      return { success: false, errorMessage: '账号已存在' };
    }
    const companyId = body.companyId ? String(body.companyId) : undefined;
    if (!isSuperAdmin({ username: meta.actor, access: meta.access }) && !canAccessCompany(meta, companyId)) {
      return { success: false, errorMessage: '只能管理当前公司账号' };
    }
    if (body.departmentId && getOrgCompanyId(String(body.departmentId)) !== companyId) {
      return { success: false, errorMessage: '所属部门不属于目标公司' };
    }
    const approverIds = Array.isArray(body.approverIds) ? body.approverIds.map(String) : [];
    const user: SystemUser = {
      id: `u-${Date.now()}`,
      username: String(body.username),
      name: String(body.name),
      password: String(body.password || '123456'),
      companyId,
      departmentId: body.departmentId ? String(body.departmentId) : undefined,
      status: body.status === '停用' ? '停用' : '启用',
      roleId: (body.roleId as RoleId) || 'customer_dept',
      approverIds: getUsersForActor(meta.actor, meta.access, companyId)
        .filter((u) => u.status === '启用' && (companyId ? u.companyId === companyId : !u.companyId) && approverIds.includes(u.username))
        .map((u) => u.username),
      allowSelfApprove: !!body.allowSelfApprove,
    };
    saveUsers([user, ...getUsers()]);
    appendAudit(meta.actor, '新建用户', user.username);
    return { success: true, data: user };
  },

  updateUser({ pathParams = {}, data }: Ctx) {
    const id = pathParams.id;
    const body = (data || {}) as Partial<SystemUser> & { actor?: string; actorAccess?: string };
    const meta = getActorMeta({ data: body });
    const list = getUsers();
    const idx = list.findIndex((u) => u.id === id);
    if (idx < 0) return { success: false, errorMessage: '用户不存在' };
    const prev = list[idx];
    if (!isSuperAdmin({ username: meta.actor, access: meta.access }) && !canAccessCompany(meta, prev.companyId)) {
      return { success: false, errorMessage: '只能管理当前公司账号' };
    }
    const companyId = body.companyId === undefined ? prev.companyId : String(body.companyId || '') || undefined;
    if (!isSuperAdmin({ username: meta.actor, access: meta.access }) && companyId !== prev.companyId) {
      return { success: false, errorMessage: '不能将账号移出当前公司' };
    }
    if (body.departmentId && getOrgCompanyId(String(body.departmentId)) !== companyId) {
      return { success: false, errorMessage: '所属部门不属于目标公司' };
    }
    const requestedApprovers = Array.isArray(body.approverIds) ? body.approverIds.map(String) : prev.approverIds;
    const allowSelfApprove =
      typeof body.allowSelfApprove === 'boolean' ? body.allowSelfApprove : prev.allowSelfApprove;
    const next: SystemUser = {
      ...prev,
      companyId,
      departmentId: body.departmentId === undefined ? prev.departmentId : String(body.departmentId || '') || undefined,
      name: body.name ?? prev.name,
      status: body.status === '停用' || body.status === '启用' ? body.status : prev.status,
      roleId: (body.roleId as RoleId) || prev.roleId,
      approverIds: getUsersForActor(meta.actor, meta.access, companyId)
        .filter(
          (u) =>
            u.status === '启用' &&
            (companyId ? u.companyId === companyId : !u.companyId) &&
            requestedApprovers.includes(u.username) &&
            (allowSelfApprove || u.username !== prev.username),
        )
        .map((u) => u.username),
      allowSelfApprove,
      password: body.password ? String(body.password) : prev.password,
    };
    const copy = [...list];
    copy[idx] = next;
    saveUsers(copy);
    appendAudit(meta.actor, '编辑用户', next.username);
    return { success: true, data: next };
  },

  resetPassword({ pathParams = {}, data }: Ctx) {
    const id = pathParams.id;
    const body = (data || {}) as { password?: string; actor?: string; actorAccess?: string };
    const meta = getActorMeta({ data: body });
    const list = getUsers();
    const idx = list.findIndex((u) => u.id === id);
    if (idx < 0) return { success: false, errorMessage: '用户不存在' };
    if (!isSuperAdmin({ username: meta.actor, access: meta.access }) && !canAccessCompany(meta, list[idx].companyId)) {
      return { success: false, errorMessage: '只能管理当前公司账号' };
    }
    const copy = [...list];
    copy[idx] = { ...copy[idx], password: body.password || '123456' };
    saveUsers(copy);
    appendAudit(body.actor || 'system', '重置密码', copy[idx].username);
    return { success: true, data: { id, username: copy[idx].username } };
  },

  deleteUser({ pathParams = {}, data }: Ctx) {
    const id = String(pathParams.id || '');
    const body = (data || {}) as { actor?: string; actorAccess?: string };
    const meta = getActorMeta({ data: body });
    const list = getUsers();
    const user = list.find((u) => u.id === id);
    if (!user) return { success: false, errorMessage: '用户不存在' };
    if (!isSuperAdmin({ username: meta.actor, access: meta.access }) && !canAccessCompany(meta, user.companyId)) {
      return { success: false, errorMessage: '只能管理当前公司账号' };
    }
    if (!user.companyId || user.username === 'admin') {
      return { success: false, errorMessage: '系统级账号不可删除，可改为停用' };
    }
    if (body.actor && user.username === body.actor) {
      return { success: false, errorMessage: '不能删除当前登录账号' };
    }
    saveUsers(list.filter((u) => u.id !== id));
    appendAudit(meta.actor, '删除用户', user.username);
    return { success: true };
  },

  approverOptions({ pathParams = {}, params = {} }: Ctx) {
    const username = String(pathParams.username || '');
    const meta = getActorMeta({ params: { ...params, actor: params.actor || username } });
    const user = findUserByUsername(username) || getUsers().find((u) => u.name === username);
    if (!user) return { success: false, errorMessage: '用户不存在' };
    if (!isSuperAdmin({ username: meta.actor, access: meta.access }) && !canAccessCompany(meta, user.companyId)) {
      return { success: false, errorMessage: '只能查看当前公司账号' };
    }
    const approvers = getApproverOptionsForCreator(user.username, user.companyId);
    return {
      success: true,
      data: {
        username: user.username,
        allowSelfApprove: !!user.allowSelfApprove,
        approvers,
        options: approvers.map((uname) => ({
          username: uname,
          name:
            getOrgPersons().find((p) => p.username === uname)?.name ||
            findUserByUsername(uname)?.name ||
            uname,
        })),
      },
    };
  },

  listRoles(ctx: Ctx = {}) {
    const params = ctx.params || {};
    let list = [...getRoles()];
    const { keyword, name, center, current = 1, pageSize = 10 } = params || {};
    const kw = String(keyword || name || '').trim();
    if (kw) {
      list = list.filter((r) => r.name.includes(kw) || (r.description || '').includes(kw));
    }
    if (center && center !== '全部') {
      list = list.filter((r) => (r.centers || []).includes(String(center)));
    }
    return pageSlice(list, current, pageSize);
  },

  createRole({ data }: Ctx) {
    const body = (data || {}) as Partial<SystemRole> & { actor?: string };
    if (!body.name) return { success: false, errorMessage: '请填写角色名称' };
    const id = body.id ? String(body.id) : slugifyRoleId(String(body.name));
    if (getRoles().some((r) => r.id === id)) {
      return { success: false, errorMessage: '角色 ID 已存在' };
    }
    const role: SystemRole = {
      id,
      name: String(body.name),
      description: String(body.description || ''),
      menus: Array.isArray(body.menus) ? body.menus.map(String) : [],
      operations: Array.isArray(body.operations) ? (body.operations as any) : [],
      centers: Array.isArray(body.centers) ? (body.centers as any) : [],
    };
    saveRoles([...getRoles(), role]);
    appendAudit(body.actor || 'system', '新建角色', role.name);
    return { success: true, data: role };
  },

  updateRole({ pathParams = {}, data }: Ctx) {
    const id = pathParams.id as RoleId;
    const body = (data || {}) as Partial<SystemRole> & { actor?: string };
    const list = getRoles();
    const idx = list.findIndex((r) => r.id === id);
    if (idx < 0) return { success: false, errorMessage: '角色不存在' };
    const next: SystemRole = {
      ...list[idx],
      name: body.name ?? list[idx].name,
      description: body.description ?? list[idx].description,
      menus: Array.isArray(body.menus) ? body.menus.map(String) : list[idx].menus,
      operations: Array.isArray(body.operations)
        ? (body.operations as any)
        : list[idx].operations,
      centers: Array.isArray(body.centers) ? (body.centers as any) : list[idx].centers,
    };
    const copy = [...list];
    copy[idx] = next;
    saveRoles(copy);
    appendAudit(body.actor || 'system', '编辑角色', next.name);
    return { success: true, data: next };
  },

  deleteRole({ pathParams = {}, data }: Ctx) {
    const id = pathParams.id as RoleId;
    const body = (data || {}) as { actor?: string };
    const list = getRoles();
    const role = list.find((r) => r.id === id);
    if (!role) return { success: false, errorMessage: '角色不存在' };
    if (['admin', 'customer_dept', 'ops_dept', 'college'].includes(String(id))) {
      return { success: false, errorMessage: '内置角色不可删除，可复制后调整' };
    }
    const used = countUsersByRole(id);
    if (used > 0) {
      return { success: false, errorMessage: `仍有 ${used} 个用户绑定该角色，请先调整用户角色` };
    }
    saveRoles(list.filter((r) => r.id !== id));
    appendAudit(body.actor || 'system', '删除角色', role.name);
    return { success: true };
  },

  copyRole({ pathParams = {}, data }: Ctx) {
    const id = pathParams.id as RoleId;
    const body = (data || {}) as { actor?: string; name?: string };
    const src = getRoles().find((r) => r.id === id);
    if (!src) return { success: false, errorMessage: '角色不存在' };
    const name = String(body.name || `${src.name}（副本）`).trim();
    if (!name) return { success: false, errorMessage: '请填写角色名称' };
    if (getRoles().some((r) => r.name === name)) {
      return { success: false, errorMessage: '角色名称已存在' };
    }
    const newId = slugifyRoleId(name);
    const role: SystemRole = {
      id: newId,
      name,
      description: src.description,
      menus: [...(src.menus || [])],
      operations: [...(src.operations || [])],
      centers: [...(src.centers || [])],
    };
    saveRoles([...getRoles(), role]);
    appendAudit(body.actor || 'system', '复制角色', `${src.name} → ${name}`);
    return { success: true, data: role };
  },

  getMenus() {
    return {
      success: true,
      data: {
        tree: getMenuTreeForAdmin(),
        effective: getEffectiveMenuTree(),
      },
    };
  },

  createMenu({ data }: Ctx) {
    const body = (data || {}) as {
      parentKey?: string | null;
      name?: string;
      path?: string;
      icon?: string;
      order?: number;
      hideInMenu?: boolean;
      actor?: string;
    };
    if (!body.name) return { success: false, errorMessage: '请填写菜单名称' };
    const res = upsertMenuNode({
      parentKey: body.parentKey || null,
      name: body.name,
      path: body.path,
      icon: body.icon,
      order: body.order,
      hideInMenu: body.hideInMenu,
    });
    if (!res.success) return res;
    appendAudit(body.actor || 'system', '新增菜单', body.name);
    return { success: true, data: { tree: res.tree } };
  },

  updateMenu({ pathParams = {}, data }: Ctx) {
    const key = pathParams.key;
    const body = (data || {}) as {
      name?: string;
      path?: string;
      icon?: string;
      order?: number;
      hideInMenu?: boolean;
      actor?: string;
    };
    if (!key) return { success: false, errorMessage: '缺少菜单 key' };
    if (!body.name) return { success: false, errorMessage: '请填写菜单名称' };
    const res = upsertMenuNode({
      key,
      name: body.name,
      path: body.path,
      icon: body.icon,
      order: body.order,
      hideInMenu: body.hideInMenu,
    });
    if (!res.success) return res;
    appendAudit(body.actor || 'system', '编辑菜单', body.name);
    return { success: true, data: { tree: res.tree } };
  },

  deleteMenu({ pathParams = {}, data }: Ctx) {
    const key = pathParams.key;
    const body = (data || {}) as { actor?: string };
    if (!key) return { success: false, errorMessage: '缺少菜单 key' };
    const res = deleteMenuNode(key);
    if (!res.success) return res;
    appendAudit(body.actor || 'system', '删除菜单', key);
    return { success: true, data: { tree: res.tree } };
  },

  resetMenus({ data }: Ctx) {
    const body = (data || {}) as { actor?: string };
    resetMenusToDefault();
    appendAudit(body.actor || 'system', '重置菜单默认');
    return {
      success: true,
      data: {
        tree: getMenuTreeForAdmin(),
        effective: getEffectiveMenuTree(),
      },
    };
  },

  listAudit({ params = {} }: Ctx) {
    let list = [...getAuditLogs()];
    const { keyword, actor, action, atRange, current = 1, pageSize = 10 } = params;
    if (keyword) {
      list = list.filter(
        (l) => l.action.includes(String(keyword)) || (l.detail || '').includes(String(keyword)),
      );
    }
    if (actor) list = list.filter((l) => userKeywordMatched(l.actor, String(actor)));
    if (action) list = list.filter((l) => l.action.includes(String(action)));
    if (atRange) {
      const range = String(atRange).split(',');
      if (range.length === 2) {
        const [from, to] = range;
        list = list.filter((l) => {
          const d = (l.at || '').slice(0, 10);
          return d >= from && d <= to;
        });
      }
    }
    return pageSlice(list, current, pageSize);
  },

  getOrgTree({ params = {} }: Ctx) {
    const meta = getActorMeta({ params });
    const keyword = String(params.keyword || '');
    const tree = filterOrgTree(getOrgTreeForActor(meta.actor, meta.access), keyword);
    return { success: true, data: { tree } };
  },

  upsertOrg({ data }: Ctx) {
    const body = (data || {}) as {
      key?: string;
      parentKey?: string | null;
      title?: string;
      type?: '组织' | '部门';
      actor?: string;
      actorAccess?: string;
    };
    const meta = getActorMeta({ data: body });
    const superAdmin = isSuperAdmin({ username: meta.actor, access: meta.access });
    const visibleKeys = getOrgKeysForActor(meta.actor, meta.access);
    if (
      !superAdmin &&
      body.type !== '部门' &&
      !(body.key && getOrgCompanyId(body.key) === body.key)
    ) {
      return { success: false, errorMessage: '公司管理员只能维护本公司的公司与部门' };
    }
    if (body.key && !visibleKeys.has(body.key)) {
      return { success: false, errorMessage: '不能管理其他公司的组织' };
    }
    if (!body.key && (!body.parentKey || !visibleKeys.has(body.parentKey))) {
      return { success: false, errorMessage: '只能在当前公司下新增部门' };
    }
    const res = upsertOrgNode({
      key: body.key,
      parentKey: body.parentKey,
      title: String(body.title || ''),
      type: body.type === '部门' ? '部门' : '组织',
    });
    if (!res.success) return res;
    appendAudit(meta.actor, body.key ? '编辑组织' : '新增组织', body.title);
    return { success: true, data: { tree: getOrgTreeForActor(meta.actor, meta.access) } };
  },

  checkDeleteOrg({ pathParams = {}, params = {} }: Ctx) {
    const key = String(pathParams.key || '');
    const meta = getActorMeta({ params });
    if (!getOrgKeysForActor(meta.actor, meta.access).has(key)) {
      return { success: true, data: { canDelete: false, reason: '不能管理其他公司的组织' } };
    }
    const res = checkOrgNodeDeletable(key);
    return { success: true, data: res };
  },

  deleteOrg({ pathParams = {}, data }: Ctx) {
    const key = String(pathParams.key || '');
    const body = (data || {}) as { actor?: string; actorAccess?: string };
    const meta = getActorMeta({ data: body });
    if (!getOrgKeysForActor(meta.actor, meta.access).has(key)) {
      return { success: false, errorMessage: '不能管理其他公司的组织' };
    }
    const res = deleteOrgNode(key);
    if (!res.success) return res;
    appendAudit(meta.actor, '删除组织', key);
    return { success: true, data: { tree: getOrgTreeForActor(meta.actor, meta.access) } };
  },

  listOrgPersons({ params = {} }: Ctx) {
    const meta = getActorMeta({ params });
    const orgKey = String(params.orgKey || '');
    const visibleKeys = getOrgKeysForActor(meta.actor, meta.access);
    let list = getOrgPersons().filter((p) => visibleKeys.has(p.orgKey));
    if (orgKey) {
      const keys = new Set(collectOrgSubtreeKeys(orgKey));
      list = list.filter((p) => keys.has(p.orgKey));
    }
    list = list.map((person) => {
      const user = person.userId ? getUsers().find((u) => u.id === person.userId) : findUserByUsername(person.username || '');
      return user
        ? { ...person, userId: user.id, username: user.username, companyId: user.companyId, roleId: user.roleId, approverIds: user.approverIds, allowSelfApprove: user.allowSelfApprove, accountStatus: user.status, status: user.status === '启用' ? '在职' : '离职' }
        : person;
    });
    const { keyword, name, phone, status, current = 1, pageSize = 10 } = params;
    const kw = String(keyword || name || '').trim();
    if (kw) {
      list = list.filter((p) => p.name.includes(kw) || p.phone.includes(kw));
    }
    if (phone) {
      list = list.filter((p) => p.phone.includes(String(phone)));
    }
    if (status && status !== '全部') {
      list = list.filter((p) => p.status === status);
    }
    return pageSlice(list, current, pageSize);
  },

  upsertOrgPerson({ data, pathParams = {} }: Ctx) {
    const body = (data || {}) as Partial<OrgPerson> & Omit<Partial<SystemUser>, 'status'> & {
      id?: string;
      status?: '在职' | '离职';
      accountStatus?: '启用' | '停用';
      actor?: string;
      actorAccess?: string;
    };
    const meta = getActorMeta({ data: body });
    const id = String(body.id || pathParams.id || '');
    const orgKey = String(body.orgKey || '').trim();
    const visibleKeys = getOrgKeysForActor(meta.actor, meta.access);
    if (!orgKey || !visibleKeys.has(orgKey)) {
      return { success: false, errorMessage: '只能管理当前公司组织下的人员' };
    }
    const companyId = orgKey === 'system-level' ? undefined : getOrgCompanyId(orgKey);
    const currentPerson = id ? getOrgPersons().find((p) => p.id === id) : undefined;
    const currentUser = currentPerson?.userId
      ? getUsers().find((u) => u.id === currentPerson.userId)
      : findUserByUsername(currentPerson?.username || '');
    let userId = currentUser?.id;
    let username = currentUser?.username;
    if (body.username || currentUser) {
      const userPayload = {
        username: String(body.username || username || ''),
        name: String(body.name || ''),
        password: body.password,
        companyId,
        departmentId: orgKey,
        roleId: body.roleId,
        allowSelfApprove: body.allowSelfApprove,
        status: body.accountStatus === '停用' || body.status === '离职' ? '停用' : '启用',
        actor: meta.actor,
        actorAccess: meta.access,
      } as any;
      const userRes = currentUser
        ? systemAdminHandlers.updateUser({ pathParams: { id: currentUser.id }, data: userPayload })
        : systemAdminHandlers.createUser({ data: userPayload });
      if (userRes?.success === false) return userRes;
      const savedUser = userRes.data as SystemUser;
      userId = savedUser.id;
      username = savedUser.username;
    }
    const res = saveOrgPerson({
      id: id || undefined,
      orgKey,
      name: String(body.name || currentUser?.name || ''),
      phone: String(body.phone || ''),
      role: String(body.role || ''),
      status: body.status === '离职' ? '离职' : '在职',
    });
    if (!res.success) return res;
    const list = getOrgPersons().map((person) =>
      person.id === (id || getOrgPersons()[0]?.id) && (userId || username)
        ? {
            ...person,
            userId,
            username,
            roleId: body.roleId || currentUser?.roleId,
            allowSelfApprove:
              typeof body.allowSelfApprove === 'boolean'
                ? body.allowSelfApprove
                : currentUser?.allowSelfApprove,
          }
        : person,
    );
    saveOrgPersons(list);
    appendAudit(meta.actor, id ? '编辑组织人员' : '新增组织人员', body.name);
    return { success: true };
  },

  deleteOrgPerson({ pathParams = {}, data }: Ctx) {
    const id = String(pathParams.id || '');
    const body = (data || {}) as { actor?: string; actorAccess?: string };
    const meta = getActorMeta({ data: body });
    const person = getOrgPersons().find((p) => p.id === id);
    if (!person || !getOrgKeysForActor(meta.actor, meta.access).has(person.orgKey)) {
      return { success: false, errorMessage: '不能删除其他公司的人员' };
    }
    const linkedUser = person.userId
      ? getUsers().find((u) => u.id === person.userId)
      : findUserByUsername(person.username || '');
    if (linkedUser) {
      const userRes = systemAdminHandlers.deleteUser({
        pathParams: { id: linkedUser.id },
        data: { actor: meta.actor, actorAccess: meta.access },
      });
      if (userRes?.success === false) return userRes;
    }
    const res = removeOrgPerson(id);
    if (!res.success) return res;
    appendAudit(meta.actor, '删除组织人员', id);
    return { success: true };
  },
};
