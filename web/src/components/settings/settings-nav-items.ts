import {
  Archive,
  FolderTree,
  Info,
  Network,
  Palette,
  Search,
  Settings,
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface SettingsNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** 设置首页入口卡片的说明文案 */
  description: string;
  /**
   * 管理类入口（仅管理员可见）
   *
   * 对应后端 `AdminInterceptor`：网络探针、用户管理、备份恢复三个接口组
   * 都要求管理员，非管理员点进去只会拿到 1005，因此侧栏直接隐藏。
   */
  isAdminOnly?: boolean;
}

/**
 * 设置导航单一数据源
 *
 * Navio 版删掉了 NavDeck 的「集成」（Lucky/Gately 同步）与「端口助手」，
 * 新增「网络探针」「用户」「备份」「关于」。
 */
export const SETTINGS_NAV_ITEMS: SettingsNavItem[] = [
  {
    href: '/settings/general',
    label: '通用',
    icon: Settings,
    description: '站点标题、登录背景、验证码与账号安全',
  },
  {
    href: '/settings/categories',
    label: '分类',
    icon: FolderTree,
    description: '分组的新建、改名、排序与删除',
  },
  {
    href: '/settings/appearance',
    label: '外观',
    icon: Palette,
    description: '主题模式、字体大小、壁纸与卡片显示',
  },
  {
    href: '/settings/search',
    label: '搜索',
    icon: Search,
    description: '选择主页搜索框使用的内置引擎',
  },
  {
    href: '/settings/network',
    label: '网络探针',
    icon: Network,
    description: '内外网判定用的 HTTPS 探针与证书',
    isAdminOnly: true,
  },
  {
    href: '/settings/users',
    label: '用户',
    icon: Users,
    description: '面板账号的创建、角色与状态',
    isAdminOnly: true,
  },
  {
    href: '/settings/backup',
    label: '备份',
    icon: Archive,
    description: '整库备份下载与 zip 恢复',
    isAdminOnly: true,
  },
  {
    href: '/settings/about',
    label: '关于',
    icon: Info,
    description: '版本、运行信息与开放 API Token',
  },
];

/** 按当前账号权限过滤后的导航项（非管理员看不到管理类入口） */
export function getSettingsNavItems(isAdmin: boolean): SettingsNavItem[] {
  return SETTINGS_NAV_ITEMS.filter((item) => isAdmin || !item.isAdminOnly);
}

export function getActiveSettingsNavItem(pathname: string) {
  return SETTINGS_NAV_ITEMS.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
}
