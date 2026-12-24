/**
 * 备份 / 恢复 service
 *
 * 直接用 Navio 自带的整库备份（`panel/backup/*`），
 * 比 NavDeck 的「前端拼 JSON」方案更完整（含上传素材与数据库）。
 */

import { backupApi as navioBackup } from '@/lib/navio/endpoints';

export const backupApi = {
  /** 触发服务端备份，返回可下载的文件名 */
  create: async (): Promise<{ file: string }> => {
    const result = await navioBackup.backup();
    return { file: result?.file ?? '' };
  },

  /** 备份文件下载地址（浏览器直接跳转触发下载） */
  downloadUrl: (file: string) => navioBackup.downloadUrl(file),

  /** 上传备份 zip（返回服务端落盘的文件名） */
  upload: async (file: File): Promise<{ file: string }> => {
    const result = await navioBackup.uploadZip(file);
    return { file: result?.file ?? '' };
  },

  /** 用已上传的 zip 恢复 */
  restore: (file: string) => navioBackup.recovery(file),
};
