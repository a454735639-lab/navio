'use client';

import { useState } from 'react';
import { IconImage } from '@/components/icons/IconImage';
import { isImageIcon, isOnlineIcon, isTextIcon } from '@/lib/navio/adapt';
import type { NavioIconInfo } from '@/types';

interface NavioIconImageProps {
  /** Navio 卡片图标结构体；缺省时退化成首字母色块 */
  icon?: NavioIconInfo;
  name: string;
  imageClassName?: string;
  fallbackClassName?: string;
}

/**
 * 根据图标 text 的亮度自动选黑/白文字色
 *
 * 与 Navio Vue 版 `StandardIcon.vue#calculateLuminance` 一致，
 * 保证用户给文字图标配任意背景色时仍能看清。
 */
function contrastTextColor(hex: string): string {
  const clean = hex.replace(/^#/, '');
  if (!/^[\da-fA-F]{6}$/.test(clean)) return '#ffffff';
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.5 ? '#111111' : '#ffffff';
}

/**
 * 把 iconify 图标名转换成 SVG 地址
 *
 * Navio Vue 版用 `@iconify/vue` 在线加载（例如 `mdi:television-play`、
 * `material-symbols:ad-group-outline`）；这里用官方 API 的 SVG 端点，
 * 零额外依赖、行为等价。加载失败时由调用方回退首字母。
 */
function iconifySvgUrl(iconName: string): string {
  const [prefix, ...rest] = iconName.split(':');
  const name = rest.join(':') || prefix;
  return `https://api.iconify.design/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}.svg`;
}

/**
 * Navio 三态图标渲染
 *
 * - `itemType === 1`：文字图标（`icon.text` + `icon.backgroundColor`）
 * - `itemType === 2`：图片地址（`icon.src`），沿用 NavDeck 的 IconImage（含失败回退）
 * - `itemType === 3`：在线 iconify 图标（名称在 **`icon.text`**，不是 `src`！）
 *
 * 在线图标加载失败时回退到图标文字的首字，避免空白方块。
 */
export function NavioIconImage({
  icon,
  name,
  imageClassName = 'rounded-widget max-w-full max-h-full aspect-square',
  fallbackClassName = 'rounded-widget bg-accent/10 text-accent max-w-full max-h-full aspect-square',
}: NavioIconImageProps) {
  const [onlineFailed, setOnlineFailed] = useState(false);

  // 1) 文字图标
  if (isTextIcon(icon) && icon?.text) {
    const bg = icon.backgroundColor || '';
    const fg = bg ? contrastTextColor(bg) : undefined;
    return (
      <span
        className={`inline-flex items-center justify-center font-semibold text-2xl ${fallbackClassName}`}
        style={{
          ...(bg ? { backgroundColor: bg } : {}),
          ...(fg ? { color: fg } : {}),
        }}
        title={icon.text}
      >
        {icon.text}
      </span>
    );
  }

  // 2) 图片 URL
  if (isImageIcon(icon)) {
    return (
      <IconImage
        icon={icon!.src}
        name={name}
        imageClassName={imageClassName}
        fallbackClassName={fallbackClassName}
      />
    );
  }

  // 3) 在线 iconify 图标
  if (isOnlineIcon(icon) && !onlineFailed) {
    return (
      // 用原生 img 而非 next/image：外链 SVG 不经过优化器，静态导出也更省事
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={iconifySvgUrl(icon!.text)}
        alt={name}
        loading="lazy"
        decoding="async"
        className={`object-contain shrink-0 ${imageClassName}`}
        onError={() => setOnlineFailed(true)}
      />
    );
  }

  return (
    <IconImage
      icon=""
      name={name}
      imageClassName={imageClassName}
      fallbackClassName={fallbackClassName}
    />
  );
}
