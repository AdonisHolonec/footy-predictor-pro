/** The letter in the reader's own avatar. */
export function initialOf(email: string | null | undefined): string {
  const first = String(email ?? "").trim().charAt(0);
  return first ? first.toLocaleUpperCase() : "?";
}
