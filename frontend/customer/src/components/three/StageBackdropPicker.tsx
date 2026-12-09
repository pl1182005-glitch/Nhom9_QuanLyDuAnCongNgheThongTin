'use client';

import { useRef, type KeyboardEvent } from 'react';
import { STAGE_BACKDROPS, type StageBackdropId } from './stageBackdrop';
import styles from './StageBackdrop.module.css';

export interface StageBackdropPickerProps {
  value: StageBackdropId;
  onChange: (next: StageBackdropId) => void;
  className?: string;
}

export function StageBackdropPicker({
  value,
  onChange,
  className = '',
}: StageBackdropPickerProps) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLButtonElement>) => {
    const count = STAGE_BACKDROPS.length;
    if (count === 0) return;

    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % count;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + count) % count;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = count - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();

    const target = STAGE_BACKDROPS[nextIndex];
    buttonRefs.current[nextIndex]?.focus();
    if (target && target.id !== value) {
      onChange(target.id);
    }
  };

  return (
    <div
      role="group"
      aria-label="Ảnh nền"
      className={`${styles.picker} flex-wrap px-2 py-1 ${className}`.trim()}
    >
      <span className={`${styles.pickerLabel} px-1`}>Ảnh nền</span>
      <div className="flex items-center gap-1">
        {STAGE_BACKDROPS.map((scene, index) => {
          const selected = value === scene.id;
          return (
            <button
              key={scene.id}
              ref={(el) => {
                buttonRefs.current[index] = el;
              }}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                if (scene.id !== value) {
                  onChange(scene.id);
                }
              }}
              onKeyDown={(event) => handleKeyDown(index, event)}
              className={`${styles.pickerButton} ${
                selected ? styles.pickerButtonActive : ''
              } inline-flex min-h-11 cursor-pointer items-center justify-center px-2.5 py-1 text-[11px] font-semibold tracking-[0.04em] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f7f7f7] sm:min-h-8`}
            >
              {scene.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
