'use client';

import { useEffect, useRef, useState } from 'react';

/** Sticky list of the services on the page; marks the one being read. */
export function ServiceIndex({ label, items }: { label: string; items: { id: string; name: string }[] }) {
  const [on, setOn] = useState(items[0].id);
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setOn(e.target.id)), { rootMargin: '-45% 0px -50% 0px' });
    items.forEach((i) => {
      const el = document.getElementById(i.id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [items]);
  // on narrow screens the list is a strip: keep the current name in sight
  useEffect(() => {
    const n = nav.current;
    const a = n?.querySelector<HTMLElement>('[aria-current]');
    if (n && a && n.scrollWidth > n.clientWidth) {
      const [r, b] = [a.getBoundingClientRect(), n.getBoundingClientRect()];
      const rtl = getComputedStyle(n).direction === 'rtl';
      n.scrollBy({ left: rtl ? r.right - b.right + 20 : r.left - b.left - 20, behavior: 'smooth' });
    }
  }, [on]);
  return (
    <nav ref={nav} className="svc-index" aria-label={label}>
      <ul>
        {items.map((i) => (
          <li key={i.id}>
            <a href={`#${i.id}`} aria-current={on === i.id ? 'true' : undefined}>{i.name}</a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
