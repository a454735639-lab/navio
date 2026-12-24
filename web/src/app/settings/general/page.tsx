'use client';

import { Banner } from '@astryxdesign/core/Banner';
import { FormLayout } from '@astryxdesign/core/FormLayout';
import { TextInput } from '@astryxdesign/core/TextInput';
import { VStack } from '@astryxdesign/core/VStack';
import { useEffect, useState } from 'react';
import { HydrationGate } from '@/app/settings/_components/HydrationGate';
import { AccountForm } from '@/components/settings/AccountForm';
import { type FormMessage, FormSaveBar } from '@/components/settings/FormSaveBar';
import { PasswordForm } from '@/components/settings/PasswordForm';
import { SettingsSection } from '@/components/settings/SettingsSection';
import { SwitchSettingRow } from '@/components/settings/SwitchSettingRow';
import { useIsAdmin } from '@/lib/auth-store';
import { hydrateSiteSetting, saveSiteSetting, useSiteSetting } from '@/lib/site-setting';

interface SiteFormState {
  title: string;
  loginBackgroundUrl: string;
  isEnableLoginCaptcha: boolean;
}

/**
 * 通用设置页
 *
 * - 站点设置：标题 / 登录背景 / 验证码开关，走 `saveSiteSetting`（仅管理员可改）
 * - 账号与密码：复用 `AccountForm` / `PasswordForm`（所有登录用户均可改自己）
 */
export default function GeneralSettingsPage() {
  // 水合完成前不渲染表单，避免 useState 记住默认值
  return (
    <HydrationGate hydrate={hydrateSiteSetting}>
      <VStack gap={6} width="100%">
        <SiteSettingSection />
        <AccountForm />
        <PasswordForm />
      </VStack>
    </HydrationGate>
  );
}

function SiteSettingSection() {
  const isAdmin = useIsAdmin();
  const setting = useSiteSetting();
  const [form, setForm] = useState<SiteFormState>({
    title: setting.title,
    loginBackgroundUrl: setting.loginBackgroundUrl,
    isEnableLoginCaptcha: setting.isEnableLoginCaptcha,
  });
  const [saved, setSaved] = useState<SiteFormState>(form);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<FormMessage | null>(null);

  // 管理员可能从别处改过站点设置（如刷新后水合完成），同步一次表单基线
  useEffect(() => {
    const next = {
      title: setting.title,
      loginBackgroundUrl: setting.loginBackgroundUrl,
      isEnableLoginCaptcha: setting.isEnableLoginCaptcha,
    };
    setForm(next);
    setSaved(next);
  }, [setting.title, setting.loginBackgroundUrl, setting.isEnableLoginCaptcha]);

  const isDirty =
    form.title !== saved.title ||
    form.loginBackgroundUrl !== saved.loginBackgroundUrl ||
    form.isEnableLoginCaptcha !== saved.isEnableLoginCaptcha;

  const handleSave = async () => {
    if (!isAdmin || !isDirty) return;
    setSaving(true);
    setMessage(null);
    try {
      // saveSiteSetting 内部先合并当前 setting 再整体提交，避免清空 favicoUrl 等字段
      await saveSiteSetting({
        title: form.title.trim(),
        loginBackgroundUrl: form.loginBackgroundUrl.trim(),
        isEnableLoginCaptcha: form.isEnableLoginCaptcha,
      });
      setSaved(form);
      setMessage({ type: 'success', text: '站点设置已保存' });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : '保存失败',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsSection
      title="站点设置"
      description="站点标题、登录页背景与登录验证码"
    >
      <VStack gap={5}>
        {!isAdmin && (
          <Banner
            status="info"
            title="仅管理员可修改"
            description="当前账号不是管理员，以下站点设置只读。"
          />
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave();
          }}
        >
          <VStack gap={5}>
            <FormLayout>
              <TextInput
                label="站点标题"
                description="显示在浏览器标签与登录页"
                value={form.title}
                onChange={(v) => setForm((prev) => ({ ...prev, title: v }))}
                isDisabled={!isAdmin || saving}
                width="100%"
                isRequired
              />
              <TextInput
                label="登录背景地址"
                description="图片 URL；留空则使用主题默认背景"
                value={form.loginBackgroundUrl}
                onChange={(v) =>
                  setForm((prev) => ({ ...prev, loginBackgroundUrl: v }))
                }
                isDisabled={!isAdmin || saving}
                width="100%"
                placeholder="https://example.com/bg.jpg"
              />
            </FormLayout>

            <SwitchSettingRow
              label="登录验证码"
              description="开启后登录页需要输入图形验证码"
              switchLabel="启用登录验证码"
              checked={form.isEnableLoginCaptcha}
              onChange={(checked) =>
                setForm((prev) => ({ ...prev, isEnableLoginCaptcha: checked }))
              }
            />

            {isAdmin && (
              <FormSaveBar
                message={message}
                isDirty={isDirty}
                saving={saving}
                onReset={() => {
                  setForm(saved);
                  setMessage(null);
                }}
              />
            )}
          </VStack>
        </form>
      </VStack>
    </SettingsSection>
  );
}
