'use client';

import { Banner } from '@astryxdesign/core/Banner';
import { Spinner } from '@astryxdesign/core/Spinner';
import { VStack } from '@astryxdesign/core/VStack';
import { useEffect, useState } from 'react';
import { CategoryManager } from '@/components/settings/CategoryManager';
import { categoriesApi } from '@/services/categories';
import type { Category } from '@/types';

/**
 * 分类管理页
 *
 * 分类与卡片数据由客户端拉取（静态导出下没有服务端取数），
 * 再交给 `CategoryManager` 完成列表、拖拽排序与增删改。
 *
 * ⚠️ 删除分组的二次确认由 `useCategoryDelete` 生成，
 * 文案明确提示「Navio 会级联删除该分组下的所有卡片」。
 */
export default function CategoriesSettingsPage() {
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    categoriesApi
      .list()
      .then((list) => {
        if (!cancelled) setCategories(list);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '加载分类失败');
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <Banner status="error" title="加载分类失败" description={error} />
    );
  }

  if (categories === null) {
    return (
      <VStack gap={3} align="center" width="100%">
        <Spinner size="lg" />
      </VStack>
    );
  }

  return (
    <VStack gap={6} width="100%">
      <CategoryManager initialCategories={categories} />
    </VStack>
  );
}
