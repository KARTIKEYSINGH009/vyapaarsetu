"use client";

import { useEffect, useRef, useState } from "react";
import { formatRupees, formatWholeRupees } from "../lib/money";

/** Visible count-up/down in mono; reduced-motion gets the final value instantly. */
export default function CountUpPrice({
  fromPaise, toPaise, whole = false, durationMs = 900,
}: {
  fromPaise: number;
  toPaise: number;
  whole?: boolean;
  durationMs?: number;
}) {
  const [value, setValue] = useState(fromPaise);
  const raf = useRef<number | null>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setValue(toPaise);
      return;
    }
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(fromPaise + (toPaise - fromPaise) * eased));
      if (t < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => { if (raf.current) cancelAnimationFrame(raf.current); };
  }, [fromPaise, toPaise, durationMs]);

  return <span className="mono">{whole ? formatWholeRupees(value) : formatRupees(value)}</span>;
}
