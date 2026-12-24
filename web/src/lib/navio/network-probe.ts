/**
 * 网络位置探针（Navio 招牌功能）
 *
 * 目的：让卡片在「家里 / Tailscale / 外网」三种位置自动跳到最快的地址。
 *
 * 移植自 Navio Vue 版 `src/views/home/components/ItemCards/common/index.ts`，
 * 逻辑逐条保留（含 https 混合内容短路、Tailscale CGNAT 判定、多地址候选顺序、
 * 900ms 总预算），只是把 Pinia 的 `usePanelState()` 换成一个可注入的配置对象，
 * 让这个模块与 React 状态解耦，便于单测。
 *
 * 判定顺序（自动模式）：
 *   1. https 探针（lan-probe / ts-probe）：先判断在家还是在 tailnet，命中即返回
 *   2. 入口快速判定：当前页面本身就是内网地址 → 直接内网（0ms，最准）
 *   3. 逐个候选探测：内网候选 → 默认地址候选，总预算 900ms
 *   4. 全部失败 → 回退默认地址末位
 */

import type { Card } from '@/types';

/** 网络位置 */
export type NetworkLocation = 'lan' | 'tailnet' | 'wan';

/** 面板网络模式（与 Navio 的 PanelStateNetworkModeEnum 对齐） */
export const NETWORK_MODE_LAN = 0;
export const NETWORK_MODE_WAN = 1;
export const NETWORK_MODE_TAILNET = 2;

/** 探针模块的运行时配置（由偏好层注入，避免本模块依赖 React） */
export interface ProbeRuntimeConfig {
  /** 是否自动判定（关闭时按手动选择走） */
  auto: boolean;
  /** 手动选择的网络模式 */
  mode: number;
  /** https 探针：内网镜像地址（返回任意响应即视为在家） */
  lanProbeUrl?: string;
  /** https 探针：Tailscale 镜像地址 */
  tsProbeUrl?: string;
  /** 单个候选探测的超时（毫秒） */
  timeoutMs?: number;
}

const DEFAULT_CONFIG: ProbeRuntimeConfig = {
  auto: true,
  mode: NETWORK_MODE_WAN,
  timeoutMs: 600,
};

let runtimeConfig: ProbeRuntimeConfig = { ...DEFAULT_CONFIG };

/** 由偏好层调用，注入最新配置 */
export function setProbeConfig(patch: Partial<ProbeRuntimeConfig>): void {
  runtimeConfig = { ...runtimeConfig, ...patch };
}

/** 读取当前探针配置（调试/测试用） */
export function getProbeConfig(): ProbeRuntimeConfig {
  return runtimeConfig;
}

// ── 缓存 ────────────────────────────────────────────────────

/** 可达性缓存：key = 候选地址的 origin */
const reachabilityCache = new Map<string, { ok: boolean; at: number }>();
const CACHE_TTL = 60_000;

/** https 探针结果缓存（lan / ts 各一份） */
const roleProbeCache: Record<string, { ok: boolean; ms: number; at: number }> =
  {};
const ROLE_PROBE_TTL = 60_000;

/** 最近一次探测结果，供首页角标展示 */
let lastProbe: {
  origin: string;
  ok: boolean;
  ms: number | null;
  at: number;
} | null = null;

/** 超时下限/上限：太小会误判，太大点卡片会卡顿 */
const TIMEOUT_MIN = 200;
const TIMEOUT_MAX = 3000;

let mixedContentWarned = false;

// ── 地址判定 ────────────────────────────────────────────────

function clampTimeout(value: number | undefined): number {
  const n = Number(value ?? runtimeConfig.timeoutMs ?? 600);
  if (!Number.isFinite(n) || n <= 0) return 600;
  return Math.min(TIMEOUT_MAX, Math.max(TIMEOUT_MIN, n));
}

/**
 * 地址字段支持写多个，逗号/空格/分号（含全角）分隔，按顺序探测。
 * 这是 Navio 的约定：用户可以在一个字段里写多个候选地址。
 */
export function splitUrls(raw: string | undefined): string[] {
  return (raw || '')
    .split(/[,\uFF0C;\uFF1B\u3001\s]+/)
    .map((v) => v.trim())
    .filter(Boolean);
}

/** 是否是 Tailscale 入口（MagicDNS 域名或 100.64.0.0/10 CGNAT 段） */
export function isTailnetHost(hostname: string): boolean {
  const h = (hostname || '').toLowerCase();
  if (!h) return false;
  if (h.endsWith('.ts.net')) return true;
  return /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(h);
}

/** 是否是内网/本机地址（入口快速判定用，0ms 出结果） */
export function isPrivateHost(hostname: string): boolean {
  const h = (hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return false;
  if (
    h === 'localhost' ||
    h.endsWith('.local') ||
    h.endsWith('.lan') ||
    h.endsWith('.home') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h)) return true;
  if (/^169\.254\./.test(h)) return true;
  // 172.16.0.0 ~ 172.31.255.255
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  // IPv6 唯一本地 fc00::/7 与链路本地 fe80::/10
  if (/^(fc|fd|fe80)/.test(h)) return true;
  return false;
}

