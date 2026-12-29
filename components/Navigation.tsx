'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const links = [
  { href: '/campaigns', label: 'Campaigns' },
  { href: '/legislation', label: 'Legislation' },
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/profile', label: 'Profile' },
  { href: '/feedback', label: 'Feedback' },

  { href: '/ratification', label: 'Ratification' },
  { href: '/advocate/dashboard', label: 'Advocate' },
  { href: '/admin', label: 'Admin' },
];

export default function Navigation() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        toggleRef.current?.focus();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  return (
    <div className="navigation-shell">
      <button
        ref={toggleRef}
        className="nav-toggle"
        type="button"
        aria-controls="primary-navigation"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {open ? 'Close menu' : 'Menu'}
      </button>
      <nav
        id="primary-navigation"
        className="site-navigation"
        aria-label="Main navigation"
        data-open={open}
      >
        {links.map((link) => {
          const active = pathname === link.href;
          const inSection = (link.href === '/campaigns' && pathname.startsWith('/campaigns/'))
            || (link.href === '/legislation' && pathname.startsWith('/legislation/'))
            || (link.href === '/advocate/dashboard' && pathname.startsWith('/advocate/'));

          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? 'page' : inSection ? 'location' : undefined}
              style={inSection && !active ? { color: 'var(--ink)', fontWeight: 700 } : undefined}
              onClick={() => setOpen(false)}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
