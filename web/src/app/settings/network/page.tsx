'use client';

import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { FormLayout } from '@astryxdesign/core/FormLayout';
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList';
import { NumberInput } from '@astryxdesign/core/NumberInput';
import { RadioList, RadioListItem } from '@astryxdesign/core/RadioList';
import { Text } from '@astryxdesign/core/Text';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import { VStack } from '@astryxdesign/core/VStack';
import { useEffect, useState } from 'react';
import {
  type FormMessage,
  FormSaveBar,
} from '@/components/settings/FormSaveBar';
import { SettingsSection } from '@/components/settings/SettingsSection';
import { SwitchSettingRow } from '@/components/settings/SwitchSettingRow';
import { useIsAdmin } from '@/lib/auth-store';
import {
  PROBE_PROVIDER_ACME,
  PROBE_PROVIDER_PATH,
  PROBE_PROVIDER_UPLOAD,
} from '@/lib/navio/types';
import { probeApi } from '@/lib/navio/endpoints';
import type {
  ProbeConfigView,
  ProbeTestResult,
} from '@/lib/navio/types';

interface ProbeFormState {
  enabled: boolean;
  port: number;
  bindAddr: string;
  provider: string;
  certPath: string;
  keyPath: string;
  acmeEmail: string;
  acmeDomains: string;
  dnsProvider: string;
  dnsToken: string;
  staging: boolean;
}

const EMPTY_FORM: ProbeFormState = {
  enabled: false,
  port: 443,
  bindAddr: '',
  provider: PROBE_PROVIDER_PATH,
  certPath: '',
  keyPath: '',
  acmeEmail: '',
  acmeDomains: '',
  dnsProvider: '',
  dnsToken: '',
  staging: false,
};

function viewToForm(view: ProbeConfigView | null): ProbeFormState {
  const c = view?.config;
  if (!c) return EMPTY_FORM;
  return {
    enabled: Boolean(c.enabled),
    port: Number(c.port) || 443,
    bindAddr: c.bindAddr ?? '',
    provider: c.provider || PROBE_PROVIDER_PATH,
    certPath: c.certPath ?? '',
    keyPath: c.keyPath ?? '',
    acmeEmail: c.acmeEmail ?? '',
    acmeDomains: Array.isArray(c.acmeDomains) ? c.acmeDomains.join('\n') : '',
    dnsProvider: c.dnsProvider ?? '',
    // dnsTokenEnc 永不回传明文，表单留空表示「保留原值」
    dnsToken: '',
    staging: Boolean(c.staging),
  };
}

/**
 * 网络探针设置页（Navio 招牌功能，仅管理员）
 *
 * 探针用于首页内网/外网自动判定：在本机监听一个 HTTPS 端口，
 * 浏览器按探针是否可达决定卡片跳转 `lanUrl` 还是 `url`。
 *
 * ⚠️ 关键坑：
 * - `GET /panel/network/probe` 的 `dnsTokenEnc` 为加密串且永不回传明文，
 *   所以 DNS Token 输入框占位必须是「留空则保留原值」，提交时空串不带上；
 * - `POST /panel/network/probe/test` 会触发实际证书签发/加载，不能当成只读探测。
 */
export default function NetworkProbeSettingsPage() {
  const isAdmin = useIsAdmin();
  if (!isAdmin) {
    return (
      <Banner
        status="info"
        title="仅管理员可访问"
        description="网络探针配置与证书测试需要管理员权限。"
      />
    );
  }
  return <NetworkProbeContent />;
}

