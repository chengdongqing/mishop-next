import useLatest from "@/hooks/useLatest";
import { useCallback, useEffect, useState } from "react";

export default function useCountdown(seconds = 60, manual = false, onEnd?: () => void) {
  const [run, setRun] = useState<number | null>(manual ? null : 0);
  const [remaining, setRemaining] = useState<number | null>(null);
  const onEndRef = useLatest(onEnd);
  const cancel = useCallback(() => setRun(null), []);
  const start = useCallback(() => {
    setRemaining(Math.max(0, seconds));
    setRun((previous) => (previous ?? 0) + 1);
  }, [seconds]);

  useEffect(() => {
    if (run === null) return;
    const deadline = Date.now() + seconds * 1000;
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      const ms = Math.max(0, deadline - Date.now());
      setRemaining(Math.ceil(ms / 1000));
      if (ms > 0) timer = setTimeout(tick, ms % 1000 || 1000);
      else {
        cancel();
        onEndRef.current?.();
      }
    }
    timer = setTimeout(tick, 0);
    return () => clearTimeout(timer);
  }, [cancel, onEndRef, run, seconds]);

  return [remaining, { start, cancel }] as const;
}
