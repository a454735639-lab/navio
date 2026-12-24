/**
 * services 统一出口
 *
 * 与 NavDeck 的导出面保持同名同形，让改造后的组件几乎不用改 import。
 */

export { type AccountInfo, type AccountUpdatePayload, accountApi } from './account';
export { backupApi } from './backup';
export { cardsApi } from './cards';
export { categoriesApi } from './categories';
export { type FaviconResult, iconsApi } from './icons';
export { preferencesApi, type Preferences } from './preferences';
export { type SearchHit, type SearchMatch, searchApi } from './search';
export { versionApi } from './version';
export { wallpapersApi } from './wallpapers';
export { widgetsApi } from './widgets';
