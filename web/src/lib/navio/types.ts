/**
 * Navio 后端 DTO 类型
 *
 * 全部来自 Go 侧的 json tag（`service/api/api_v1/common/apiData/**`、
 * `service/models/**`、`service/lib/monitor/**`），字段名与后端严格一致。
 *
 * 与 NavDeck 自己的 `@/types` 的区别：
 *   - 这里是**后端原样**，字段命名是 Navio 的历史风格（`title`/`sort`/`lanUrl`…）；
 *   - `@/types` 是 NavDeck 的**前端模型**（`name`/`order`/`internalUrl`…）；
 *   - 两者之间的翻译在 `./adapt.ts`，不要混用。
 */

/** 统一响应包装（`apiReturn.ApiReturn`） */
export interface Envelope<T> {
  code: number;
  msg: string;
  data?: T;
}

/**
 * 常用业务码（`apiReturn/ErrorCode.go`）
 *
 * 只列前端需要分支处理的那几个，其余按 msg 直接展示。
 */
export const CODE_CAPTCHA_ERROR = 1002;
export const CODE_INCORRECT_CREDENTIALS = 1003;
export const CODE_ACCOUNT_DISABLED = 1004;
export const CODE_NO_PERMISSION_VIEW = 1005;
export const CODE_OLD_PASSWORD_ERROR = 1007;
export const CODE_DATABASE_ERROR = 1200;
export const CODE_KEEP_AT_LEAST_ONE = 1201;
export const CODE_NO_DATA_RECORD = 1202;
export const CODE_UPLOAD_FAILED = 1300;
export const CODE_PARAM_FORMAT_ERROR = 1400;

/** 列表响应（`apiReturn.SuccessListData`） */
export interface ListPayload<T> {
  list: T[];
  count: number;
}

// ── 卡片 / 图标 ──────────────────────────────────────────────

/** 图标渲染类型（`datatype.ItemIconItemType*`） */
export const ICON_TYPE_TEXT = 1;
export const ICON_TYPE_IMAGE_URL = 2;
export const ICON_TYPE_ICON_ONLINE = 3;

/** 卡片图标（`datatype.ItemIconIconInfo`） */
export interface ItemIconIconInfo {
  /** 1=文字 2=图片URL 3=在线图标（iconify 名） */
  itemType: number;
  src: string;
  text: string;
  backgroundColor: string;
}

/**
 * 卡片打开方式（`ItemIcon.openMethod`）
 *
 * 取值以 Vue 端 `NormalCard.vue#openPage` 的 switch 为准（那才是运行时真相），
 * Go 结构体注释里的顺序与实际不符，不要照抄注释。
 */
export const OPEN_METHOD_CURRENT_TAB = 1;
export const OPEN_METHOD_NEW_TAB = 2;
export const OPEN_METHOD_IFRAME = 3;

/**
 * 卡片类型（`ItemIcon.cardType`，对应 `enums/panel` 的 `PanelCardType`）
 */
export const CARD_TYPE_NORMAL = 1;
export const CARD_TYPE_DOCKER = 2;
export const CARD_TYPE_BUILTIN_APP = 3;
export const CARD_TYPE_ICON_CARD = 4;

/**
 * 卡片（`models.ItemIcon` / `panelApiStructs.ItemInfo`）
 *
 * 注意 `expandParam` 在 model 里是 string（JSON 文本），
 * 但在 `ItemInfo` 里被声明成 `map[string]any`。读取时按对象处理，写入时
 * 后端能接受对象（Go 的 encoding/json 会反序列化到 map）。
 */
export interface ItemIcon {
  id: number;
  cardType: number;
  icon: ItemIconIconInfo;
  title: string;
  onlyName: string;
  /** 外网 / 默认地址，支持逗号分隔多个 */
  url: string;
  /** 内网地址，支持逗号分隔多个 */
  lanUrl: string;
  description: string;
  openMethod: number;
  sort: number;
  backgroundColor: string;
  itemIconGroupId: number;
  expandParam: Record<string, unknown> | string | null;
  userId: number;
}

