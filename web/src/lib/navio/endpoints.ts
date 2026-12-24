/**
 * Navio 全部接口的类型化封装
 *
 * 一个文件收口所有端点，好处：
 *   - 路径只在一处出现，改后端时改一处；
 *   - 请求/响应类型与 `./types.ts` 对齐，调用方不用手写泛型；
 *   - 权限差异（公开 / 需登录 / 需管理员）写在注释里，避免踩 1005。
 *
 * 权限来源：`service/router/**` 里每个 Group 绑定的中间件。
 *   - 无标注 = 公开（PublicMode 或完全匿名）
 *   - 需登录  = `LoginInterceptor`
 *   - 需管理员 = `LoginInterceptor` + `AdminInterceptor`
 */

import { navioGet, navioPost, navioRequest } from './client';
import type {
  AboutInfo,
  ContainerInfo,
  ContainerStats,
  CPUInfo,
  DiskInfo,
  Envelope,
  FileRecord,
  GalleryImage,
  ItemGroup,
  ItemGroupEditBody,
  ItemIcon,
  ItemIconEditBody,
  ListPayload,
  LoginBody,
  LoginResult,
  MemoryInfo,
  NetworkInfo,
  ProbeConfigSaveBody,
  ProbeConfigView,
  ProbeTestResult,
  SiteSetting,
  User,
  UserConfig,
} from './types';

// ── 认证 ────────────────────────────────────────────────────

export const authApi = {
  /** 登录（公开，带限流） */
  login: (body: LoginBody) =>
    navioPost<LoginResult>('/login', body, { token: null }),

  /** 登出（需登录）—— 显式传 token，避免清 token 后请求发不出去 */
  logout: (token: string | null) =>
    navioPost<void>('/logout', {}, { token, clearTokenOnAuthError: false }),

  /** 验证码图片地址（GET 返回图片，不是 JSON） */
  captchaImageUrl: (width = 120, height = 40) =>
    `${process.env.NEXT_PUBLIC_API_BASE ?? ''}/captcha/getImage/${width}/${height}?_=${Date.now()}`,

  /** 当前用户信息（需登录） */
  getInfo: () => navioPost<User>('/user/getInfo'),

  /** 更新昵称/头像（需登录） */
  updateInfo: (headImage: string, name: string) =>
    navioPost<void>('/user/updateInfo', { headImage, name }),

  /** 修改密码（需登录） */
  updatePassword: (oldPassword: string, newPassword: string) =>
    navioPost<void>('/user/updatePassword', { oldPassword, newPassword }),

  /** 公开访问模式下的登录态探测（公开） */
  getAuthInfo: () => navioPost<Record<string, unknown>>('/user/getAuthInfo'),
};

// ── 站点设置 ────────────────────────────────────────────────

export const siteApi = {
  /** 读取站点设置（公开）—— 登录页标题/favicon 依赖它 */
  get: () => navioPost<SiteSetting>('/panel/globalSetting/getSiteStting'),

  /** 保存站点设置（需管理员） */
  save: (setting: Partial<SiteSetting>) =>
    navioPost<void>('/panel/globalSetting/saveSiteStting', setting),

  /** 上传 favicon（需管理员，multipart） */
  uploadFavicon: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return navioRequest<{ url: string }>(
      '/panel/globalSetting/uploadFaviconImage',
      { method: 'POST', body: form },
    );
  },

  /** 读取自定义 JS/CSS（需管理员） */
  getCustomCode: () =>
    navioPost<{ jsContent: string; cssContent: string }>(
      '/panel/globalSetting/getCustomJsAndCssCode',
    ),

  /** 保存自定义 JS/CSS（需管理员） */
  saveCustomCode: (jsContent: string, cssContent: string) =>
    navioPost<void>('/panel/globalSetting/saveCustomJsAndCssCode', {
      jsContent,
      cssContent,
    }),
};

// ── 用户配置（面板偏好） ─────────────────────────────────────

