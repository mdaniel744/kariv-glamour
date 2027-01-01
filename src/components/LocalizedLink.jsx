'use client';
import React from 'react';
import Link from 'next/link';
import { useLanguage } from '@/lib/languageContext';

export default function LocalizedLink({ to, children, ...props }) {
  const { localePath } = useLanguage();
  const href = localePath(to);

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