/** 卡片写入体（`ItemIconEditRequest`，字段同 model） */
export interface ItemIconEditBody {
  id?: number;
  cardType?: number;
  title: string;
  onlyName?: string;
  url?: string;
  lanUrl?: string;
  description?: string;
  openMethod?: number;
  sort?: number;
  backgroundColor?: string;
  itemIconGroupId: number;
  icon: ItemIconIconInfo;
  expandParam?: Record<string, unknown> | string | null;
}

/** 排序项（`commonApiStructs.SortRequestItem`） */
export interface SortRequestItem {
  id: number;
  sort: number;
}

// ── 分组 ────────────────────────────────────────────────────

/** 分组卡片样式（`ItemGroupInfoCardStyle`） */
export interface ItemGroupCardStyle {
  style: number;
  textColor: string;
  textInfoHideDescription: boolean;
  textIconHideTitle: boolean;
}

/** 分组（`panelApiStructs.ItemGroupInfo`） */
export interface ItemGroup {
  id: number;
  icon: string;
  title: string;
  onlyName: string;
  description: string;
  sort: number;
  userId: number;
  publicVisitHide: boolean;
  cardStyle: ItemGroupCardStyle;
}

/** 分组写入体 */
export interface ItemGroupEditBody {
  id?: number;
  icon?: string;
  title: string;
  onlyName?: string;
  description?: string;
  sort?: number;
  publicVisitHide?: boolean;
  cardStyle?: Partial<ItemGroupCardStyle>;
}

// ── 用户 / 认证 ──────────────────────────────────────────────

/** 用户状态（`User.status`） */
export const USER_STATUS_ENABLED = 1;
export const USER_STATUS_DISABLED = 2;
export const USER_STATUS_INACTIVE = 3;

/** 用户角色（`User.role`） */
export const USER_ROLE_ADMIN = 1;
export const USER_ROLE_USER = 2;

/** 用户（`models.User`） */
export interface User {
  id: number;
  username: string;
  name: string;
  headImage: string;
  status: number;
  role: number;
  mail: string;
  referralCode: string;
  token?: string;
}

/** 登录响应（`system/login.go` 的 data） */
export interface LoginResult {
  userInfo: User;
  token: string;
  /** 是否处于公开访问模式（未登录也能看面板） */
  visitMode?: number;
}

/** 登录请求 */
export interface LoginBody {
  username: string;
  password: string;
  captchaId?: string;
  captchaCode?: string;
}

// ── 站点设置 / 用户配置 ──────────────────────────────────────

/** 站点设置（`biz.GlobalSettingSiteSetting`，存 SystemSetting key=global_setting_site） */
export interface SiteSetting {
  favicoUrl: string;
  title: string;
  loginBackgroundUrl: string;
  isEnableLoginCaptcha: boolean;
  isDisableItemCardCache: boolean;
}

/**
 * 用户配置（`models.UserConfig`）
 *
 * `panel` 是**自由 JSON**：Navio 用它存前端面板样式。我们在改造后
 * 把 NavDeck 的偏好（主题/壁纸/字号/widget 实例等）也塞进这里，
 * 因此不需要改 Go 后端一行代码。
 *
 * 写入是**整体覆盖**（后端 marshal 整个 map），所以必须先读后写再合并。
 */
export interface UserConfig {
  userId: number;
  panel: Record<string, unknown> | null;
  searchEngine: Record<string, unknown> | null;
}

// ── 系统监控 ────────────────────────────────────────────────

/** CPU（`lib/monitor.CPUInfo`） */
export interface CPUInfo {
  coreCount: number;
  cpuNum: number;
  model: string;
  usages: number[];
}

/** 内存（`lib/monitor.MemoryInfo`） */
export interface MemoryInfo {
  total: number;
  free: number;
  used: number;
  usedPercent: number;
}

