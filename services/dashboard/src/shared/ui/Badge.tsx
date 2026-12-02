import type { ReactNode } from 'react';

export function Badge({ tone, children }: { tone: 'wait' | 'ok' | 'bad' | 'muted'; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}
