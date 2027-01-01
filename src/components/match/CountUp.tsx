import { useLayoutEffect, useRef } from "react";

/** Reads a duration token, so reduced motion (0ms) and the design system decide, not this file. */
function tokenMs(element: Element, token: string): number {
  const value = getComputedStyle(element).getPropertyValue(token).trim();
  const amount = parseFloat(value);
  if (!(amount > 0)) return 0;
  return value.endsWith("ms") ? amount : amount * 1000;
}

/**
 * A whole number that climbs from 0 to `value` once, when `run` turns true.
 *
 * The digits are written to the page on every frame. Counting in CSS alone
 * (`@property` with `counter()`) is shorter, but Safari paints only its first and last frame.
 * The real number stays underneath: it holds the width, and is what shows at any other time.
 */
export default function CountUp({ value, run = true }: { value: number; run?: boolean }) {
  const box = useRef<HTMLSpanElement>(null);
  const now = useRef<HTMLSpanElement>(null);
  const target = useRef(value);
  target.current = value;

  useLayoutEffect(() => {
    const [outer, digits] = [box.current, now.current];
    if (!run || !outer || !digits) return;
    const duration = tokenMs(outer, "--fp-dur-tally");
    if (!duration) return;

    let frame = 0;
    let start: number | null = null;
    const finish = () => {
      cancelAnimationFrame(frame);
      outer.removeAttribute("data-counting");
      digits.textContent = "";
    };
    const step = (time: number) => {
      start ??= time;
      const left = 1 - (time - start) / duration;
      if (left <= 0) return finish();
      digits.textContent = String(Math.round(target.current * (1 - left ** 3)));
      frame = requestAnimationFrame(step);
    };
    digits.textContent = "0";
    outer.setAttribute("data-counting", "");
    frame = requestAnimationFrame(step);
    return finish;
  }, [run]);

  return (
    <span ref={box} className="fp-count">
      <span>{value}</span>
      <span ref={now} aria-hidden="true" />
    </span>
  );
}
