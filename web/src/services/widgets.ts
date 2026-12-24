/**
 * Widget service
 *
 * Navio 没有 widget 概念，所以实例与日期项都存进 `UserConfig.panel`
 * （`lib/preferences` 的 `widgetInstances` / `dateItems`），
 * 数据类 widget 的数据源改成 Navio 的监控与 Docker 接口。
 *
 * 这样做的好处是零改动 Go 后端；代价是 widget 布局不再跨设备实时同步
 * ——不过它本来也是跟账号走的（panel 存在服务端），实际仍然同步。
 */

import { navioPost } from '@/lib/navio/client';
import { dockerApi, monitorApi } from '@/lib/navio/endpoints';
import type { ContainerInfo } from '@/lib/navio/types';
import {
  getPreferences,
  setPreference,
  type StoredDateItem,
  type StoredWidgetInstance,
} from '@/lib/preferences';
import type {
  DockerStats,
  WidgetInstance,
  WidgetKey,
  WidgetLibraryItem,
  WidgetSize,
} from '@/types';
import { WIDGET_REGISTRY } from '@/lib/widgets/registry';

/** 生成实例 id（前端自管，无需服务端） */
function newId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

function toWidgetInstance(stored: StoredWidgetInstance): WidgetInstance {
  return {
    id: stored.id,
    widgetKey: stored.widgetKey as WidgetKey,
    order: stored.order,
    size: stored.size,
    x: stored.x,
    y: stored.y,
  };
}

function toDateItem(stored: StoredDateItem) {
  return {
    id: stored.id,
    instanceId: stored.instanceId,
    widgetKey: stored.widgetKey as WidgetKey,
    name: stored.name,
    date: stored.date,
    recurUnit: stored.recurUnit ?? null,
    createdAt: stored.createdAt,
  };
}

/** 日期项输入 */
interface DateItemInput {
  name: string;
  date: string;
  recurUnit?: 'week' | 'month' | 'year' | null;
}

async function writeInstances(next: StoredWidgetInstance[]): Promise<void> {
  await setPreference('widgetInstances', next);
}

async function writeDateItems(next: StoredDateItem[]): Promise<void> {
  await setPreference('dateItems', next);
}

