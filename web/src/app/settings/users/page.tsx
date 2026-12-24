'use client';

import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { FormLayout } from '@astryxdesign/core/FormLayout';
import { HStack } from '@astryxdesign/core/HStack';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { List, ListItem } from '@astryxdesign/core/List';
import { RadioList, RadioListItem } from '@astryxdesign/core/RadioList';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { VStack } from '@astryxdesign/core/VStack';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SettingsSection } from '@/components/settings/SettingsSection';
import { useIsAdmin } from '@/lib/auth-store';
import { DIALOG_WIDTH } from '@/lib/design-tokens';
import {
  usersApi,
} from '@/lib/navio/endpoints';
import {
  USER_ROLE_ADMIN,
  USER_ROLE_USER,
  USER_STATUS_DISABLED,
  USER_STATUS_ENABLED,
  type User,
} from '@/lib/navio/types';

interface EditableUserForm {
  name: string;
  mail: string;
  role: number;
  status: number;
}

interface CreateUserForm {
  username: string;
  name: string;
  password: string;
  role: number;
}

const EMPTY_EDIT: EditableUserForm = {
  name: '',
  mail: '',
  role: USER_ROLE_USER,
  status: USER_STATUS_ENABLED,
};

const EMPTY_CREATE: CreateUserForm = {
  username: '',
  name: '',
  password: '',
  role: USER_ROLE_USER,
};

function toEditable(user: User): EditableUserForm {
  return {
    name: user.name ?? '',
    mail: user.mail ?? '',
    role: user.role,
    status: user.status,
  };
}

/**
 * 用户管理页（仅管理员）
 *
 * ⚠️ 两个必须遵守的后端坑：
 * 1. `users/update` 的响应里 `password` 是 **bcrypt 哈希**。
 *    绝不能把响应整体回填进编辑表单再提交，否则哈希会被当成明文二次哈希，
 *    该账号将永久无法登录。编辑时只把「发生变化的字段」放进 patch，
 *    永不提交 `password`，本地列表也只用 patch 更新，不吸收响应里的哈希。
 * 2. `users/update` 会清空该用户的 token（踢下线），必须在界面上提示。
 */
export default function UsersSettingsPage() {
  const isAdmin = useIsAdmin();
  if (!isAdmin) {
    return (
      <Banner
        status="info"
        title="仅管理员可访问"
        description="用户管理需要管理员权限。"
      />
    );
  }
  return <UsersContent />;
}

