'use client';

import { AnimatePresence, motion } from 'motion/react';
import { DoorClosed, DoorOpen } from 'lucide-react';
import { TAP_BUTTON, TRANSITION_FAST } from '../../../lib/motionTokens';
import styles from '../Studio.module.css';

export interface PorscheDoorToggleProps {
  open: boolean;
  onToggle: () => void;
  vehicleLabel?: string;
  className?: string;
}

export function PorscheDoorToggle({
  open,
  onToggle,
  vehicleLabel = 'xe',
  className = '',
}: PorscheDoorToggleProps) {
  return (
    <motion.button
      type="button"
      whileTap={TAP_BUTTON}
      onClick={onToggle}
      aria-pressed={open}
      aria-label={open ? `Đóng cửa ${vehicleLabel}` : `Mở cửa ${vehicleLabel}`}
      title={open ? 'Đóng hai cửa cánh xe' : 'Mở hai cửa cánh xe (45°)'}
      className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[2px] border px-3 py-1.5 text-xs font-semibold shadow-[0_4px_14px_rgb(0_0_0/28%)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:min-h-9 ${
        open
          ? `${styles.primary} text-white`
          : 'border-white/25 bg-carbon text-platinum hover:border-racing-red hover:bg-graphite'
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 shrink-0 rounded-full transition-colors ${
          open ? 'bg-white' : 'bg-racing-red'
        }`}
      />
      <span className="relative flex h-4 w-4 shrink-0 items-center justify-center">
        <AnimatePresence mode="popLayout" initial={false}>
          {open ? (
            <motion.span
              key="door-closed-icon"
              initial={{ opacity: 0, scale: 0.7, filter: 'blur(2px)' }}
              animate={{ opacity: 1, scale: 1, filter: 'blur(0px)', transition: TRANSITION_FAST }}
              exit={{ opacity: 0, scale: 0.7, filter: 'blur(2px)', transition: { duration: 0.12 } }}
              className="inline-flex"
            >
              <DoorClosed className="h-4 w-4" aria-hidden="true" />
            </motion.span>
          ) : (
            <motion.span
              key="door-open-icon"
              initial={{ opacity: 0, scale: 0.7, filter: 'blur(2px)' }}
              animate={{ opacity: 1, scale: 1, filter: 'blur(0px)', transition: TRANSITION_FAST }}
              exit={{ opacity: 0, scale: 0.7, filter: 'blur(2px)', transition: { duration: 0.12 } }}
              className="inline-flex"
            >
              <DoorOpen className="h-4 w-4" aria-hidden="true" />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      <span className="relative inline-grid min-w-[60px] text-left">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={open ? 'label-close' : 'label-open'}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0, transition: TRANSITION_FAST }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }}
            className="whitespace-nowrap"
          >
            {open ? 'Đóng cửa' : 'Mở cửa'}
          </motion.span>
        </AnimatePresence>
      </span>
    </motion.button>
  );
}