export const widgetsApi = {
  // ── 实例 ────────────────────────────────────────────────
  instancesKey: 'navio/widgets/instances' as const,

  listInstances: async (): Promise<{ items: WidgetInstance[] }> => ({
    items: getPreferences().widgetInstances.map(toWidgetInstance),
  }),

  createInstance: async (input: {
    widgetKey: WidgetKey;
    size?: WidgetSize;
    order?: number;
    initialItem?: DateItemInput;
  }): Promise<WidgetInstance> => {
    const prefs = getPreferences();
    const instance: StoredWidgetInstance = {
      id: newId('w'),
      widgetKey: input.widgetKey,
      order: input.order ?? prefs.widgetInstances.length,
      size: input.size ?? 'M',
      x: null,
      y: null,
    };
    await writeInstances([...prefs.widgetInstances, instance]);

    // 日期类 widget 创建时同时落第一个日期项
    if (input.initialItem) {
      const items = getPreferences().dateItems;
      await writeDateItems([
        ...items,
        {
          id: newId('d'),
          instanceId: instance.id,
          widgetKey: input.widgetKey,
          name: input.initialItem.name,
          date: input.initialItem.date,
          recurUnit: input.initialItem.recurUnit ?? null,
          createdAt: new Date().toISOString(),
        },
      ]);
    }
    return toWidgetInstance(instance);
  },

  updateInstance: async (
    id: string,
    patch: Partial<Pick<WidgetInstance, 'size' | 'order' | 'x' | 'y'>>,
  ): Promise<void> => {
    const next = getPreferences().widgetInstances.map((item) =>
      item.id === id ? { ...item, ...patch } : item,
    );
    await writeInstances(next);
  },

  deleteInstance: async (id: string): Promise<void> => {
    const prefs = getPreferences();
    await writeInstances(
      prefs.widgetInstances.filter((item) => item.id !== id),
    );
    // 连带清掉该实例的日期项，避免孤儿数据堆积
    await writeDateItems(
      prefs.dateItems.filter((item) => item.instanceId !== id),
    );
  },

  // ── 日期项 ──────────────────────────────────────────────
  dateItemsKey: (instanceId: string) => `navio/widgets/date-items/${instanceId}`,

  listDateItems: async (
    instanceId: string,
    _opts: { signal?: AbortSignal } = {},
  ): Promise<{ items: ReturnType<typeof toDateItem>[] }> => ({
    items: getPreferences()
      .dateItems.filter((item) => item.instanceId === instanceId)
      .map(toDateItem),
  }),

  createDateItem: async (
    instanceId: string,
    input: DateItemInput,
  ): Promise<ReturnType<typeof toDateItem>> => {
    const instance = getPreferences().widgetInstances.find(
      (item) => item.id === instanceId,
    );
    if (!instance) throw new Error('实例不存在');
    const created: StoredDateItem = {
      id: newId('d'),
      instanceId,
      widgetKey: instance.widgetKey,
      name: input.name,
      date: input.date,
      recurUnit: input.recurUnit ?? null,
      createdAt: new Date().toISOString(),
    };
    await writeDateItems([...getPreferences().dateItems, created]);
    return toDateItem(created);
  },

  updateDateItem: async (
    instanceId: string,
    id: string,
    input: Partial<DateItemInput>,
  ): Promise<ReturnType<typeof toDateItem>> => {
    const next = getPreferences().dateItems.map((item) =>
      item.instanceId === instanceId && item.id === id
        ? {
            ...item,
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.date !== undefined ? { date: input.date } : {}),
            ...(input.recurUnit !== undefined
              ? { recurUnit: input.recurUnit }
              : {}),
          }
        : item,
    );
    await writeDateItems(next);
    const updated = next.find(
      (item) => item.instanceId === instanceId && item.id === id,
    );
    if (!updated) throw new Error('日期项不存在');
    return toDateItem(updated);
  },

  deleteDateItem: async (instanceId: string, id: string): Promise<void> => {
    await writeDateItems(
      getPreferences().dateItems.filter(
        (item) => !(item.instanceId === instanceId && item.id === id),
      ),
    );
  },

  // ── 库 ──────────────────────────────────────────────────
  libraryKey: 'navio/widgets/library' as const,

  listLibrary: async (): Promise<{ items: WidgetLibraryItem[] }> => ({
    items: (Object.keys(WIDGET_REGISTRY) as WidgetKey[]).map((key) => ({
      key,
      label: WIDGET_REGISTRY[key].label,
      description: WIDGET_REGISTRY[key].description,
    })),
  }),

  // ── Docker 数据 ─────────────────────────────────────────
  dockerKey: 'navio/widgets/docker' as const,

  /**
   * 聚合 Docker 容器状态与资源水位
   *
   * Navio 的 `getList` 只给容器元信息，`getContainersStats` 给实时用量。
   * 两者都是管理员接口，非管理员会拿到 1005——这里降级为 `available: false`，
   * 让 widget 显示「无权限」而不是报错。
   */
  getDockerStats: async (): Promise<DockerStats> => {
    const empty: DockerStats = {
      available: false,
      status: { running: 0, total: 0, stopped: 0, runningNames: [] },
      resource: {
        cpuPercent: 0,
        memoryPercent: 0,
        diskReadBytesPerSec: 0,
        diskWriteBytesPerSec: 0,
      },
      engine: { images: 0, serverVersion: '', cpus: 0, memTotalBytes: 0 },
    };

    let containers: ContainerInfo[];
    try {
      const payload = await dockerApi.list();
      containers = payload?.list ?? [];
    } catch {
      return empty;
    }

    const running = containers.filter((c) => c.state === 'running');
    const status = {
      running: running.length,
      total: containers.length,
      stopped: containers.length - running.length,
      runningNames: running.map((c) => c.name),
    };

    // 容器级 stats 是可选增强，失败不影响状态灯
    let cpuPercent = 0;
    let memoryPercent = 0;
    let diskRead = 0;
    let diskWrite = 0;
    try {
      const stats = await dockerApi.stats();
      const list = Object.values(stats ?? {});
      for (const s of list) {
        cpuPercent += s.cpuPercent ?? 0;
        memoryPercent += s.memoryPercent ?? 0;
        diskRead += s.ioRead ?? 0;
        diskWrite += s.ioWrite ?? 0;
      }
    } catch {
      // 无权限或 Docker 不可用：保持 0
    }

    // 宿主机 CPU 核数/内存总量从系统监控补，比容器聚合更准
    let cpus = 0;
    let memTotalBytes = 0;
    try {
      const [cpu, mem] = await Promise.all([
        navioPost<{ cpuNum: number }>('/system/monitor/getCpuState'),
        navioPost<{ total: number }>('/system/monitor/getMemonyState'),
      ]);
      cpus = cpu?.cpuNum ?? 0;
      memTotalBytes = mem?.total ?? 0;
    } catch {
      // 忽略
    }

    return {
      available: true,
      status,
      resource: {
        cpuPercent,
        memoryPercent,
        diskReadBytesPerSec: diskRead,
        diskWriteBytesPerSec: diskWrite,
      },
      engine: { images: 0, serverVersion: '', cpus, memTotalBytes },
    };
  },

  // ── 宿主机监控（resource-gauge 用） ─────────────────────
  monitorKey: 'navio/widgets/monitor' as const,

  getMonitorStats: async () => {
    const [cpu, memory] = await Promise.all([
      monitorApi.cpu().catch(() => null),
      monitorApi.memory().catch(() => null),
    ]);
    return { cpu, memory };
  },
};