export const userConfigApi = {
  /**
   * 读取面板配置（需登录）
   *
   * `panel` 是自由 JSON，NavDeck 的偏好（主题/壁纸/字号/widget 实例…）都存在这里。
   */
  get: () => navioPost<UserConfig>('/panel/userConfig/get'),

  /**
   * 保存面板配置（需登录）
   *
   * ⚠️ 后端是**整体覆盖**（marshal 整个 map 后落库），
   * 因此调用方必须先 `get()` 再合并，直接传局部对象会清掉其他键。
   */
  set: (panel: Record<string, unknown>, searchEngine?: Record<string, unknown>) =>
    navioPost<void>('/panel/userConfig/set', {
      panel,
      ...(searchEngine ? { searchEngine } : {}),
    }),
};

// ── 分组 ────────────────────────────────────────────────────

export const groupsApi = {
  /**
   * 分组列表（公开，公开模式下会过滤 `publicVisitHide`）
   *
   * ⚠️ 副作用：若当前账号一个分组都没有，会自动创建一个 "APP" 分组
   * 并把所有未分组图标归入其中（公开访客模式下不写库）。
   */
  list: () => navioPost<ListPayload<ItemGroup>>('/panel/itemIconGroup/getList'),

  /** 新建/更新分组（需登录；id 缺省即新建） */
  edit: (body: ItemGroupEditBody) =>
    navioPost<ItemGroup>('/panel/itemIconGroup/edit', body),

  /** 删除分组（需登录）—— 组内卡片会一并删除；不允许删掉最后一个分组 */
  deletes: (ids: number[]) =>
    navioPost<void>('/panel/itemIconGroup/deletes', { ids }),

  /** 分组排序（需登录） */
  saveSort: (sortItems: { id: number; sort: number }[]) =>
    navioPost<void>('/panel/itemIconGroup/saveSort', { sortItems }),
};

// ── 卡片 ────────────────────────────────────────────────────

/** `getListAllGroup` 的列表项：分组 + 组内卡片 */
export interface GroupWithItems extends ItemGroup {
  itemInfos: ItemIcon[] | null;
}

export const cardsApi = {
  /**
   * 一次性取「所有分组 + 组内所有卡片」（需登录）
   *
   * 首页用它替代「先取分组再逐个取卡片」的 N+1 请求。
   * 空分组的 `itemInfos` 为 null（与商业版一致）。
   */
  listAllGroup: () =>
    navioPost<ListPayload<GroupWithItems>>('/panel/itemIcon/getListAllGroup'),

  /** 按分组取卡片（公开） */
  listByGroupId: (itemIconGroupId: number) =>
    navioPost<ListPayload<ItemIcon>>('/panel/itemIcon/getListByGroupId', {
      itemIconGroupId,
    }),

  /** 新建/更新卡片（需登录；id 缺省即新建） */
  edit: (body: ItemIconEditBody) =>
    navioPost<ItemIcon>('/panel/itemIcon/edit', body),

  /** 批量新建卡片（需登录；body 是数组，且每项必须有分组） */
  addMultiple: (items: ItemIconEditBody[]) =>
    navioPost<ItemIcon[]>('/panel/itemIcon/addMultiple', items),

  /** 删除卡片（需登录） */
  deletes: (ids: number[]) =>
    navioPost<void>('/panel/itemIcon/deletes', { ids }),

  /** 卡片排序（需登录；带 itemIconGroupId 表示整组重排） */
  saveSort: (sortItems: { id: number; sort: number }[], itemIconGroupId: number) =>
    navioPost<void>('/panel/itemIcon/saveSort', { sortItems, itemIconGroupId }),

  /** 抓取站点 favicon（需登录） */
  getSiteFavicon: (url: string) =>
    navioPost<{ iconUrl: string }>('/panel/itemIcon/getSiteFavicon', { url }),

  /** 抓取站点候选 favicon 列表（需登录） */
  getSiteFaviconList: (url: string) =>
    navioPost<ListPayload<string>>('/panel/itemIcon/getSiteFaviconList', { url }),

  /** 下载 favicon 到本地（需登录） */
  downloadFavicon: (url: string) =>
    navioPost<{ iconUrl: string }>('/panel/itemIcon/downloadFavicon', { url }),

  /** 图片代理（GET，绕过跨域/防盗链） */
  imageProxyUrl: (url: string) =>
    `${process.env.NEXT_PUBLIC_API_BASE ?? ''}/panel/itemIcon/imageProxy?url=${encodeURIComponent(url)}`,
};

