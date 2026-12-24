/**
 * 登录态（客户端）
 *
 * 替代 NavDeck 的 NextAuth。
 *
 * Navio 的鉴权模型很简单：
 *   - `POST /api/login` 返回 `{ userInfo, token }`；
 *   - 之后每个请求带 `token` header；
 *   - 没有 refresh 接口，token 靠后端缓存隐式滑动续期，过期返回 code 1001。
 *
 * 所以前端只需要：存 token（`lib/navio/client` 负责）+ 记住当前用户 + 判断是否管理员。
 */

import { useSyncExternalStore } from 'react';
import { getToken, setToken } from '@/lib/navio/client';
import { authApi } from '@/lib/navio/endpoints';
import { USER_ROLE_ADMIN, type User } from '@/lib/navio/types';

export interface AuthState {
  user: User | null;
  /** 是否已尝试过恢复登录态（用于区分「加载中」与「确实未登录」） */
  ready: boolean;
  /** 是否已登录（有 token 且 getInfo 成功） */
  authenticated: boolean;
}

const EMPTY: AuthState = { user: null, ready: false, authenticated: false };

let state: AuthState = EMPTY;
let hydratePromise: Promise<AuthState> | null = null;

const listeners = new Set<() => void>();

function emit(): void {
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): AuthState {
  return state;
}

function getServerSnapshot(): AuthState {
  return EMPTY;
}

/**
 * 恢复登录态
 *
 * 有 token 就调 `getInfo` 验一下（顺便拿到角色判断是否管理员）。
 * token 失效时 `client` 层会自动清 token 并跳登录页。
 */
export function hydrateAuth(force = false): Promise<AuthState> {
  if (state.ready && !force) return Promise.resolve(state);
  if (hydratePromise) return hydratePromise;

  const token = getToken();
  if (!token) {
    state = { user: null, ready: true, authenticated: false };
    emit();
    return Promise.resolve(state);
  }

  hydratePromise = authApi
    .getInfo()
    .then((user) => {
      state = { user, ready: true, authenticated: true };
      emit();
      return state;
    })
    .catch((err) => {
      // 1000/1001 由 client 层处理（已清 token + 跳登录）；其他错误同样视为未登录
      console.warn('[auth] 恢复登录态失败', err);
      state = { user: null, ready: true, authenticated: false };
      emit();
      return state;
    })
    .finally(() => {
      hydratePromise = null;
    });

  return hydratePromise;
}

/** 登录 */
export async function login(username: string, password: string): Promise<User> {
  const result = await authApi.login({ username, password });
  setToken(result.token);
  state = { user: result.userInfo, ready: true, authenticated: true };
  emit();
  return result.userInfo;
}

/**
 * 登出
 *
 * 显式把 token 传给后端（`clearTokenOnAuthError: false`），
 * 这样即使本地已经清了 token 也能通知服务端注销会话。
 */
export async function logout(): Promise<void> {
  const token = getToken();
  try {
    if (token) await authApi.logout(token);
  } catch (err) {
    console.warn('[auth] 登出接口失败，忽略并本地清理', err);
  } finally {
    setToken(null);
    state = { user: null, ready: true, authenticated: false };
    emit();
  }
}

/** 更新本地缓存的用户信息（改昵称/头像后同步界面） */
export function patchUser(patch: Partial<User>): void {
  if (!state.user) return;
  state = { ...state, user: { ...state.user, ...patch } };
  emit();
}

/** 是否管理员 */
export function isAdmin(user: User | null = state.user): boolean {
  return user?.role === USER_ROLE_ADMIN;
}

/** 订阅登录态 */
export function useAuth(): AuthState {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** 只读获取（非组件环境） */
export function getAuth(): AuthState {
  return state;
}

/** 当前用户是否管理员（组件内用） */
export function useIsAdmin(): boolean {
  const { user } = useAuth();
  return isAdmin(user);
}
