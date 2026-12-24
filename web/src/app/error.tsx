'use client';

import { Button } from '@astryxdesign/core/Button';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { useEffect, useState } from 'react';

/**
 * 全局错误边界
 *
 * 捕获任何未处理的渲染错误，避免用户看到 Next.js 默认红色错误页。
 * 默认展示错误摘要（含 message），可展开堆栈，便于部署后直接定位问题。
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [showStack, setShowStack] = useState(false);

  useEffect(() => {
    console.error('页面渲染错误', error);
  }, [error]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <Heading level={1} className="text-xl font-semibold">
        出错了
      </Heading>
      <Text className="text-secondary">页面加载时发生错误，请稍后重试。</Text>
      {(error.message || error.digest) && (
        <pre className="max-w-[720px] overflow-auto rounded-panel bg-error/10 p-3 text-left text-sm text-error">
          {error.message || error.digest}
        </pre>
      )}
      {error.stack && (
        <button
          type="button"
          onClick={() => setShowStack((v) => !v)}
          className="text-xs text-secondary underline"
        >
          {showStack ? '收起堆栈' : '展开堆栈'}
        </button>
      )}
      {showStack && error.stack && (
        <pre className="max-w-[720px] max-h-[320px] overflow-auto rounded-panel bg-surface p-3 text-left text-xs text-secondary">
          {error.stack}
        </pre>
      )}
      <Button label="重试" variant="primary" onClick={() => reset()} />
    </main>
  );
}
