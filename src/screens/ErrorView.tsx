import { errorText } from '../protocol/errors';
import type { AnyErrorCode } from '../protocol/types';
import { EmptyState } from '../ui/components';

/** An error with its explanation and, where it can help, Try again. Never a bare code. */
export function ErrorView({ code, onRetry }: { code: AnyErrorCode; onRetry?: () => void }) {
  const t = errorText(code);
  return (
    <EmptyState
      alert
      tone="deny"
      icon={code === 'locked' ? 'lock' : 'alert'}
      title={t.title}
      detail={t.detail}
      action={t.retry && onRetry ? { label: 'Try again', icon: 'retry', onPress: onRetry } : undefined}
    />
  );
}
