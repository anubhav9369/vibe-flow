import React, { useRef, useState } from 'react';
import { View } from 'react-native';

const clamp01 = (value) => Math.max(0, Math.min(1, value));

/**
 * Shared scrubber for the web player (song progress and volume).
 *
 * - Positions are measured against the bar itself, never the clicked child
 *   (thumb/fill), so clicking anywhere lands exactly where expected.
 * - While dragging it only previews the position. The real seek happens once on
 *   release, which avoids repeatedly re-buffering the audio element.
 * - Click, drag and arrow keys are supported.
 *
 * `children` is a render function that receives the ratio to display (0..1).
 */
export default function SeekBar({
  value = 0,
  onCommit,
  disabled = false,
  style,
  accessibilityLabel,
  keyboardStep = 0.05,
  children,
}) {
  const ref = useRef(null);
  const dragRef = useRef(null);
  const [drag, setDrag] = useState(null);

  const ratioFrom = (event) => {
    const rect = ref.current?.getBoundingClientRect?.();
    const native = event?.nativeEvent || event;
    const point = native?.touches?.[0] || native?.changedTouches?.[0] || native;
    let x = point?.clientX;
    if (x == null && point?.pageX != null) {
      x = point.pageX - (typeof window !== 'undefined' ? window.pageXOffset || 0 : 0);
    }
    if (!rect || !rect.width || x == null) return null;
    return clamp01((x - rect.left) / rect.width);
  };

  const preview = (event) => {
    const ratio = ratioFrom(event);
    if (ratio == null) return;
    dragRef.current = ratio;
    setDrag(ratio);
  };

  const finish = (event, commit) => {
    const ratio = commit ? ratioFrom(event) ?? dragRef.current : null;
    dragRef.current = null;
    setDrag(null);
    if (commit && ratio != null) onCommit?.(ratio);
  };

  const shown = drag ?? clamp01(value || 0);

  return (
    <View
      ref={ref}
      role="slider"
      aria-label={accessibilityLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(shown * 100)}
      focusable={!disabled}
      tabIndex={disabled ? -1 : 0}
      style={style}
      onStartShouldSetResponder={() => !disabled}
      onMoveShouldSetResponder={() => !disabled}
      onResponderTerminationRequest={() => false}
      onResponderGrant={preview}
      onResponderMove={preview}
      onResponderRelease={(event) => finish(event, true)}
      onResponderTerminate={(event) => finish(event, false)}
      // The bar often sits inside a clickable card (mini player). A click here must not bubble up.
      onClick={(event) => event?.stopPropagation?.()}
      onKeyDown={(event) => {
        if (disabled) return;
        if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
          event.preventDefault();
          event.stopPropagation();
          onCommit?.(clamp01(shown + keyboardStep));
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
          event.preventDefault();
          event.stopPropagation();
          onCommit?.(clamp01(shown - keyboardStep));
        }
      }}
    >
      {typeof children === 'function' ? children(shown) : children}
    </View>
  );
}
