/** Display formatting shared by every public track-record surface. */
export function fmtPct(n: number | null | undefined, digits = 1) {
  if (n == null || !Number.isFinite(n)) return "—";
  return `${n.toFixed(digits)}%`;
}

export function fmtSignedPct(n: number | null | undefined, digits = 1) {
  if (n == null || !Number.isFinite(n)) return "—";
  return `${n > 0 ? "+" : ""}${n.toFixed(digits)}%`;
}

export function roiTone(roi: number | null | undefined): "neutral" | "success" | "danger" {
  if (roi == null || !Number.isFinite(roi) || roi === 0) return "neutral";
  return roi > 0 ? "success" : "danger";
}
