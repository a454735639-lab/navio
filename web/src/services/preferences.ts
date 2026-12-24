/**
 * 偏好 service（兼容层）
 *
 * NavDeck 的组件按 SWR 的方式调用 `preferencesApi.getKey` / `get` / `update`。
 * 改造后偏好改为「一次性水合 + 内存订阅」（见 `lib/preferences`），
 * 这里提供一个语义兼容的门面，避免逐个改写 20 多处调用点。
 */

import {
  DEFAULT_PREFS,
  getPreferences,
  type PanelPrefs,
  setPreference,
} from '@/lib/preferences';

/** 偏好快照（NavDeck 的 Preferences 类型等价物） */
export type Preferences = PanelPrefs;

export const preferencesApi = {
  /** SWR key（保留以兼容 useSWR(preferencesApi.getKey, preferencesApi.get)） */
  getKey: 'navio/preferences' as const,

  /** 读取偏好（同步返回内存快照，包装成 Promise 以兼容原调用） */
  get: async (): Promise<PanelPrefs> => getPreferences(),

  /**
   * 更新单个偏好
   *
   * Navio 侧写入是「读-改-写整体回写」，由 `lib/preferences` 负责，
   * 这里只做类型收敛与默认值兜底。
   */
  update: async (key: string, value: unknown): Promise<void> => {
    if (!(key in DEFAULT_PREFS)) {
      // 未知 key 不写入，避免把 NavDeck 遗留的偏好键（如 portAddressFormat）污染配置
      console.warn(`[preferences] 忽略未知偏好键：${key}`);
      return;
    }
    await setPreference(key as keyof PanelPrefs, value as never);
  },
};
