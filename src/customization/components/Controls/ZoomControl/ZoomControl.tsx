import { EditorButton } from "@pod/components/EditorButton/EditorButton";
import { Size } from "@pod/types/common";
import { ACTION_KEY } from "@pod/utils/common";
import { ZoomInOutlined } from "@ant-design/icons";
import { useLatest, useMemoizedFn } from "ahooks";
import { Dropdown } from "antd";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  continuousEditorZoom,
  fitEditorZoom,
  stepEditorZoom,
  ZOOM_STEPS,
  normalizedZoomWheelDelta,
  wheelEditorZoom,
  MAX_WHEEL_ZOOM_FRAME_PIXELS,
  MAX_WHEEL_ZOOM_PENDING_PIXELS,
} from "render-lattice/core";

interface ZoomControlProps {
  zoom: number;
  artworkSize?: Size | null;
  containerSize?: Size | null;

  onChange(zoom: number): void;
}

export const ZoomControl = memo(function ZoomControl({
  zoom,
  artworkSize,
  containerSize,
  onChange,
}: ZoomControlProps) {
  const artworkSizeRef = useLatest(artworkSize);
  const containerSizeRef = useLatest(containerSize);
  const [open, setOpen] = useState(false);
  const zoomRef = useLatest(zoom);
  const changeRef = useLatest(onChange);
  const changeZoom = useMemoizedFn((next: number | undefined) => {
    if (next === undefined || next === zoomRef.current) return;
    // Consecutive input events may arrive before React renders again.
    zoomRef.current = next;
    changeRef.current(next);
  });
  const fit = useMemoizedFn(() => fitEditorZoom(artworkSizeRef.current, containerSizeRef.current));

  const hold = useRef<{ direction: 1 | -1; frame: number; time: number } | null>(null);
  const stopHold = useMemoizedFn(() => {
    if (hold.current) cancelAnimationFrame(hold.current.frame);
    hold.current = null;
  });
  const startHold = useMemoizedFn((direction: 1 | -1) => {
    if (hold.current?.direction === direction) return;
    stopHold();
    const state = { direction, frame: 0, time: performance.now() };
    hold.current = state;
    const tick = (time: number) => {
      if (hold.current !== state) return;
      const current = zoomRef.current;
      const elapsed = time - state.time;
      const next = continuousEditorZoom(current, direction, elapsed);
      state.time = time;
      changeZoom(next);
      // First frame timestamps can precede performance.now(); don't stop
      // on a zero-duration frame. At the bounds, skip further rendering.
      if (elapsed <= 0 || next !== current) state.frame = requestAnimationFrame(tick);
    };
    state.frame = requestAnimationFrame(tick);
  });
  const wheel = useRef({ frame: 0, pending: 0 });
  const stopWheel = useMemoizedFn(() => {
    if (wheel.current.frame) cancelAnimationFrame(wheel.current.frame);
    wheel.current.frame = 0;
    wheel.current.pending = 0;
  });
  const queueWheel = useMemoizedFn((delta: number) => {
    const state = wheel.current;
    // If a huge packet is still being consumed, an intentional reversal
    // interrupts its backlog. Ordinary small mixed deltas sum naturally.
    if (
      Math.sign(delta) !== Math.sign(state.pending) &&
      Math.abs(state.pending) > MAX_WHEEL_ZOOM_FRAME_PIXELS
    )
      state.pending = 0;
    state.pending = Math.max(
      -MAX_WHEEL_ZOOM_PENDING_PIXELS,
      Math.min(MAX_WHEEL_ZOOM_PENDING_PIXELS, state.pending + delta),
    );
    if (state.frame) return;
    const tick = () => {
      state.frame = 0;
      const amount = Math.max(
        -MAX_WHEEL_ZOOM_FRAME_PIXELS,
        Math.min(MAX_WHEEL_ZOOM_FRAME_PIXELS, state.pending),
      );
      state.pending -= amount;
      const current = zoomRef.current;
      const next = wheelEditorZoom(current, amount);
      if (next === current) {
        state.pending = 0;
        return;
      }
      changeZoom(next);
      if (state.pending && wheelEditorZoom(next, state.pending) !== next)
        state.frame = requestAnimationFrame(tick);
      else state.pending = 0;
    };
    state.frame = requestAnimationFrame(tick);
  });
  const stopAnimations = useMemoizedFn(() => {
    stopHold();
    stopWheel();
  });

  const options = useMemo(() => {
    return getZooms((value) => {
      stopAnimations();
      changeZoom(value === 0 ? fit() : value / 100);
    });
  }, [changeZoom, fit, stopAnimations]);

  useEffect(() => {
    function handleKeydown(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || (!e.metaKey && !e.ctrlKey)) return;
      const direction = e.key === "=" || e.key === "+" ? 1 : e.key === "-" ? -1 : null;
      if (direction !== null) {
        e.preventDefault();
        stopWheel();
        if (e.repeat) startHold(direction);
        else {
          stopHold();
          changeZoom(stepEditorZoom(zoomRef.current, direction));
        }
      } else if (e.key === "0") {
        stopAnimations();
        const next = fit();
        if (next === undefined) return;
        e.preventDefault();
        changeZoom(next);
      }
    }
    function handleMouseWheel(e: WheelEvent) {
      if (e.defaultPrevented || (!e.metaKey && !e.ctrlKey)) return;
      // Read deltaMode before deltas: browsers may use compatibility units
      // if consumers never examine deltaMode.
      const mode = e.deltaMode;
      const delta = normalizedZoomWheelDelta(
        e.deltaX,
        e.deltaY,
        mode,
        containerSizeRef.current?.height,
        e.ctrlKey && !e.metaKey,
      );
      if (!delta) return;
      e.preventDefault();
      stopHold();
      queueWheel(delta);
    }
    function handleKeyup(e: KeyboardEvent) {
      if (["=", "+", "-", "Meta", "Control"].includes(e.key)) stopHold();
    }
    function handleVisibility() {
      if (document.hidden) stopAnimations();
    }
    document.addEventListener("keydown", handleKeydown);
    document.addEventListener("keyup", handleKeyup);
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", stopAnimations);
    document.addEventListener("wheel", handleMouseWheel, { passive: false });
    return () => {
      stopAnimations();
      document.removeEventListener("keydown", handleKeydown);
      document.removeEventListener("keyup", handleKeyup);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", stopAnimations);
      document.removeEventListener("wheel", handleMouseWheel);
    };
  }, [
    changeZoom,
    fit,
    zoomRef,
    containerSizeRef,
    startHold,
    stopHold,
    stopWheel,
    queueWheel,
    stopAnimations,
  ]);

  return (
    <Dropdown
      menu={{
        items: options,
      }}
      trigger={["click"]}
      open={open}
      onOpenChange={setOpen}
      styles={{ root: { width: "max-content" } }}
    >
      <span style={{ display: "inline-flex" }}>
        <EditorButton
          title={`缩放 (${ACTION_KEY}+/-)`}
          aria-label={`当前缩放 ${Math.round(zoom * 100)}%`}
          aria-expanded={open}
          small
        >
          <ZoomInOutlined /> {Math.round(zoom * 100)}%
        </EditorButton>
      </span>
    </Dropdown>
  );
});

function getZooms(onClick: (zoom: number) => void) {
  return [0, ...[...ZOOM_STEPS].reverse()].map((item) => ({
    key: item,
    label: item !== 0 ? `${item}%` : `自适应(${ACTION_KEY}+0)`,
    onClick() {
      onClick(item);
    },
  }));
}
