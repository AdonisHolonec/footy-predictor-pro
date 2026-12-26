import { CONTACT_EMAIL } from "../../server-utils/contact.js";

export { CONTACT_EMAIL };

export function contactLink(subject?: string): string {
  return `mailto:${CONTACT_EMAIL}${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`;
}
