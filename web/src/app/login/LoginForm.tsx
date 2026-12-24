'use client';

import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { FormLayout } from '@astryxdesign/core/FormLayout';
import { Spinner } from '@astryxdesign/core/Spinner';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BrandMark } from '@/components/layout/BrandMark';
import { BrandTitle } from '@/components/layout/BrandTitle';
import { login } from '@/lib/auth-store';
import { NavioError } from '@/lib/navio/client';
import { authApi } from '@/lib/navio/endpoints';
import { CODE_CAPTCHA_ERROR, CODE_INCORRECT_CREDENTIALS } from '@/lib/navio/types';
import { usePreferences } from '@/lib/preferences';
import { useSiteSetting } from '@/lib/site-setting';

/**
 * 登录表单
 *
 * 从 NavDeck 的 NextAuth 版本改写为 Navio 的 token 流程：
 *   - 提交调 `login()` → 拿到 token 存 localStorage；
 *   - 支持 Navio 的图形验证码（站点设置 `isEnableLoginCaptcha` 开启时）；
 *   - 成功后回跳 `?next=`（由 `client.ts` 在 401 时写入）。
 *
 * 视觉保持 NavDeck 原样：居中毛玻璃卡片 + 品牌标识 + 表单。
 */
export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const prefs = usePreferences();
  const site = useSiteSetting();

  // client.ts 用 ?next= 记录被拦截前的地址（而不是 NextAuth 的 callbackUrl）
  const next = params.get('next') || params.get('callbackUrl') || '/';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [captcha, setCaptcha] = useState('');
  const [captchaSeed, setCaptchaSeed] = useState(() => Date.now());
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [touched, setTouched] = useState({ username: false, password: false });

  const needCaptcha = site.isEnableLoginCaptcha;

  // 记住上次用户名：Navio Vue 版有这个行为，迁移时保留
  useEffect(() => {
    try {
      const remembered = window.localStorage.getItem('{{A2A_2dbf6ac8f31e6d2b2f6d5b0a9b3c7e41}}');
      if (remembered) setUsername(remembered);
    } catch {}
  }, []);

  const usernameError = touched.username && !username.trim() ? '请输入用户名' : '';
  const passwordError = touched.password && !password.trim() ? '请输入密码' : '';
  const captchaError = needCaptcha && !captcha.trim() ? '请输入验证码' : '';

  const canSubmit =
    !isLoading &&
    username.trim().length > 0 &&
    password.trim().length > 0 &&
    (!needCaptcha || captcha.trim().length > 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ username: true, password: true });
    if (!canSubmit) return;

    setIsLoading(true);
    setError('');
    try {
      await login(username.trim(), password);
      try {
        window.localStorage.setItem('{{A2A_2dbf6ac8f31e6d2b2f6d5b0a9b3c7e41}}', username.trim());
      } catch {}
      // 用整页跳转而非 router.push：确保所有 SWR 缓存与内存态从零重建，
      // 避免上一个账号的偏好残留（token 已换，缓存 key 相同会串数据）
      window.location.replace(next);
    } catch (err) {
      if (err instanceof NavioError) {
        if (err.code === CODE_INCORRECT_CREDENTIALS) setError('用户名或密码错误');
        else if (err.code === CODE_CAPTCHA_ERROR) setError('验证码错误');
        else setError(err.message || '登录失败');
      } else {
        setError('登录失败，请重试');
      }
      // 验证码一次一用，失败后必须换一张
      if (needCaptcha) setCaptchaSeed(Date.now());
      setCaptcha('');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center p-8">
      <Card className="p-8 w-full max-w-sm flex flex-col gap-6">
        <div className="flex flex-col items-center gap-3">
          <BrandMark size="lg" logo={prefs.brand.logo} aria-label={prefs.brand.title} />
          <h1 className="brand-title brand-title-lg">
            <BrandTitle title={prefs.brand.title} />
          </h1>
          <p className="text-secondary text-sm">请登录以继续</p>
        </div>
        <form onSubmit={handleSubmit}>
          <FormLayout direction="vertical">
            <TextInput
              label="用户名"
              value={username}
              onChange={(v) => setUsername(v)}
              onBlur={() => setTouched((t) => ({ ...t, username: true }))}
              htmlName="username"
              autoComplete="username"
              isRequired
              hasAutoFocus
              placeholder="请输入用户名"
              status={usernameError ? { type: 'error', message: usernameError } : undefined}
            />
            <TextInput
              label="密码"
              type="password"
              value={password}
              onChange={(v) => setPassword(v)}
              onBlur={() => setTouched((t) => ({ ...t, password: true }))}
              htmlName="password"
              autoComplete="current-password"
              isRequired
              placeholder="请输入密码"
              status={passwordError ? { type: 'error', message: passwordError } : undefined}
            />
            {needCaptcha && (
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <TextInput
                    label="验证码"
                    value={captcha}
                    onChange={(v) => setCaptcha(v)}
                    htmlName="captcha"
                    autoComplete="off"
                    isRequired
                    placeholder="请输入验证码"
                    status={captchaError ? { type: 'error', message: captchaError } : undefined}
                  />
                </div>
                {/* 验证码是图片接口（GET），不是 JSON，用原生 img 直接请求 */}
                <button
                  type="button"
                  onClick={() => setCaptchaSeed(Date.now())}
                  className="h-10 shrink-0 overflow-hidden rounded-md border border-border"
                  aria-label="刷新验证码"
                >
                  <img
                    src={`${authApi.captchaImageUrl(120, 40)}&_=${captchaSeed}`}
                    alt="验证码"
                    className="h-10 w-[120px] object-cover"
                  />
                </button>
              </div>
            )}
            {error && (
              <p className="text-error text-sm" role="alert">
                {error}
              </p>
            )}
            <Button
              label="登录"
              type="submit"
              variant="primary"
              width="100%"
              isLoading={isLoading}
              isDisabled={!canSubmit}
            />
          </FormLayout>
        </form>
      </Card>
    </main>
  );
}

/** 登录表单 Suspense fallback */
export function LoginFormFallback() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-8">
      <Card className="p-8 w-full max-w-sm flex flex-col items-center gap-4">
        <Spinner size="lg" />
        <p className="text-secondary text-sm">加载中…</p>
      </Card>
    </main>
  );
}
