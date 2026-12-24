'use client';

import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { HStack } from '@astryxdesign/core/HStack';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { Download, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { FormSaveBar } from '@/components/settings/FormSaveBar';
import { SettingsSection } from '@/components/settings/SettingsSection';
import { useIsAdmin } from '@/lib/auth-store';
import { DIALOG_WIDTH } from '@/lib/design-tokens';
import { backupApi } from '@/services/backup';

/**
 * 备份与恢复页（仅管理员）
 *
 * - 备份：`backupApi.create()` 让服务端生成整库 zip，再给 `downloadUrl` 链接下载
 * - 恢复：先上传 zip 到服务端（`backupApi.upload`），再二次确认调
 *   `backupApi.restore(file)`；恢复会覆盖现有数据与上传文件，不可撤销
 */
export default function BackupSettingsPage() {
  const isAdmin = useIsAdmin();
  if (!isAdmin) {
    return (
      <Banner
        status="info"
        title="仅管理员可访问"
        description="备份与恢复涉及整库数据，需要管理员权限。"
      />
    );
  }
  return <BackupContent />;
}

function BackupContent() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [creating, setCreating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [backupFile, setBackupFile] = useState<string | null>(null);
  const [uploadedFile, setUploadedFile] = useState<string | null>(null);
  const [uploadedName, setUploadedName] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [message, setMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleCreate = async () => {
    setCreating(true);
    setMessage(null);
    try {
      const result = await backupApi.create();
      setBackupFile(result.file || null);
      setMessage({ type: 'success', text: '备份已生成，请点击下方链接下载' });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : '生成备份失败',
      });
    } finally {
      setCreating(false);
    }
  };

  const handleUpload = async (file: File) => {
    setUploading(true);
    setMessage(null);
    try {
      const result = await backupApi.upload(file);
      setUploadedFile(result.file || '');
      setUploadedName(file.name);
      setMessage({ type: 'success', text: '备份文件已上传，可发起恢复' });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : '上传备份失败',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleRestore = async () => {
    if (!uploadedFile || restoring) return;
    setRestoring(true);
    setMessage(null);
    try {
      await backupApi.restore(uploadedFile);
      setConfirmOpen(false);
      setMessage({ type: 'success', text: '恢复完成，请刷新页面确认数据' });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : '恢复失败',
      });
    } finally {
      setRestoring(false);
    }
  };

  return (
    <VStack gap={6} width="100%">
      <Banner
        status="warning"
        title="恢复是破坏性操作"
        description="从备份 zip 恢复会覆盖当前数据库与上传文件，且无法撤销；操作前请先生成一份当前备份。"
      />

      <SettingsSection
        title="创建备份"
        description="服务端打包整库与素材为 zip 文件"
        actions={
          <Button
            label="立即备份"
            variant="primary"
            size="sm"
            isLoading={creating}
            onClick={() => void handleCreate()}
          />
        }
      >
        <VStack gap={4}>
          {backupFile ? (
            <HStack gap={3} align="center" wrap="wrap">
              <Text size="sm" color="secondary">
                备份文件：{backupFile}
              </Text>
              <Button
                label="下载备份 zip"
                variant="secondary"
                size="sm"
                icon={<Download size={14} />}
                href={backupApi.downloadUrl(backupFile)}
              />
            </HStack>
          ) : (
            <Text size="sm" color="secondary">
              尚未生成备份。
            </Text>
          )}
        </VStack>
      </SettingsSection>

      <SettingsSection
        title="上传并恢复"
        description="先上传 Navio 备份 zip，再确认恢复"
        actions={
          <Button
            label={uploading ? '上传中…' : '选择 zip 文件'}
            variant="secondary"
            size="sm"
            icon={<Upload size={14} />}
            isLoading={uploading}
            onClick={() => fileInputRef.current?.click()}
          />
        }
      >
        <VStack gap={5}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void handleUpload(file);
            }}
          />
          {uploadedFile ? (
            <Text size="sm">
              已上传：
              {uploadedName ?? uploadedFile}
              （服务端文件名：{uploadedFile}）
            </Text>
          ) : (
            <Text size="sm" color="secondary">
              请选择之前从 Navio 导出的备份 zip。
            </Text>
          )}
          <FormSaveBar
            message={message}
            isDirty={Boolean(uploadedFile)}
            saving={restoring}
            onReset={() => {
              setUploadedFile(null);
              setUploadedName(null);
              setMessage(null);
            }}
            onSave={() => setConfirmOpen(true)}
            saveLabel="恢复备份"
            resetLabel="清除已上传"
          />
        </VStack>
      </SettingsSection>

      <AlertDialog
        isOpen={confirmOpen}
        onOpenChange={(open) => {
          if (!open && !restoring) setConfirmOpen(false);
        }}
        title="确认恢复备份"
        description={
          uploadedName || uploadedFile
            ? `即将用「${uploadedName ?? uploadedFile}」覆盖当前全部数据与素材，覆盖后无法撤销。确认继续吗？`
            : '即将用已上传的备份覆盖当前全部数据与素材，覆盖后无法撤销。确认继续吗？'
        }
        cancelLabel="取消"
        actionLabel="确认恢复"
        isActionLoading={restoring}
        onAction={() => void handleRestore()}
        width={DIALOG_WIDTH.md}
      />
    </VStack>
  );
}
