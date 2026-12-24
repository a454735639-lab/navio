/**
 * 面板偏好（客户端）
 *
 * 存储位置：Navio 的 `UserConfig.panel`（自由 JSON，服务端整体覆盖写）。
 *
 * 为什么放这里而不是改 Go 后端：
 *   `models.UserConfig.panel` 本来就是 `map[string]interface{}`，Vue 版用它存
 *   面板样式。我们把 NavDeck 这套偏好塞进 `panel.__navdeck` 这个命名空间，
 *   既不动后端一行代码，也不会和 Vue 版遗留的键冲突（遗留键原样保留）。
 *
 * 写入语义（重要）：
 *   后端 `userConfig/set` 是**整体覆盖**——它把整个 panel map 序列化后落库。
 *   所以任何一次写入都必须是「读当前值 → 合并 → 整体回写」，
 *   直接传局部对象会清空其他键。本模块统一走这个模式。
 *
 * 读取语义：
 *   启动时 `hydrate()` 拉一次，之后全部走内存 + `useSyncExternalStore` 订阅。
 *   写操作乐观更新内存并异步落库，失败回滚。
 */

import { useSyncExternalStore } from 'react';
import { userConfigApi } from '@/lib/navio/endpoints';
import type { BrandConfig, NetworkMode, ThemeMode } from '@/types';
import { FONT_SIZE_DEFAULT, WALLPAPER_SCRIM_DEFAULT } from '@/types';

/** panel 下我们独占的命名空间 */
const NAMESPACE = '__navdeck';

/** Widget 实例的持久化形态（与服务端无关，纯前端模型） */
export interface StoredWidgetInstance {
  id: string;
  widgetKey: string;
  order: number;
  size: 'S' | 'M' | 'L';
  x: number | null;
  y: number | null;
}

/** NavDeck 风格的壁纸条目（Navio 没有壁纸库，这里用「路径列表」自管） */
export interface StoredWallpaper {
  id: string;
  name: string;
  path: string;
  source: 'preset' | 'upload';
  createdAt: string;
}

/** 日期项（倒数日/正数日的数据，纯前端存储） */
export interface StoredDateItem {
  id: string;
  /** 所属 widget 实例 id */
  instanceId: string;
  widgetKey: string;
  name: string;
  /** ISO 日期字符串 */
  date: string;
  /** 循环粒度（仅倒数日） */
  recurUnit?: 'week' | 'month' | 'year' | null;
  createdAt: string;
}

/** 偏好主体 */
export interface PanelPrefs {
  theme: ThemeMode;
  fontSize: number;
  /** 当前壁纸路径；null = 用主题默认背景 */
  wallpaper: string | null;
  wallpaperScrim: number;
  cardSimpleMode: boolean;
  cardStatusBadge: boolean;
  networkMode: NetworkMode;
  searchEngine: string;
  brand: BrandConfig;
  widgetInstances: StoredWidgetInstance[];
  /** 日期项（倒数日/正数日数据）—— Navio 无对应接口，纯前端存储 */
  dateItems: StoredDateItem[];
  wallpapers: StoredWallpaper[];
  /** 是否显示 Widget 横条 */
  widgetBarVisible: boolean;
  /** 网络探针：是否自动判定 */
  netModeAuto: boolean;
  /** 网络探针：内网 https 探针地址 */
  netProbeLanUrl: string;
  /** 网络探针：Tailscale https 探针地址 */
  netProbeTsUrl: string;
  /** 网络探针：单次探测超时 */
  netProbeTimeoutMs: number;
}

/** 默认偏好：与 NavDeck 出厂状态一致 */
export const DEFAULT_PREFS: PanelPrefs = {
  theme: 'system',
  fontSize: FONT_SIZE_DEFAULT,
  wallpaper: null,
  wallpaperScrim: WALLPAPER_SCRIM_DEFAULT,
  cardSimpleMode: false,
  cardStatusBadge: true,
  networkMode: 'auto',
  searchEngine: 'google',
  brand: {
    title: 'Navio',
    logo: '',
    showLogo: true,
    showTitle: true,
  },
  widgetInstances: [],
  dateItems: [],
  wallpapers: [],
  widgetBarVisible: true,
  netModeAuto: true,
  netProbeLanUrl: '',
  netProbeTsUrl: '',
  netProbeTimeoutMs: 600,
};

// ── 外部 store ──────────────────────────────────────────────

type Listener = () => void;

let prefs: PanelPrefs = { ...DEFAULT_PREFS };
/** 保留 Navio 原有的 panel 键，写入时原样带回，避免覆盖 Vue 版设置 */
let rawPanel: Record<string, unknown> = {};
/** 保留 Navio 原有的 searchEngine 配置 */
let rawSearchEngine: Record<string, unknown> = {};
let hydrated = false;
let hydratePromise: Promise<PanelPrefs> | null = null;

const listeners = new Set<Listener>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): PanelPrefs {
  return prefs;
}

/** 服务端渲染快照：静态导出下首帧无数据，返回默认值避免水合不一致 */
function getServerSnapshot(): PanelPrefs {
  return DEFAULT_PREFS;
}