function NetworkProbeContent() {
  const [form, setForm] = useState<ProbeFormState>(EMPTY_FORM);
  const [saved, setSaved] = useState<ProbeFormState>(EMPTY_FORM);
  const [hasToken, setHasToken] = useState(false);
  const [cert, setCert] = useState<ProbeConfigView['cert']>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState<FormMessage | null>(null);
  const [testResult, setTestResult] = useState<ProbeTestResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    probeApi
      .get()
      .then((view) => {
        if (cancelled) return;
        const next = viewToForm(view);
        setForm(next);
        setSaved(next);
        setHasToken(Boolean(view?.hasToken));
        setCert(view?.cert ?? {});
      })
      .catch((err) => {
        if (!cancelled) {
          setMessage({
            type: 'error',
            text: err instanceof Error ? err.message : '读取探针配置失败',
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const isDirty =
    form.enabled !== saved.enabled ||
    form.port !== saved.port ||
    form.bindAddr !== saved.bindAddr ||
    form.provider !== saved.provider ||
    form.certPath !== saved.certPath ||
    form.keyPath !== saved.keyPath ||
    form.acmeEmail !== saved.acmeEmail ||
    form.acmeDomains !== saved.acmeDomains ||
    form.dnsProvider !== saved.dnsProvider ||
    form.dnsToken !== saved.dnsToken ||
    form.staging !== saved.staging;

  const handleSave = async () => {
    if (!isDirty) return;
    setSaving(true);
    setMessage(null);
    try {
      const domains = form.acmeDomains
        .split(/[\n,，]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      await probeApi.save({
        enabled: form.enabled,
        port: form.port,
        bindAddr: form.bindAddr.trim() || undefined,
        provider: form.provider,
        certPath: form.certPath.trim(),
        keyPath: form.keyPath.trim(),
        acmeEmail: form.acmeEmail.trim() || undefined,
        acmeDomains: domains,
        dnsProvider: form.dnsProvider.trim() || undefined,
        // 空串表示保留服务端已加密保存的 Token，绝不回传 dnsTokenEnc
        dnsToken: form.dnsToken.trim() || undefined,
        staging: form.staging,
      });
      const next = { ...form, dnsToken: '' };
      setForm(next);
      setSaved(next);
      if (form.dnsToken.trim()) setHasToken(true);
      setMessage({ type: 'success', text: '探针配置已保存' });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : '保存失败',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setMessage(null);
    setTestResult(null);
    try {
      const result = await probeApi.test();
      setTestResult(result);
      setCert(result.cert ?? {});
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : '探针测试失败',
      });
    } finally {
      setTesting(false);
    }
  };

  const activeCert = testResult?.cert ?? cert;
  const isAcme = form.provider === PROBE_PROVIDER_ACME;

  return (
    <VStack gap={6} width="100%">
      <SettingsSection
        title="网络探针"
        description="配置 HTTPS 探针以自动判定内外网；端口与证书变更后需测试生效"
        actions={
          <Button
            label="测试探针"
            variant="secondary"
            size="sm"
            isLoading={testing}
            onClick={() => void handleTest()}
          />
        }
      >
        <VStack gap={5}>
          {loading ? (
            <Text size="sm" color="secondary">
              正在读取探针配置…
            </Text>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSave();
              }}
            >
              <VStack gap={5}>
                <SwitchSettingRow
                  label="启用探针"
                  description="关闭后浏览器仅按网络模式手动判定"
                  switchLabel="启用网络探针"
                  checked={form.enabled}
                  onChange={(checked) =>
                    setForm((prev) => ({ ...prev, enabled: checked }))
                  }
                />

                <FormLayout>
                  <NumberInput
                    label="监听端口"
                    description="探针 HTTPS 服务监听的端口，范围 1–65535"
                    value={form.port}
                    onChange={(value) =>
                      setForm((prev) => ({ ...prev, port: value }))
                    }
                    min={1}
                    max={65535}
                    isIntegerOnly
                    isWheelEnabled={false}
                    size="md"
                    width="100%"
                    isRequired
                  />
                  <TextInput
                    label="监听地址"
                    description="留空则监听所有网卡（0.0.0.0）"
                    value={form.bindAddr}
                    onChange={(v) =>
                      setForm((prev) => ({ ...prev, bindAddr: v }))
                    }
                    placeholder="0.0.0.0"
                    width="100%"
                  />
                </FormLayout>

                <RadioList
                  label="证书来源"
                  description="path 用本地证书文件；upload 用上传的证书；acme 自动签发"
                  value={form.provider}
                  onChange={(value) =>
                    setForm((prev) => ({ ...prev, provider: value }))
                  }
                >
                  <RadioListItem
                    value={PROBE_PROVIDER_PATH}
                    label="本地路径（path）"
                    description="由服务端读取 certPath / keyPath 指定的文件"
                  />
                  <RadioListItem
                    value={PROBE_PROVIDER_UPLOAD}
                    label="上传证书（upload）"
                    description="使用已上传到服务端的证书文件"
                  />
                  <RadioListItem
                    value={PROBE_PROVIDER_ACME}
                    label="自动签发（acme）"
                    description="通过 ACME DNS-01 质询自动申请并续期证书"
                  />
                </RadioList>

                {!isAcme && (
                  <FormLayout>
                    <TextInput
                      label="证书路径"
                      value={form.certPath}
                      onChange={(v) =>
                        setForm((prev) => ({ ...prev, certPath: v }))
                      }
                      placeholder="/path/to/cert.pem"
                      width="100%"
                    />
                    <TextInput
                      label="私钥路径"
                      value={form.keyPath}
                      onChange={(v) =>
                        setForm((prev) => ({ ...prev, keyPath: v }))
                      }
                      placeholder="/path/to/key.pem"
                      width="100%"
                    />
                  </FormLayout>
                )}

                {isAcme && (
                  <VStack gap={4}>
                    <FormLayout>
                      <TextInput
                        label="ACME 邮箱"
                        description="证书到期提醒与 ACME 账户注册邮箱"
                        value={form.acmeEmail}
                        onChange={(v) =>
                          setForm((prev) => ({ ...prev, acmeEmail: v }))
                        }
                        placeholder="admin@example.com"
                        width="100%"
                      />
                      <TextArea
                        label="ACME 域名列表"
                        description="每行一个域名，也可用逗号分隔"
                        value={form.acmeDomains}
                        onChange={(v) =>
                          setForm((prev) => ({ ...prev, acmeDomains: v }))
                        }
                        placeholder={'nav.example.com\nprobe.example.com'}
                        rows={3}
                        width="100%"
                      />
                      <TextInput
                        label="DNS 提供商"
                        description="用于 DNS-01 质询的提供商标识"
                        value={form.dnsProvider}
                        onChange={(v) =>
                          setForm((prev) => ({ ...prev, dnsProvider: v }))
                        }
                        placeholder="如 cloudflare"
                        width="100%"
                      />
                      <TextInput
                        label="DNS Token"
                        type="password"
                        description={
                          hasToken
                            ? '服务端已保存加密 Token；修改时填新值，不填则保持原值。'
                            : 'Token 以加密形式存储，接口永不回传明文。'
                        }
                        placeholder="留空则保留原值"
                        value={form.dnsToken}
                        onChange={(v) =>
                          setForm((prev) => ({ ...prev, dnsToken: v }))
                        }
                        autoComplete="new-password"
                        width="100%"
                      />
                    </FormLayout>
                    <SwitchSettingRow
                      label="Staging 环境"
                      description="使用 Let's Encrypt 测试环境签发，不受正式配额限制"
                      switchLabel="使用 Staging 环境"
                      checked={form.staging}
                      onChange={(checked) =>
                        setForm((prev) => ({ ...prev, staging: checked }))
                      }
                    />
                  </VStack>
                )}

                <FormSaveBar
                  message={message}
                  isDirty={isDirty}
                  saving={saving}
                  onReset={() => {
                    setForm(saved);
                    setMessage(null);
                  }}
                />
              </VStack>
            </form>
          )}
        </VStack>
      </SettingsSection>

      <SettingsSection
        title="证书状态"
        description="「测试探针」会触发证书加载或签发，请确认域名与 DNS 配置后再执行"
      >
        <VStack gap={4}>
          {activeCert.lastError ? (
            <Banner
              status="error"
              title="证书异常"
              description={activeCert.lastError}
            />
          ) : null}
          <MetadataList>
            <MetadataListItem label="签发者">
              {activeCert.issuer || '—'}
            </MetadataListItem>
            <MetadataListItem label="到期时间">
              {activeCert.notAfter || '—'}
            </MetadataListItem>
            <MetadataListItem label="证书来源">
              {activeCert.provider || form.provider}
            </MetadataListItem>
            <MetadataListItem label="监听端口">
              {testResult?.port ?? form.port}
            </MetadataListItem>
          </MetadataList>
          {testResult && (
            <Text size="xsm" color="secondary">
              测试完成于本地时间 {new Date().toLocaleTimeString('zh-CN')}
              {testResult.info && Object.keys(testResult.info).length > 0
                ? ` · 返回 ${Object.keys(testResult.info).length} 项附加信息`
                : ''}
            </Text>
          )}
        </VStack>
      </SettingsSection>
    </VStack>
  );
}