// ── 系统监控 ────────────────────────────────────────────────

export const monitorApi = {
  /** CPU（公开） */
  cpu: () => navioPost<CPUInfo>('/system/monitor/getCpuState'),

  /** 内存（公开） */
  memory: () => navioPost<MemoryInfo>('/system/monitor/getMemonyState'),

  /** 网络累计流量（公开） */
  network: () => navioPost<NetworkInfo>('/system/monitor/getNetworkState'),

  /** 按路径取磁盘（公开） */
  diskByPath: (path: string) =>
    navioPost<DiskInfo>('/system/monitor/getDiskStateByPath', { path }),

  /** 磁盘挂载点列表（需登录） */
  diskMountpoints: () =>
    navioPost<ListPayload<string>>('/system/monitor/getDiskMountpoints'),
};

// ── Docker ─────────────────────────────────────────────────

export const dockerApi = {
  /** 容器列表（需管理员） */
  list: () =>
    navioPost<ListPayload<ContainerInfo>>('/docker/container/getList'),

  /** 批量容器资源统计（公开） */
  stats: () =>
    navioPost<Record<string, ContainerStats>>(
      '/docker/container/getContainersStats',
    ),

  /** 容器状态（公开） */
  status: () =>
    navioPost<Record<string, string>>('/docker/container/getContainerStatus'),

  /** 启动/停止容器（需管理员） */
  execSwitchAction: (id: string, action: boolean) =>
    navioPost<void>('/docker/container/execSwitchActionByContainerID', {
      id,
      action,
    }),

  /** 重启容器（需管理员） */
  restart: (id: string) =>
    navioPost<void>('/docker/container/restartContainer', { id }),

  /** 按容器名取 id（需管理员） */
  idByName: (name: string) =>
    navioPost<string>('/docker/container/getContainerIDByName', { name }),
};

// ── 网络探针 ────────────────────────────────────────────────

export const probeApi = {
  /** 读取探针配置（需管理员；DNS Token 不回传） */
  get: () => navioGet<ProbeConfigView>('/panel/network/probe'),

  /** 保存探针配置（需管理员；dnsToken 留空表示保留原值） */
  save: (body: ProbeConfigSaveBody) =>
    navioPost<void>('/panel/network/probe', body),

  /** 测试探针（需管理员）—— 会触发证书签发/加载 */
  test: () => navioPost<ProbeTestResult>('/panel/network/probe/test'),
};

// ── 文件 / 图库 ──────────────────────────────────────────────

export const filesApi = {
  /** 上传文件（需登录，multipart） */
  uploadFile: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return navioRequest<FileRecord>('/file/uploadFile', {
      method: 'POST',
      body: form,
    });
  },

  /** 上传图片（需登录，multipart） */
  uploadImg: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return navioRequest<FileRecord>('/file/uploadImg', {
      method: 'POST',
      body: form,
    });
  },

  /** 文件列表（需登录） */
  list: () =>
    navioPost<ListPayload<FileRecord>>('/file/getList'),

  /** 删除文件（需登录） */
  deletes: (ids: number[]) => navioPost<void>('/file/deletes', { ids }),
};