/** 网络累计流量（`lib/monitor.NetworkInfo`） */
export interface NetworkInfo {
  rxBytes: number;
  txBytes: number;
}

/** 磁盘（`lib/monitor.DiskInfo`） */
export interface DiskInfo {
  mountpoint: string;
  total: number;
  used: number;
  free: number;
  usedPercent: number;
}

/** 网卡计数器（`lib/monitor.NetIOCountersInfo`） */
export interface NetIOCountersInfo {
  bytesSent: number;
  bytesRecv: number;
  name: string;
}

// ── Docker ─────────────────────────────────────────────────

/** 容器端口映射 */
export interface ContainerPort {
  ip: string;
  privatePort: number;
  publicPort: number;
  type: string;
}

/** 容器信息（`dockerApiStructs.ContainerInfo`） */
export interface ContainerInfo {
  id: string;
  name: string;
  image: string;
  imageID?: string;
  command?: string;
  createTime: string;
  ports: ContainerPort[];
  /** running / exited / paused … */
  state: string;
  status: string;
}

/** 容器资源统计（`dockerApiStructs.ContainerStats`） */
export interface ContainerStats {
  cpuPercent: number;
  memory: number;
  memoryPercent: number;
  memoryLimit: number;
  cache: number;
  ioRead: number;
  ioWrite: number;
  networkRX: number;
  networkTX: number;
  runStatus: string;
  errorMessage: string;
  shotTime: string;
}

// ── 网络探针 ────────────────────────────────────────────────

/** 探针证书来源（`initialize/probe`） */
export const PROBE_PROVIDER_PATH = 'path';
export const PROBE_PROVIDER_UPLOAD = 'upload';
export const PROBE_PROVIDER_ACME = 'acme';

/** 探针配置（`probe.Config`） */
export interface ProbeConfig {
  enabled: boolean;
  port: number;
  bindAddr?: string;
  provider: string;
  certPath: string;
  keyPath: string;
  acmeEmail?: string;
  acmeDomains?: string[];
  dnsProvider?: string;
  /** 加密后的 Token，接口永不回传明文（GET 时该字段被清空） */
  dnsTokenEnc?: string;
  staging?: boolean;
}

/** 探针证书状态（`probe.Status`） */
export interface ProbeCertStatus {
  provider: string;
  notAfter: string;
  issuer: string;
  lastError: string;
  certFile?: string;
  keyFile?: string;
}

/** GET /panel/network/probe 响应 */
export interface ProbeConfigView {
  config: ProbeConfig;
  /** 是否已保存过 DNS Token（不回传明文） */
  hasToken: boolean;
  cert: Partial<ProbeCertStatus>;
}

/** POST /panel/network/probe 请求体（dnsToken 明文，留空则保留原值） */
export interface ProbeConfigSaveBody extends ProbeConfig {
  dnsToken?: string;
}

/** POST /panel/network/probe/test 响应 */
export interface ProbeTestResult {
  provider: string;
  port: number;
  cert: ProbeCertStatus;
  info: Record<string, unknown>;
}

// ── 文件 / 图库 ──────────────────────────────────────────────

/** 上传文件记录（`models.File`，用于通用文件管理） */
export interface FileRecord {
  id: number;
  url: string;
  path: string;
  size: number;
  name: string;
  fileType: string;
  createdAt?: string;
}

/** 图库图片（`panel/gallery.go`） */
export interface GalleryImage {
  id: number;
  url: string;
  path: string;
  name: string;
  size: number;
  fileType: number;
  createdAt?: string;
}

// ── 系统信息 / 版本 ──────────────────────────────────────────

/** POST /about 响应 */
export interface AboutInfo {
  version: string;
  runtimeInfo?: Record<string, unknown>;
  [key: string]: unknown;
}

/** 运行信息 */
export interface RunningInfo {
  version: string;
  frontendVersion?: string;
  [key: string]: unknown;
}
