import React from 'react';
import Link from 'next/link';
import { localizedHref } from '@/lib/localizedHref';

export default function LocalizedLink({ to, children, ...props }) {
  const href = localizedHref(to);

  if (typeof href === 'string' && (href.startsWith('//') || href.startsWith('http') || href.startsWith('mailto:') || href.startsWith('tel:'))) {
    return (
      <a href={href} {...props}>
        {children}
      </a>
    );
  }

  return (
    <Link href={href} {...props}>
      {children}
    </Link>
  );
}