export const galleryApi = {
  /** 当前用户的图库（需登录） */
  listUserImages: () =>
    navioPost<ListPayload<GalleryImage>>('/panel/gallery/getUserImagesList'),

  /** 公开图库（需登录） */
  listPublic: () =>
    navioPost<ListPayload<GalleryImage>>(
      '/panel/publicGallery/getImagesList',
    ),

  /** 上传到公开图库（需管理员，multipart） */
  uploadPublic: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return navioRequest<GalleryImage>('/panel/publicGallery/uploadImg', {
      method: 'POST',
      body: form,
    });
  },

  /** 删除公开图库图片（需管理员） */
  deletesPublic: (ids: number[]) =>
    navioPost<void>('/panel/publicGallery/deletes', { ids }),
};

// ── 用户管理 ────────────────────────────────────────────────

export const usersApi = {
  /** 用户列表（需管理员） */
  list: () => navioPost<ListPayload<User>>('/panel/users/getList'),

  /** 新建用户（需管理员） */
  create: (body: Partial<User> & { password: string }) =>
    navioPost<User>('/panel/users/create', body),

  /** 更新用户（需管理员） */
  update: (body: Partial<User>) => navioPost<User>('/panel/users/update', body),

  /** 删除用户（需管理员） */
  deletes: (ids: number[]) => navioPost<void>('/panel/users/deletes', { ids }),

  /** 公开访问用户（需管理员） */
  getPublicVisitUser: () =>
    navioPost<Record<string, unknown>>(
      '/panel/users/getPublicVisitUser',
    ),

  /** 设置公开访问用户（需管理员） */
  setPublicVisitUser: (userId: number) =>
    navioPost<void>('/panel/users/setPublicVisitUser', { userId }),
};

// ── 备份 / 恢复 ──────────────────────────────────────────────

export const backupApi = {
  /** 触发备份（需管理员） */
  backup: () => navioPost<{ file: string }>('/panel/backup/backup'),

  /** 恢复（需管理员） */
  recovery: (file: string) =>
    navioPost<void>('/panel/backup/recovery', { file }),

  /** 上传备份 zip（需管理员，multipart） */
  uploadZip: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return navioRequest<{ file: string }>('/panel/backup/uploadZipFile', {
      method: 'POST',
      body: form,
    });
  },

  /** 下载备份 zip 的地址（GET，浏览器直接跳转） */
  downloadUrl: (file: string) =>
    `${process.env.NEXT_PUBLIC_API_BASE ?? ''}/panel/backup/downloadBackupZIPFile?file=${encodeURIComponent(file)}`,
};

// ── 系统信息 / 版本 ──────────────────────────────────────────

export const aboutApi = {
  /** 关于信息（公开） */
  get: () => navioPost<AboutInfo>('/about'),

  /** 检查新版本（需登录） */
  checkNewVersion: () =>
    navioPost<Record<string, unknown>>('/about/version/checkNewVersion'),

  /** 运行信息（需登录） */
  runningInfo: () =>
    navioPost<Record<string, unknown>>('/about/version/runningInfo'),

  /** 是否自动检查更新（需登录） */
  getAutoCheck: () =>
    navioPost<{ enable: boolean }>('/about/version/getAutoCheckNewVersion'),

  /** 设置自动检查更新（需登录） */
  setAutoCheck: (enable: boolean) =>
    navioPost<void>('/about/version/setAutoCheckNewVersion', { enable }),
};

// ── 开放 API Token ──────────────────────────────────────────

export const openApiTokenApi = {
  /** 刷新 Token（需登录） */
  refresh: () => navioPost<{ token: string }>('/openApi/refreshToken'),

  /** 删除 Token（需登录） */
  delete: () => navioPost<void>('/openApi/deleteToken'),

  /** Token 状态（需登录） */
  status: () =>
    navioPost<Record<string, unknown>>('/openApi/getTokenStatusInfo'),
};

// ── 公告 ────────────────────────────────────────────────────

export const noticeApi = {
  /** 按展示类型取公告（公开） */
  listByDisplayType: (displayType: number) =>
    navioPost<ListPayload<Record<string, unknown>>>(
      '/notice/getListByDisplayType',
      { displayType },
    ),
};

export type { Envelope };
