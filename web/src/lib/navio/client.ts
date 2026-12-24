/**
 * Navio API 客户端
 *
 * 与 NavDeck 原生的 `request()` 有本质差异，必须单独实现：
 *
 * 1. **HTTP 状态恒为 200**：Navio 的 Go 后端（`apiReturn.ApiReturn`）把所有业务
 *    结果都包在 body 里，`code === 0` 才是成功，非 0 一律走错误分支。
 *    所以不能沿用「非 2xx 抛错」的判断。
 * 2. **鉴权走自定义 `token` 头**：不是 `Authorization`。见 `LoginInterceptor`，
 *    它读 `c.GetHeader("token")`。token 是 Go 侧生成的会话串。
 * 3. **GET 用 query、POST 用 JSON body**：Vue 端 `utils/request/index.ts` 就是这个
 *    约定（`request.get(url, { params })` / `request.post(url, params)`）。
 * 4. **`lang` 头**：后端 i18n 用它决定错误文案语言。
 *
 * 另外注意：`code === -1` 是「服务端已记录日志的内部错误」，`msg` 形如
 * `ErrNum:2025010112000012345`，真正原因只在服务端日志里。对用户必须给
 * 友好文案，不能把 ErrNum 直接甩到界面上。
 */

/** 业务码：成功 */
export const CODE_SUCCESS = 0;

/** 业务码：内部错误（服务端已打日志，msg 只有 ErrNum） */
export const CODE_INTERNAL = -1;

/** 业务码：未登录（未携带 token） */
export const CODE_NOT_LOGGED_IN = 1000;

/** 业务码：token 失效（已登出或过期） */
export const CODE_TOKEN_EXPIRED = 1001;

/** 业务码：无权限（非管理员访问管理员接口） */
export const CODE_NO_PERMISSION = 1005;

/** 业务码：记录未找到 */
export const CODE_NOT_FOUND = 1202;

/** token 在 localStorage 的键名 */
const TOKEN_STORAGE_KEY = 'navio-token';

/** 语言偏好（后端 i18n） */
const LANG_STORAGE_KEY = 'navio-lang';

/**
 * API 基地址
 *
 * Navio 的 Go 后端把所有接口注册在 `/api` 组下（`router/A_ENTER.go`），
 * 生产与开发都由同源的 Go 服务或 dev proxy 提供。
 * 业务端点在 `endpoints.ts` 里写的是相对路径（`/login`、`/panel/...`），
 * 所以这里必须默认 `/api`；`NEXT_PUBLIC_API_BASE` 仅在需要跨Origin调试时覆盖。
 */
export const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? '/api';

/** Navio 业务错误：携带后端业务码与原始响应，便于调用方分支处理 */
export class NavioError extends Error {
  readonly code: number;
  readonly data: unknown;

  constructor(message: string, code: number, data?: unknown) {
    super(message);
    this.name = 'NavioError';
    this.code = code;
    this.data = data;
  }

  /** 是否是「登录态失效」类错误（调用方据此跳登录页） */
  get isAuthError(): boolean {
    return this.code === CODE_NOT_LOGGED_IN || this.code === CODE_TOKEN_EXPIRED;
  }

  /** 是否是网络层失败（连不上后端，而非业务错误） */
  get isNetworkError(): boolean {
    return this.code === 0;
  }

  /** 是否是内部错误（此时 message 是 ErrNum，需要替换成友好文案） */
  get isInternal(): boolean {
    return this.code === CODE_INTERNAL;
  }
}

// ── token 存取 ───────────────────────────────────────────────

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // localStorage 不可用（隐私模式）时静默：token 仅存在于内存，刷新即失效
  }
}

export function getLang(): string {
  if (typeof window === 'undefined') return 'zh-CN';
  try {
    return window.localStorage.getItem(LANG_STORAGE_KEY) ?? 'zh-CN';
  } catch {
    return 'zh-CN';
  }
}

export function setLang(lang: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {}
}

// ── 页面卸载感知 ─────────────────────────────────────────────
// 页面刷新/关闭时浏览器中断进行中的 fetch，抛 TypeError 而非 AbortError，
// 需要单独标记，避免把「用户切页」误报成网络错误。
let isUnloading = false;
if (typeof window !== 'undefined') {
  const mark = () => {
    isUnloading = true;
  };
  window.addEventListener('pagehide', mark);
  window.addEventListener('beforeunload', mark);
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) isUnloading = false;
  });
}

// ── 请求 ────────────────────────────────────────────────────

export interface NavioRequestOptions {
  /** HTTP 方法，默认 POST（Navio 绝大多数接口是 POST） */
  method?: 'GET' | 'POST';
  /** POST 的 JSON body；GET 时会被序列化成 query */
  body?: Record<string, unknown> | unknown;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  /** 覆盖 token（登出等场景显式指定） */
  token?: string | null;
  /** 页面卸载时仍把请求发完（撤销删除的 flush 用） */
  keepalive?: boolean;
  /** 是否在鉴权失败时自动清 token（默认 true；登出请求本身要关掉） */
  clearTokenOnAuthError?: boolean;
}