function parseOrigin(url: string): string | null {
  try {
    return new URL(url, window.location.href).origin;
  } catch {
    return null;
  }
}

// ── 探测原语 ────────────────────────────────────────────────

/**
 * 探测一个 origin 是否可达，返回耗时（毫秒）。
 *
 * 用 `no-cors` GET：只要拿到响应（哪怕 404/403）就算可达；网络错误、DNS 失败、
 * 超时才失败。不用 HEAD —— 部分网关/反代对 HEAD 直接断开，会误判不可达。
 */
async function probeOnce(url: string, timeout: number): Promise<number> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  const started = performance.now();
  try {
    await fetch(url, {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller.signal,
    });
    return performance.now() - started;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 探测 origin：先探根路径（多数服务响应更快），失败再探 favicon。
 * 两次共用一个超时预算，避免总耗时翻倍。
 */
export async function probeOrigin(
  origin: string,
  timeout: number,
): Promise<number> {
  const started = performance.now();
  try {
    return await probeOnce(`${origin}/?_=${Date.now()}`, timeout);
  } catch (err) {
    const left = timeout - (performance.now() - started);
    if (left < 80) throw err;
    return await probeOnce(`${origin}/favicon.ico?_=${Date.now()}`, left);
  }
}

/** https 探针：成功返回耗时，失败返回 -1（不抛错，供批量判定用） */
async function probeHttps(url: string, timeout = 800): Promise<number> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  const started = performance.now();
  try {
    await fetch(url, {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller.signal,
    });
    return Math.round(performance.now() - started);
  } catch {
    return -1;
  } finally {
    clearTimeout(timer);
  }
}

/** 探测某个角色（lan / ts）的 https 探针是否可达 */
export async function probeRole(
  role: 'lan' | 'ts',
  url: string | undefined,
  force = false,
): Promise<boolean> {
  if (!url) return false;
  const cached = roleProbeCache[role];
  if (!force && cached && Date.now() - cached.at < ROLE_PROBE_TTL) {
    return cached.ok;
  }
  const ms = await probeHttps(url);
  const ok = ms >= 0;
  roleProbeCache[role] = { ok, ms, at: Date.now() };
  return ok;
}

/**
 * 判断某个地址当前是否可达（带缓存）。
 *
 * https 页面探测 http 内网地址会被浏览器按混合内容直接拦截，
 * 这里提前短路，避免无谓等待和误导性超时。
 */
export async function detectReachable(
  url: string,
  timeout?: number,
  force = false,
): Promise<boolean> {
  const origin = parseOrigin(url);
  if (!origin) return false;

  if (window.location.protocol === 'https:' && origin.startsWith('http://')) {
    if (!mixedContentWarned) {
      mixedContentWarned = true;
      console.warn(
        '[navio-probe] https 页面无法探测 http 内网地址（浏览器混合内容限制），将按当前手动模式打开。',
      );
    }
    return false;
  }

  const cached = reachabilityCache.get(origin);
  if (!force && cached && Date.now() - cached.at < CACHE_TTL) return cached.ok;

  try {
    const ms = await probeOrigin(origin, clampTimeout(timeout));
    reachabilityCache.set(origin, { ok: true, at: Date.now() });
    lastProbe = { origin, ok: true, ms: Math.round(ms), at: Date.now() };
    return true;
  } catch {
    reachabilityCache.set(origin, { ok: false, at: Date.now() });
    lastProbe = { origin, ok: false, ms: null, at: Date.now() };
    return false;
  }
}

/** 清空可达性缓存（网络切换、页面回到前台时调用） */
export function clearNetworkCache(): void {
  reachabilityCache.clear();
}

/** 清空 https 探针缓存 */
export function clearRoleProbeCache(): void {
  delete roleProbeCache.lan;
  delete roleProbeCache.ts;
}

/** 最近一次探测结果（首页状态角标用） */
export function getLastProbe(): typeof lastProbe {
  return lastProbe;
}

// ── 状态回报 ────────────────────────────────────────────────

/** 当前网络位置（供工具栏/角标展示） */
export function getNetworkLocation(): {
  location: NetworkLocation;
  ms: number | null;
  at: number;
} {
  if (
    roleProbeCache.lan?.ok &&
    Date.now() - roleProbeCache.lan.at < ROLE_PROBE_TTL
  ) {
    return {
      location: 'lan',
      ms: roleProbeCache.lan.ms,
      at: roleProbeCache.lan.at,
    };
  }
  if (
    roleProbeCache.ts?.ok &&
    Date.now() - roleProbeCache.ts.at < ROLE_PROBE_TTL
  ) {
    return {
      location: 'tailnet',
      ms: roleProbeCache.ts.ms,
      at: roleProbeCache.ts.at,
    };
  }
  const hostname = window.location.hostname;
  const location: NetworkLocation = isTailnetHost(hostname)
    ? 'tailnet'
    : runtimeConfig.mode === NETWORK_MODE_LAN
      ? 'lan'
      : 'wan';
  return { location, ms: lastProbe?.ms ?? null, at: lastProbe?.at ?? 0 };
}

