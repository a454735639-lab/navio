/**
 * 站点设置（客户端）
 *
 * Navio 的站点级设置存在服务端 `SystemSetting`（key `global_setting_site`），
 * 内容只有 5 个字段：标题、favicon、登录背景、是否启用验证码、是否禁用卡片缓存。
 *
 * ⚠️ 字段名坑：favicon 的 json tag 是 `favicoUrl`（少一个 n），
 * 这是后端历史遗留（`biz/globalSetting.go:12`）。别“顺手修”，
 * 因为 `saveSiteStting` 是整体覆盖语义，写错键名会静默丢配置。
 *
 * 读取接口是公开的（`PublicModeInterceptor`），登录页也要用。
 */

import { useSyncExternalStore } from 'react';
import { siteApi } from '@/lib/navio/endpoints';
import type { SiteSetting } from '@/lib/navio/types';

export const DEFAULT_SITE_SETTING: SiteSetting = {
  favicoUrl: '',
  title: 'Navio',
  loginBackgroundUrl: '',
  isEnableLoginCaptcha: false,
  isDisableItemCardCache: false,
};

let setting: SiteSetting = DEFAULT_SITE_SETTING;
let loaded = false;
let loadPromise: Promise<SiteSetting> | null = null;

const listeners = new Set<() => void>();

function emit(): void {
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 拉取站点设置（并发去重） */
export function hydrateSiteSetting(force = false): Promise<SiteSetting> {
  if (loaded && !force) return Promise.resolve(setting);
  if (loadPromise) return loadPromise;

  loadPromise = siteApi
    .get()
    .then((value) => {
      setting = { ...DEFAULT_SITE_SETTING, ...(value ?? {}) };
      loaded = true;
      emit();
      return setting;
    })
    .catch((err) => {
      // 公开模式未配置时后端返回 1000，按默认设置继续（登录页仍需渲染）
      console.warn('[site-setting] 读取站点设置失败，使用默认值', err);
      loaded = true;
      emit();
      return setting;
    })
    .finally(() => {
      loadPromise = null;
    });

  return loadPromise;
}

/** 保存站点设置（管理员）并同步本地 */
export async function saveSiteSetting(
  patch: Partial<SiteSetting>,
): Promise<void> {
  // 整体覆盖语义：必须先合并现有值，否则未提交的字段会被清空
  const next = { ...setting, ...patch };
  await siteApi.save(next);
  setting = next;
  emit();
}

export function getSiteSetting(): SiteSetting {
  return setting;
}

export function useSiteSetting(): SiteSetting {
  return useSyncExternalStore(
    subscribe,
    () => setting,
    () => DEFAULT_SITE_SETTING,
  );
}

/**
 * 把站点标题写到浏览器标签
 *
 * 静态导出的 index.html 标题是构建期固定的，必须运行时覆盖。
 */
export function applyDocumentTitle(title: string): void {
  if (typeof document === 'undefined') return;
  if (title) document.title = title;
}

/** 同步 favicon 到 <link rel="icon"> */
export function applyFavicon(url: string): void {
  if (typeof document === 'undefined' || !url) return;
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.href = url;
}
