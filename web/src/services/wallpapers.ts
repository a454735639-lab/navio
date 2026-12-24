/**
 * 壁纸 service
 *
 * Navio 没有壁纸库，但有图片上传（`/file/uploadImg`，落到 `/uploads`）。
 * 壁纸列表因此存在 `UserConfig.panel` 的 `wallpapers` 里，
 * 文件本身走 Navio 的上传目录，天然带持久化。
 */

import { filesApi } from '@/lib/navio/endpoints';
import { getPreferences, setPreference } from '@/lib/preferences';
import type { Wallpaper } from '@/types';

function newId(): string {
  return `wp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export const wallpapersApi = {
  /** 壁纸列表 */
  list: async (): Promise<Wallpaper[]> =>
    getPreferences().wallpapers.map((item) => ({
      id: item.id,
      name: item.name,
      source: item.source,
      path: item.path,
      thumbnail: null,
      createdAt: item.createdAt,
    })),

  /** 上传壁纸 */
  upload: async (file: File): Promise<Wallpaper> => {
    const record = await filesApi.uploadImg(file);
    const entry = {
      id: newId(),
      name: file.name,
      path: record?.url ?? '',
      source: 'upload' as const,
      createdAt: new Date().toISOString(),
    };
    await setPreference('wallpapers', [...getPreferences().wallpapers, entry]);
    return {
      id: entry.id,
      name: entry.name,
      source: entry.source,
      path: entry.path,
      thumbnail: null,
      createdAt: entry.createdAt,
    };
  },

  /**
   * 删除壁纸
   *
   * 只从偏好里摘除条目；磁盘文件留给「文件管理」统一清理
   * （Navio 的删除接口要数字 id，路径无法反查）。
   */
  delete: async (id: string): Promise<void> => {
    const prefs = getPreferences();
    await setPreference(
      'wallpapers',
      prefs.wallpapers.filter((item) => item.id !== id),
    );
    // 若删的正是当前壁纸，回落到无壁纸
    const current = prefs.wallpapers.find((item) => item.id === id);
    if (current && prefs.wallpaper === current.path) {
      await setPreference('wallpaper', null);
    }
  },
};
