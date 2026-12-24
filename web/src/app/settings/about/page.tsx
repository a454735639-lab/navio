'use client';

import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { HStack } from '@astryxdesign/core/HStack';
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { VStack } from '@astryxdesign/core/VStack';
import { useEffect, useState } from 'react';
import { SettingsSection } from '@/components/settings/SettingsSection';
import { DIALOG_WIDTH } from '@/lib/design-tokens';
import {
  aboutApi,
  openApiTokenApi,
} from '@/lib/navio/endpoints';
import { versionApi } from '@/services/version';

/** 把后端返回的未知结构值格式化为可读文本 */
function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (Array.isArray(value)) return value.map(formatValue).join('、');
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/**
 * 关于页
 *
 * - 当前版本：`versionApi.getCurrent()`（后端 `/about` 版本优先）
 * - 运行信息：`aboutApi.runningInfo()`
 * - 开放 API Token：`openApiTokenApi.status/refresh/delete`
 *   （refresh 返回的明文 token 只在本次响应展示一次，关闭页面后不再回显）
 */
export default function AboutSettingsPage() {
  const [version, setVersion] = useState<string>('—');
  const [runningInfo, setRunningInfo] = useState<Record<string, unknown>>({});
  const [tokenStatus, setTokenStatus] = useState<Record<string, unknown>>({});
  const [plainToken, setPlainToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [message, setMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const load = async () => {
    setLoading(true);
    setMessage(null);
    const [v, info, status] = await Promise.allSettled([
      versionApi.getCurrent(),
      aboutApi.runningInfo(),
      openApiTokenApi.status(),
    ]);
    if (v.status === 'fulfilled') setVersion(v.value);
    if (info.status === 'fulfilled' && info.value && typeof info.value === 'object') {
      setRunningInfo(info.value);
    }
    if (status.status === 'fulfilled' && status.value && typeof status.value === 'object') {
      setTokenStatus(status.value);
    }
    const failed = [v, info, status].some((item) => item.status === 'rejected');
    if (failed) {
      setMessage({ type: 'error', text: '部分信息读取失败，请检查面板连接' });
    }
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleRefresh = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await openApiTokenApi.refresh();
      setPlainToken(result?.token ?? '');
      setMessage({ type: 'success', text: 'OpenAPI Token 已刷新，请立即复制保存' });
      try {
        setTokenStatus(await openApiTokenApi.status());
      } catch {
        // 状态刷新失败不影响已拿到的新 token
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : '刷新 Token 失败',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      await openApiTokenApi.delete();
      setPlainToken(null);
      setConfirmDelete(false);
      setMessage({ type: 'success', text: 'OpenAPI Token 已删除' });
      try {
        setTokenStatus(await openApiTokenApi.status());
      } catch {
        // 状态刷新失败不影响删除结果
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : '删除 Token 失败',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <VStack gap={6} width="100%">
      {message && (
        <Banner
          status={message.type}
          title={message.type === 'success' ? '操作成功' : '操作失败'}
          description={message.text}
        />
      )}

      <SettingsSection title="版本与运行信息" description="Navio 面板服务端信息">
        <VStack gap={4}>
          {loading ? (
            <Text size="sm" color="secondary">
              正在读取版本信息…
            </Text>
          ) : (
            <MetadataList>
              <MetadataListItem label="当前版本">{version}</MetadataListItem>
              {Object.entries(runningInfo).map(([key, value]) => (
                <MetadataListItem key={key} label={key}>
                  {formatValue(value)}
                </MetadataListItem>
              ))}
            </MetadataList>
          )}
        </VStack>
      </SettingsSection>

      <SettingsSection
        title="开放 API Token"
        description="用于调用 Navio OpenAPI；刷新会使旧 Token 立即失效"
        actions={
          <HStack gap={2}>
            <Button
              label="刷新 Token"
              variant="primary"
              size="sm"
              isLoading={busy}
              onClick={() => void handleRefresh()}
            />
            <Button
              label="删除 Token"
              variant="ghost"
              size="sm"
              isDisabled={busy}
              onClick={() => setConfirmDelete(true)}
            />
          </HStack>
        }
      >
        <VStack gap={4}>
          {plainToken !== null && (
            <VStack gap={2}>
              <Text size="sm" weight="medium">
                新 Token（仅显示一次，请立即复制）
              </Text>
              <TextInput
                label="OpenAPI Token"
                isLabelHidden
                value={plainToken}
                onChange={() => {}}
                isReadOnly
                width="100%"
              />
            </VStack>
          )}
          <MetadataList>
            {Object.entries(tokenStatus).map(([key, value]) => (
              <MetadataListItem key={key} label={key}>
                {formatValue(value)}
              </MetadataListItem>
            ))}
          </MetadataList>
        </VStack>
      </SettingsSection>

      <AlertDialog
        isOpen={confirmDelete}
        onOpenChange={(open) => {
          if (!open && !busy) setConfirmDelete(false);
        }}
        title="删除 OpenAPI Token"
        description="删除后所有使用该 Token 的第三方调用都会立即失效，确认继续吗？"
        cancelLabel="取消"
        actionLabel="删除"
        isActionLoading={busy}
        onAction={() => void handleDelete()}
        width={DIALOG_WIDTH.md}
      />
    </VStack>
  );
}
