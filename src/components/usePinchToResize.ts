import { useEffect, useRef, useState } from 'react';
import { PanResponder, type GestureResponderEvent } from 'react-native';
import { STYLE_LIMITS } from '../store/styleStore';

/** Subtitle size for a pinch that went from `startDist` to `dist` apart, starting at `startSize`. */
export function pinchSize(startSize: number, startDist: number, dist: number): number {
  if (startDist <= 0) return startSize;
  const size = Math.round(startSize * (dist / startDist));
  return Math.min(STYLE_LIMITS.size.max, Math.max(STYLE_LIMITS.size.min, size));
}

function touchDistance(e: GestureResponderEvent): number | null {
  const t = e.nativeEvent.touches;
  if (t.length < 2) return null;
  return Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
}

interface PinchProps {
  enabled: boolean;
  getSize: () => number;
  onSize: (size: number) => void;
  onEnd?: (size: number) => void;
}

/** The responder's handlers; they read the latest props (and the gesture so far) only while touched. */
function createPinchHandlers(props: { current: PinchProps }) {
  let start: { dist: number; size: number; last: number } | null = null;
  const begin = (e: GestureResponderEvent) => {
    const d = touchDistance(e);
    if (d === null) return;
    const size = props.current.getSize();
    start = { dist: d, size, last: size };
  };
  const claim = (e: GestureResponderEvent) => props.current.enabled && e.nativeEvent.touches.length >= 2;
  return PanResponder.create({
    onStartShouldSetPanResponderCapture: claim,
    onMoveShouldSetPanResponderCapture: claim,
    onPanResponderGrant: begin,
    onPanResponderMove: (e) => {
      const d = touchDistance(e);
      if (d === null) return;
      if (!start) return begin(e);
      const size = pinchSize(start.size, start.dist, d);
      if (size !== start.last) {
        start.last = size;
        props.current.onSize(size);
      }
    },
    onPanResponderRelease: () => {
      if (start) props.current.onEnd?.(start.last);
      start = null;
    },
    onPanResponderTerminate: () => {
      start = null;
    },
    onPanResponderTerminationRequest: () => false,
  }).panHandlers;
}

/**
 * Two-finger pinch on the subtitles changes their size. One-finger taps and long presses pass
 * through untouched: the responder only claims the touch once a second finger is down.
 */
export function usePinchToResize(props: PinchProps) {
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });
  const [handlers, setHandlers] = useState<ReturnType<typeof createPinchHandlers> | null>(null);
  useEffect(() => setHandlers(createPinchHandlers(latest)), []);
  return handlers ?? {};
}
