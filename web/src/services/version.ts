/**
 * 版本 service
 *
 * Navio 自带版本接口（`/about`、`/about/version/checkNewVersion`），
 * 不再像 NavDeck 那样直接打 GitHub Releases。
 */

import { aboutApi } from '@/lib/navio/endpoints';
import type { VersionCheckResult, VersionUpdateInfo } from '@/types';
import { APP_VERSION } from '@/lib/version';

export const versionApi = {
  /** 当前运行版本（Navio 后端版本优先，失败回落前端版本） */
  getCurrent: async (): Promise<string> => {
    try {
      const about = await aboutApi.get();
      // Navio 的 /api/about 实际返回 versionName（如 "1.8.1-oss\n"）与 versionCode，
      // 不是 version；去掉尾部换行后再展示
      const raw = about?.versionName ?? about?.version ?? APP_VERSION;
      return String(raw).trim() || APP_VERSION;
    } catch {
      return APP_VERSION;
    }
  },

  /**
   * 检查新版本
   *
   * Navio 的 `checkNewVersion` 返回结构未在文档中固定，这里做防御式解析：
   * 取不到可识别的更新信息就当作「已是最新」，不阻塞界面。
   */
  check: async (_force = false): Promise<VersionCheckResult> => {
    const currentVersion = await versionApi.getCurrent();
    try {
      const raw = await aboutApi.checkNewVersion();
      const info = extractUpdate(raw);
      return {
        enabled: true,
        currentVersion,
        updateAvailable: !!info,
        update: info ?? undefined,
      };
    } catch (err) {
      return {
        enabled: true,
        currentVersion,
        updateAvailable: false,
        error: err instanceof Error ? err.message : '检查更新失败',
      };
    }
  },
};

/** 从各种可能的响应形状里尽力取出更新信息 */
function extractUpdate(raw: unknown): VersionUpdateInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  const hasNew = data.hasNewVersion ?? data.hasNew ?? data.updateAvailable;
  if (!hasNew) return null;

  const tag = String(data.version ?? data.tag ?? data.newVersion ?? '');
  if (!tag) return null;

  return {
    tag,
    notes: String(data.body ?? data.notes ?? data.content ?? ''),
    url: String(data.url ?? data.htmlUrl ?? ''),
    checkedAt: new Date().toISOString(),
  };
}
