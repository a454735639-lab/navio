/**
 * 账号 service
 *
 * Navio 的账号模型：`/user/getInfo`（读）、`/user/updateInfo`（改昵称/头像）、
 * `/user/updatePassword`（改密码）。
 *
 * ⚠️ Navio **没有「改用户名」的接口**。管理员侧的 `panel/users/update` 虽然能改，
 * 但它会清空 token（把用户踢下线）并在响应里回传 bcrypt 哈希，前端拿去做
 * 二次提交会导致该账号永久无法登录。所以这里只暴露昵称与密码，不碰用户名。
 */

import { authApi } from '@/lib/navio/endpoints';
import { patchUser } from '@/lib/auth-store';

export interface AccountInfo {
  username: string;
  /** 昵称（Navio 的 User.name） */
  name: string;
  headImage: string;
  /** 是否管理员 */
  isAdmin: boolean;
}

export interface AccountUpdatePayload {
  name?: string;
  headImage?: string;
  currentPassword?: string;
  newPassword?: string;
}

export const accountApi = {
  /** 读取账号信息 */
  get: async (): Promise<AccountInfo> => {
    const user = await authApi.getInfo();
    return {
      username: user.username,
      name: user.name,
      headImage: user.headImage,
      isAdmin: user.role === 1,
    };
  },

  /**
   * 更新账号
   *
   * 昵称/头像走 `updateInfo`，密码走 `updatePassword`。
   * 两者可同时提交，先改资料再改密码，任一失败即中断。
   */
  update: async (payload: AccountUpdatePayload): Promise<void> => {
    const { name, headImage, currentPassword, newPassword } = payload;

    if (name !== undefined || headImage !== undefined) {
      await authApi.updateInfo(headImage ?? '', name ?? '');
      // 同步内存里的用户态，避免界面仍显示旧昵称
      if (name !== undefined) patchUser({ name });
      if (headImage !== undefined) patchUser({ headImage });
    }

    if (newPassword) {
      if (!currentPassword) throw new Error('请填写当前密码');
      await authApi.updatePassword(currentPassword, newPassword);
    }
  },
};
