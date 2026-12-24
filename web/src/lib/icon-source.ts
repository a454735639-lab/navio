/**
 * 图标来源判定
 *
 * NavDeck 原来按 `/api/icons/file?path=` 前缀识别上传图标；
 * Navio 的上传文件直接落在 `/uploads/`，其余为 URL 或内置库。
 */

export function getIconSource(
  icon: string,
): 'empty' | 'upload' | 'library' | 'url' {
  if (!icon) return 'empty';
  if (icon.startsWith('/uploads/')) return 'upload';
  if (icon.startsWith('/icons/')) return 'library';
  return 'url';
}

/** Navio 上传路径已是直接可访问的 URL，透传即可 */
export function getUploadedIconPath(path: string): string {
  return path;
}
