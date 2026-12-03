'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';

/**
 * Shows a toast for a result that arrived in the URL (e.g. after an OAuth redirect), then removes the query
 * so a reload does not show it again. Only fixed, server-chosen texts are passed in, never URL text.
 */
export function UrlToast({ tone, title, description }: { tone: 'ok' | 'error' | 'info'; title: string; description?: string }) {
  const router = useRouter();
  const path = usePathname();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const show = tone === 'ok' ? toast.success : tone === 'error' ? toast.error : toast;
    show(title, { description });
    router.replace(path, { scroll: false });
  }, [tone, title, description, router, path]);
  return null;
}
