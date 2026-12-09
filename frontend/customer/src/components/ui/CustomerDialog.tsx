'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import styles from './CustomerJourneys.module.css';

const DIALOG_CLOSE_MS = 180;

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function CustomerDialog({
  titleId,
  onDismiss,
  busy = false,
  size = 'compact',
  children,
}: {
  titleId: string;
  onDismiss: () => void;
  busy?: boolean;
  size?: 'compact' | 'checkout' | 'wide';
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const latestOnDismiss = useRef(onDismiss);
  const latestBusy = useRef(busy);
  const [isClosing, setIsClosing] = useState(false);

  latestOnDismiss.current = onDismiss;
  latestBusy.current = busy;

  const requestDismiss = useCallback(() => {
    if (latestBusy.current || closeTimerRef.current !== null) return;
    if (prefersReducedMotion()) {
      latestOnDismiss.current();
      return;
    }
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      latestOnDismiss.current();
    }, DIALOG_CLOSE_MS);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const trigger = document.activeElement;
    if (!dialog.open) {
      dialog.showModal();
    }
    dialog.querySelector<HTMLElement>('[data-dialog-focus]')?.focus();
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      const active = document.activeElement;
      const shouldRestore =
        dialog.contains(active) ||
        active === document.body ||
        active === document.documentElement ||
        active === null;
      if (dialog.open) {
        dialog.close();
      }
      if (
        shouldRestore &&
        trigger instanceof HTMLElement &&
        trigger.isConnected &&
        !trigger.closest('dialog:not([open])')
      ) {
        trigger.focus();
      }
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={styles.dialog}
      data-size={size}
      data-closing={isClosing ? 'true' : undefined}
      onCancel={(event) => {
        event.preventDefault();
        requestDismiss();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) requestDismiss();
      }}
    >
      {children}
    </dialog>
  );
}