/** 当前页面是否因 https 混合内容限制而无法探测内网 */
export function isProbeBlocked(): boolean {
  return window.location.protocol === 'https:';
}

// ── 主流程 ──────────────────────────────────────────────────

/** 手动模式下按选择的模式取地址 */
function pickByManualMode(
  lanList: string[],
  wanList: string[],
): string {
  const mode = runtimeConfig.mode;
  if (mode === NETWORK_MODE_LAN) return lanList[0] || wanList[0] || '';
  if (mode === NETWORK_MODE_TAILNET) {
    // Tailscale：优先 100.x / *.ts.net 的候选，找不到就用默认地址第一顺位
    const all = [...wanList, ...lanList];
    const tailnetUrl = all.find((u) =>
      /^https?:\/\/(100\.|.*\.ts\.net)/i.test(u),
    );
    return tailnetUrl || wanList[0] || lanList[0] || '';
  }
  return wanList[0] || '';
}

/**
 * 解析卡片应该跳转的地址。
 *
 * 这是整个探针的对外主入口：点击卡片时调用，返回最终 URL。
 */
export async function resolveCardUrl(
  card: Pick<Card, 'internalUrl' | 'externalUrl'>,
  timeout?: number,
): Promise<string> {
  const lanList = splitUrls(card.internalUrl);
  const wanList = splitUrls(card.externalUrl);
  const fallbackWan = wanList[wanList.length - 1] || '';

  // 只有单个地址：没必要探测，直接返回
  if (lanList.length === 0 && wanList.length <= 1) {
    return card.externalUrl || '';
  }

  // 手动模式：按选择直接取第一顺位，不探测
  if (!runtimeConfig.auto) {
    return pickByManualMode(lanList, wanList);
  }

  // Tailscale 入口：优先用「默认地址」里排在前面的地址（如 100.66），不再探测
  if (isTailnetHost(window.location.hostname)) {
    return wanList[0] || lanList[0] || '';
  }

  // https 探针：先判断在家还是在 tailnet，命中即按层返回（https 页面也能用）
  if (await probeRole('lan', runtimeConfig.lanProbeUrl)) {
    return lanList[0] || wanList[0] || '';
  }
  if (await probeRole('ts', runtimeConfig.tsProbeUrl)) {
    const tsUrl =
      wanList.find((u) => /^https?:\/\/(100\.|.*\.ts\.net)/i.test(u)) ||
      wanList[0];
    if (tsUrl) return tsUrl;
  }

  // 入口本身就是内网地址：直接用内网第一顺位，0ms
  if (isPrivateHost(window.location.hostname)) {
    return lanList[0] || wanList[0] || '';
  }

  const wait = Math.min(clampTimeout(timeout), 500);
  const deadline = performance.now() + 900; // 多级探测总预算
  const mixed = window.location.protocol === 'https:';
  let mixedBlocked = false;

  const tryCandidate = async (candidate: string): Promise<boolean> => {
    const origin = parseOrigin(candidate);
    if (!origin) return false;

    if (mixed && origin.startsWith('http://')) {
      mixedBlocked = true;
      return false;
    }

    const cached = reachabilityCache.get(origin);
    if (cached && Date.now() - cached.at < CACHE_TTL) return cached.ok;

    const left = deadline - performance.now();
    if (left < 120) return false;

    return detectReachable(candidate, Math.min(wait, left));
  };

  // 1) 内网候选（家里/局域网）
  for (const candidate of lanList) {
    if (await tryCandidate(candidate)) return candidate;
  }

  // 2) 默认地址候选（如 tailnet 优先，域名兜底）
  for (const candidate of wanList) {
    if (await tryCandidate(candidate)) return candidate;
  }

  // https 页面无法探测时，尊重手动选择
  if (mixedBlocked && runtimeConfig.mode === NETWORK_MODE_LAN) {
    const chosen = lanList[0] || wanList[0];
    if (chosen) return chosen;
  }

  return fallbackWan || wanList[0] || '';
}

/**
 * 预热：页面加载 / 网络事件后把所有候选地址探一遍，点击时直接命中缓存。
 * 返回是否判定为「可达内网」。
 */
export async function warmupNetwork(
  urls: string[],
  timeout?: number,
): Promise<boolean> {
  if (!runtimeConfig.auto) return false;
  const origins = [
    ...new Set(
      urls
        .flatMap((u) => splitUrls(u))
        .map((u) => parseOrigin(u))
        .filter((v): v is string => !!v),
    ),
  ].slice(0, 12);
  if (origins.length === 0) return false;
  const results = await Promise.all(
    origins.map((o) => detectReachable(o, timeout, true).catch(() => false)),
  );
  return results.some(Boolean);
}

/** 批量预热卡片列表的候选地址 */
export function warmupCards(cards: Card[], timeout?: number): Promise<boolean> {
  return warmupNetwork(
    cards.flatMap((c) => [c.internalUrl, c.externalUrl]),
    timeout,
  );
}
