const KEY = "footy.user.onboardingAnswered";
/** Storage can refuse (private window); the answer must still hold until the page closes. */
const answeredNow = new Set<string>();

function stored(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(value) ? value.map(String) : [];
  } catch {
    return [];
  }
}

/** This person already answered the welcome dialog on this device, saved in the profile or not. */
export function hasAnsweredOnboarding(userId: string): boolean {
  return answeredNow.has(userId) || stored().includes(userId);
}

export function rememberOnboardingAnswer(userId: string): void {
  answeredNow.add(userId);
  try {
    localStorage.setItem(KEY, JSON.stringify([...new Set([...stored(), userId])]));
  } catch {
    // answeredNow covers this visit.
  }
}
