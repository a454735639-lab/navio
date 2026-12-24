/**
 * 首页数据刷新
 *
 * NavDeck 用 `router.refresh()` 触发 RSC 重新取数。静态导出下没有服务端渲染，
 * 所以改成广播事件，由首页监听后 `mutate()` SWR 缓存。
 *
 * 这样组件内部不用知道数据是怎么来的，保持与原来一致的调用姿势。
 */

export const DATA_REFRESH_EVENT = 'navio:data-refresh';

/** 通知首页重新拉取分类与卡片 */
export function refreshHome(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(DATA_REFRESH_EVENT));
}
