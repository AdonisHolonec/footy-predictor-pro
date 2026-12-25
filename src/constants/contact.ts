/** Where people write to us: subscriptions, account, personal data. */
export const CONTACT_EMAIL = "holonec@yahoo.ro";

export function contactLink(subject?: string): string {
  return `mailto:${CONTACT_EMAIL}${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`;
}