interface NavioEnvelope<T> {
  code: number;
  msg: string;
  data?: T;
}

/**
 * 鉴权失效的统一处理：清 token 并把当前地址记为回跳目标。
 *
 * 不用 router.replace 是因为本模块可能在任何组件之外被调用；
 * 用整页跳转能确保所有 SWR 缓存一并丢弃，避免登出后残留旧数据。
 */
function handleAuthFailure(): void {
  setToken(null);
  if (typeof window === 'undefined') return;
  const { pathname, search } = window.location;
  if (pathname.startsWith('/login')) return;
  const next = encodeURIComponent(`${pathname}${search}`);
  window.location.replace(`/login/?next=${next}`);
}

/**
 * 把 GET 的 body 拍平成 query string。
 *
 * 嵌套对象/数组统一 JSON 序列化：Navio 的 GET 接口（imageProxy、backup 下载等）
 * 只接受标量，其余场景本就走 POST。
 */
function toQuery(body: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(body)) {
    if (value === undefined || value === null) continue;
    params.append(
      key,
      typeof value === 'object' ? JSON.stringify(value) : String(value),
    );
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

/**
 * 统一请求入口
 *
 * @returns 解包后的 `data`（业务成功时）
 * @throws NavioError 业务码非 0，或网络/解析失败
 */
export async function navioRequest<T = unknown>(
  path: string,
  opts: NavioRequestOptions = {},
): Promise<T> {
  const {
    method = 'POST',
    body,
    signal,
    headers: extraHeaders = {},
    token,
    keepalive,
    clearTokenOnAuthError = true,
  } = opts;

  const isGet = method === 'GET';
  const url = isGet
    ? `${API_BASE}${path}${toQuery((body ?? {}) as Record<string, unknown>)}`
    : `${API_BASE}${path}`;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    lang: getLang(),
    ...extraHeaders,
  };
  if (!isGet) headers['Content-Type'] = 'application/json';

  const effectiveToken = token === undefined ? getToken() : token;
  if (effectiveToken) headers.token = effectiveToken;

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: isGet ? undefined : JSON.stringify(body ?? {}),
      signal,
      cache: 'no-store',
      keepalive,
    });
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'AbortError' || signal?.aborted === true) {
      throw new NavioError('请求已取消', -1);
    }
    if (isUnloading) throw new NavioError('页面已离开', -1);
    throw new NavioError('网络错误，请检查与面板的连接', 0);
  }

  // HTTP 层错误（Go 正常业务不会走到这里，除非反代/网关挂了）
  if (!res.ok) {
    throw new NavioError(
      `服务暂不可用（HTTP ${res.status}）`,
      res.status,
      undefined,
    );
  }

  let payload: NavioEnvelope<T>;
  try {
    payload = (await res.json()) as NavioEnvelope<T>;
  } catch {
    // 静态导出场景下，未登录访问 /api 有可能拿到 HTML（反代兜底），需要区分
    throw new NavioError('响应格式异常，请确认后端服务正常', -1);
  }

  if (payload.code === CODE_SUCCESS) {
    return payload.data as T;
  }

  const err = new NavioError(
    // 内部错误的 msg 只有 ErrNum，对用户无意义，替换成可操作提示
    payload.code === CODE_INTERNAL
      ? '服务器内部错误，请查看面板日志'
      : payload.msg || '请求失败',
    payload.code,
    payload.data,
  );

  if (err.isAuthError && clearTokenOnAuthError) handleAuthFailure();
  throw err;
}

/** GET 便捷方法 */
export function navioGet<T = unknown>(
  path: string,
  query?: Record<string, unknown>,
  opts: Omit<NavioRequestOptions, 'method' | 'body'> = {},
): Promise<T> {
  return navioRequest<T>(path, { ...opts, method: 'GET', body: query });
}

/** POST 便捷方法 */
export function navioPost<T = unknown>(
  path: string,
  body?: Record<string, unknown> | unknown,
  opts: Omit<NavioRequestOptions, 'method' | 'body'> = {},
): Promise<T> {
  return navioRequest<T>(path, { ...opts, method: 'POST', body });
}

/**
 * SWR 用的 fetcher 工厂
 *
 * Navio 的列表接口是 POST + 参数，SWR 的 key 只能是字符串，
 * 所以这里把「路径 + 参数」编码进 key，再用工厂还原成真实请求。
 *
 * 用法：
 * ```ts
 * const fetcher = navioSwrFetcher<Panel.ItemIcon[]>('/panel/itemIcon/getListByGroupId');
 * const { data } = useSWR(['/panel/itemIcon/getListByGroupId', groupId], fetcher);
 * ```
 */
export function navioSwrFetcher<T>(path: string, method: 'GET' | 'POST' = 'POST') {
  return ([, body]: [string, unknown?], { signal }: { signal?: AbortSignal } = {}) =>
    navioRequest<T>(path, {
      method,
      body: body as Record<string, unknown> | undefined,
      signal,
    });
}
