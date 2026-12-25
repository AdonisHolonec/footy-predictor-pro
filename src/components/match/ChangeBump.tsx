import { useEffect, useRef, useState, type ReactNode } from "react";

/** Bumps its content once each time `value` changes after mount, e.g. on a goal. Still on first render. */
export default function ChangeBump({ value, children }: { value: string | number | boolean; children: ReactNode }) {
  const last = useRef(value);
  const [bumps, setBumps] = useState(0);
  useEffect(() => {
    if (last.current === value) return;
    last.current = value;
    setBumps((n) => n + 1);
  }, [value]);
  return (
    <span key={bumps} data-bumps={bumps} className={`inline-block ${bumps ? "fp-bump" : ""}`}>
      {children}
    </span>
  );
}