function UsersContent() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<CreateUserForm>(EMPTY_CREATE);

  const [editing, setEditing] = useState<User | null>(null);
  const [editForm, setEditForm] = useState<EditableUserForm>(EMPTY_EDIT);

  const [pendingDelete, setPendingDelete] = useState<User | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await usersApi.list();
      setUsers(payload?.list ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载用户列表失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async () => {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      await usersApi.create({
        username: createForm.username.trim(),
        name: createForm.name.trim(),
        password: createForm.password,
        role: createForm.role,
        status: USER_STATUS_ENABLED,
      });
      setCreateOpen(false);
      setCreateForm(EMPTY_CREATE);
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '创建用户失败');
    } finally {
      setBusy(false);
    }
  };

  const handleEdit = (user: User) => {
    setActionError(null);
    setEditing(user);
    setEditForm(toEditable(user));
  };

  const handleSaveEdit = async () => {
    if (!editing || busy) return;
    const original = toEditable(editing);
    // 只提交真正变化的字段，且绝不带 password / token / 响应里的 bcrypt 哈希
    const patch: Partial<User> = { id: editing.id };
    for (const key of ['name', 'mail', 'role', 'status'] as const) {
      if (editForm[key] !== original[key]) {
        // 按具体键赋值，避免 TS 联合键索引推断把不同类型混在一起
        if (key === 'name') patch.name = editForm.name;
        else if (key === 'mail') patch.mail = editForm.mail;
        else if (key === 'role') patch.role = editForm.role;
        else if (key === 'status') patch.status = editForm.status;
      }
    }
    if (Object.keys(patch).length <= 1) {
      setEditing(null);
      return;
    }

    setBusy(true);
    setActionError(null);
    try {
      await usersApi.update(patch);
      // 刻意忽略 update 的返回值：其 password 字段是 bcrypt 哈希，
      // 用 patch 更新本地列表即可，表单与内存里都不会出现哈希。
      setUsers((prev) =>
        prev.map((u) => (u.id === editing.id ? { ...u, ...patch } : u)),
      );
      setEditing(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '更新用户失败');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete || busy) return;
    setBusy(true);
    setActionError(null);
    try {
      await usersApi.deletes([pendingDelete.id]);
      setUsers((prev) => prev.filter((u) => u.id !== pendingDelete.id));
      setPendingDelete(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '删除用户失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <VStack gap={5} width="100%">
      <Banner
        status="warning"
        title="修改用户会使对方立即下线"
        description="Navio 的 users/update 会清空该用户 token；保存后对方需要重新登录。密码请让本人在「通用 → 安全」中修改，管理员侧不回填也不提交密码字段。"
      />
      {actionError && (
        <Banner status="error" title="操作失败" description={actionError} />
      )}
      <SettingsSection
        title="用户管理"
        description="创建账号、调整角色与启用状态"
        actions={
          <Button
            label="新建用户"
            variant="primary"
            size="sm"
            icon={<Plus size={14} />}
            onClick={() => {
              setActionError(null);
              setCreateForm(EMPTY_CREATE);
              setCreateOpen(true);
            }}
          />
        }
      >
        <VStack gap={4}>
          {error && <Banner status="error" title={error} />}
          {loading ? (
            <Text size="sm" color="secondary">
              正在加载用户…
            </Text>
          ) : users.length === 0 ? (
            <Text size="sm" color="secondary">
              暂无用户
            </Text>
          ) : (
            <List>
              {users.map((user) => (
                <ListItem
                  key={user.id}
                  label={user.username}
                  description={`${user.name || '未设昵称'} · ${
                    user.role === USER_ROLE_ADMIN ? '管理员' : '普通用户'
                  } · ${user.status === USER_STATUS_ENABLED ? '启用' : '禁用'}`}
                  endContent={
                    <HStack gap={1}>
                      <IconButton
                        label="编辑用户"
                        icon={<Pencil size={14} />}
                        variant="ghost"
                        size="sm"
                        tooltip="编辑"
                        onClick={() => handleEdit(user)}
                      />
                      <IconButton
                        label="删除用户"
                        icon={<Trash2 size={14} />}
                        variant="ghost"
                        size="sm"
                        tooltip="删除"
                        onClick={() => setPendingDelete(user)}
                      />
                    </HStack>
                  }
                />
              ))}
            </List>
          )}
        </VStack>
      </SettingsSection>

      <Dialog
        isOpen={createOpen}
        onOpenChange={setCreateOpen}
        purpose="form"
        width={DIALOG_WIDTH.md}
      >
        <Layout
          header={
            <DialogHeader title="新建用户" onOpenChange={setCreateOpen} />
          }
          content={
            <LayoutContent>
              <FormLayout direction="vertical">
                <TextInput
                  label="用户名"
                  value={createForm.username}
                  onChange={(v) =>
                    setCreateForm((prev) => ({ ...prev, username: v }))
                  }
                  isRequired
                  width="100%"
                  placeholder="登录用的用户名"
                />
                <TextInput
                  label="昵称"
                  value={createForm.name}
                  onChange={(v) =>
                    setCreateForm((prev) => ({ ...prev, name: v }))
                  }
                  width="100%"
                />
                <TextInput
                  label="初始密码"
                  type="password"
                  value={createForm.password}
                  onChange={(v) =>
                    setCreateForm((prev) => ({ ...prev, password: v }))
                  }
                  isRequired
                  width="100%"
                  placeholder="至少 6 位"
                  autoComplete="new-password"
                />
                <RadioList
                  label="角色"
                  value={String(createForm.role)}
                  onChange={(v) =>
                    setCreateForm((prev) => ({ ...prev, role: Number(v) }))
                  }
                >
                  <RadioListItem
                    value={String(USER_ROLE_USER)}
                    label="普通用户"
                  />
                  <RadioListItem
                    value={String(USER_ROLE_ADMIN)}
                    label="管理员"
                  />
                </RadioList>
              </FormLayout>
            </LayoutContent>
          }
          footer={
            <LayoutFooter hasDivider>
              <HStack gap={2} justify="end">
                <Button
                  label="取消"
                  variant="ghost"
                  onClick={() => setCreateOpen(false)}
                  isDisabled={busy}
                />
                <Button
                  label="创建"
                  variant="primary"
                  isLoading={busy}
                  isDisabled={!createForm.username.trim() || !createForm.password}
                  onClick={() => void handleCreate()}
                />
              </HStack>
            </LayoutFooter>
          }
        />
      </Dialog>

      <Dialog
        isOpen={editing !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setEditing(null);
        }}
        purpose="form"
        width={DIALOG_WIDTH.md}
      >
        <Layout
          header={
            <DialogHeader
              title={editing ? `编辑用户：${editing.username}` : '编辑用户'}
              onOpenChange={(open) => {
                if (!open && !busy) setEditing(null);
              }}
            />
          }
          content={
            <LayoutContent>
              <VStack gap={4}>
                <Text size="sm" color="secondary">
                  保存后该用户的登录 token 会被清空，需要重新登录。密码不在此处修改。
                </Text>
                <FormLayout direction="vertical">
                  <TextInput
                    label="昵称"
                    value={editForm.name}
                    onChange={(v) =>
                      setEditForm((prev) => ({ ...prev, name: v }))
                    }
                    width="100%"
                  />
                  <TextInput
                    label="邮箱"
                    value={editForm.mail}
                    onChange={(v) =>
                      setEditForm((prev) => ({ ...prev, mail: v }))
                    }
                    width="100%"
                  />
                  <RadioList
                    label="角色"
                    value={String(editForm.role)}
                    onChange={(v) =>
                      setEditForm((prev) => ({ ...prev, role: Number(v) }))
                    }
                  >
                    <RadioListItem
                      value={String(USER_ROLE_USER)}
                      label="普通用户"
                    />
                    <RadioListItem
                      value={String(USER_ROLE_ADMIN)}
                      label="管理员"
                    />
                  </RadioList>
                  <RadioList
                    label="状态"
                    value={String(editForm.status)}
                    onChange={(v) =>
                      setEditForm((prev) => ({ ...prev, status: Number(v) }))
                    }
                  >
                    <RadioListItem
                      value={String(USER_STATUS_ENABLED)}
                      label="启用"
                    />
                    <RadioListItem
                      value={String(USER_STATUS_DISABLED)}
                      label="禁用"
                    />
                  </RadioList>
                </FormLayout>
              </VStack>
            </LayoutContent>
          }
          footer={
            <LayoutFooter hasDivider>
              <HStack gap={2} justify="end">
                <Button
                  label="取消"
                  variant="ghost"
                  onClick={() => setEditing(null)}
                  isDisabled={busy}
                />
                <Button
                  label="保存"
                  variant="primary"
                  isLoading={busy}
                  onClick={() => void handleSaveEdit()}
                />
              </HStack>
            </LayoutFooter>
          }
        />
      </Dialog>

      <AlertDialog
        isOpen={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setPendingDelete(null);
        }}
        title="删除用户"
        description={`确认删除用户「${pendingDelete?.username ?? ''}」吗？此操作无法撤销。`}
        cancelLabel="取消"
        actionLabel="删除"
        isActionLoading={busy}
        onAction={() => void handleDelete()}
        width={DIALOG_WIDTH.md}
      />
    </VStack>
  );
}
