'use client';

import { useEffect } from 'react';

// The page scrolls on <html> (globals.css sets `overflow-x: clip` on html, which makes
// <html> the viewport scroller), so locking only <body> has no effect. Lock both.
// Ref-counted so stacked overlays don't unlock the page while another is still open.
let lockCount = 0;
let saved: { htmlOverflow: string; bodyOverflow: string; htmlGutter: string } | null = null;

function lock() {
  lockCount += 1;
  if (lockCount > 1) return;
  const html = document.documentElement;
  const body = document.body;
  saved = {
    htmlOverflow: html.style.overflow,
    bodyOverflow: body.style.overflow,
    htmlGutter: html.style.scrollbarGutter,
  };
  // Keep the scrollbar's space reserved so the layout doesn't shift sideways.
  if (html.scrollHeight > html.clientHeight) html.style.scrollbarGutter = 'stable';
  html.style.overflow = 'hidden';
  body.style.overflow = 'hidden';
}

function unlock() {
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount > 0 || !saved) return;
  const html = document.documentElement;
  html.style.overflow = saved.htmlOverflow;
  html.style.scrollbarGutter = saved.htmlGutter;
  document.body.style.overflow = saved.bodyOverflow;
  saved = null;
}

/** Prevents the background page from scrolling while `active` is true. */
export function useScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    lock();
    return unlock;
  }, [active]);
}

/**
 * Render inside an overlay's portal (which only mounts while the overlay is open) to lock
 * page scroll. Used by the shadcn Dialog/AlertDialog/Sheet/Drawer content components.
 */
export function PageScrollLock() {
  useScrollLock(true);
  return null;
}