/** 把后端返回的 panel 对象解析成偏好 */
function parsePanel(panel: Record<string, unknown> | null): PanelPrefs {
  const raw = panel?.[NAMESPACE];
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS };
  const stored = raw as Partial<PanelPrefs>;
  return {
    ...DEFAULT_PREFS,
    ...stored,
    // 嵌套对象需要深合并，否则后端缺字段时 brand 会整个变 undefined
    brand: { ...DEFAULT_PREFS.brand, ...(stored.brand ?? {}) },
    widgetInstances: Array.isArray(stored.widgetInstances)
      ? stored.widgetInstances
      : [],
    dateItems: Array.isArray(stored.dateItems) ? stored.dateItems : [],
    wallpapers: Array.isArray(stored.wallpapers) ? stored.wallpapers : [],
  };
}

/**
 * 首次水合：拉取服务端配置
 *
 * 并发调用共享同一个 Promise，避免多个组件同时挂载时重复请求。
 * 失败时保持默认值并允许下次重试（不清 hydrated 标记，避免反复弹错）。
 */
export function hydratePreferences(force = false): Promise<PanelPrefs> {
  if (hydrated && !force) return Promise.resolve(prefs);
  if (hydratePromise) return hydratePromise;

  hydratePromise = userConfigApi
    .get()
    .then((config) => {
      rawPanel = config?.panel ?? {};
      rawSearchEngine = config?.searchEngine ?? {};
      prefs = parsePanel(rawPanel);
      hydrated = true;
      emit();
      return prefs;
    })
    .catch((err) => {
      /*
       * 全新账号没有 user_config 行，后端返回 code=1202（no data record found）
       * 而不是空对象（见 panel/userConfig.go:22）。这是**正常状态**，不是错误，
       * 必须按默认配置继续，否则新用户首屏会白屏。
       * 其余错误（网络失败、未登录）同样降级到默认值，不阻塞首屏。
       */
      const code = (err as { code?: number } | undefined)?.code;
      if (code !== 1202) {
        console.warn('[preferences] 读取面板配置失败，使用默认值', err);
      }
      prefs = { ...DEFAULT_PREFS };
      rawPanel = {};
      rawSearchEngine = {};
      hydrated = true;
      emit();
      return prefs;
    })
    .finally(() => {
      hydratePromise = null;
    });

  return hydratePromise;
}

/** 是否已从服务端拿到过配置 */
export function isHydrated(): boolean {
  return hydrated;
}

/**
 * 落库：把内存中的偏好整体回写
 *
 * 失败时回滚到 `previous`，保证界面与服务器一致（避免「看起来保存成功」）。
 */
async function persist(previous: PanelPrefs): Promise<void> {
  const panel: Record<string, unknown> = {
    // 先铺开 Navio 原有键，保住 Vue 版的设置不被抹掉
    ...rawPanel,
    [NAMESPACE]: prefs,
  };
  try {
    await userConfigApi.set(
      panel,
      Object.keys(rawSearchEngine).length > 0 ? rawSearchEngine : undefined,
    );
    rawPanel = panel;
  } catch (err) {
    prefs = previous;
    emit();
    throw err;
  }
}

/**
 * 更新偏好（部分字段）
 *
 * 乐观更新：先改内存并通知订阅者，再异步落库；失败回滚。
 */
export async function updatePreferences(
  patch: Partial<PanelPrefs>,
): Promise<void> {
  const previous = prefs;
  prefs = { ...prefs, ...patch };
  emit();
  await persist(previous);
}

/** 同步设置单个偏好（组件里最常用） */
export async function setPreference<K extends keyof PanelPrefs>(
  key: K,
  value: PanelPrefs[K],
): Promise<void> {
  await updatePreferences({ [key]: value } as Partial<PanelPrefs>);
}

/** 只读获取（非组件环境用） */
export function getPreferences(): PanelPrefs {
  return prefs;
}

/** 订阅偏好的 Hook */
export function usePreferences(): PanelPrefs {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** 订阅单个字段的 Hook（减少无关重渲染） */
export function usePreference<K extends keyof PanelPrefs>(key: K): PanelPrefs[K] {
  return useSyncExternalStore(
    subscribe,
    () => prefs[key],
    () => DEFAULT_PREFS[key],
  );
}

/**
 * 重置内存态（登出时调用）
 *
 * 不清 localStorage 之外的任何东西——偏好本来就在服务端，
 * 登出后下一个账号水合时会整体覆盖。
 */
export function resetPreferences(): void {
  prefs = { ...DEFAULT_PREFS };
  rawPanel = {};
  rawSearchEngine = {};
  hydrated = false;
  hydratePromise = null;
  emit();
}

// ── 与网络探针模块的桥接 ─────────────────────────────────────

/**
 * 把偏好里的探针配置推给 `network-probe` 模块
 *
 * 探针模块刻意不依赖 React，配置由这里单向注入。
 */
export function syncProbeConfig(current: PanelPrefs = prefs): void {
  // 动态 import 避免循环依赖（probe 模块只依赖 types）
  void import('@/lib/navio/network-probe').then((probe) => {
    probe.setProbeConfig({
      auto: current.netModeAuto,
      mode:
        current.networkMode === 'internal'
          ? 0 // NETWORK_MODE_LAN
          : current.networkMode === 'external'
            ? 1 // NETWORK_MODE_WAN
            : 1,
      lanProbeUrl: current.netProbeLanUrl || undefined,
      tsProbeUrl: current.netProbeTsUrl || undefined,
      timeoutMs: current.netProbeTimeoutMs,
    });
  });
}
