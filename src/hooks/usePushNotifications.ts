import { useCallback, useEffect, useRef, useState } from "react";
import {
  PushError,
  disablePush,
  enablePush,
  getPushStatus,
  sendTestPush,
  syncPushSubscription,
  type PushErrorCode,
  type PushStatus
} from "../services/pushService";

type TestResult = { sent: number } | null;

/**
 * This device's push state for the account screen. Reads the browser state on
 * mount and, when this device is already subscribed, re-posts the subscription
 * so the server attributes it to the user signed in now (a shared device that
 * changed hands). Never prompts for permission on its own.
 */
export function usePushNotifications(userId: string | null) {
  const [status, setStatus] = useState<PushStatus | "loading">("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<PushErrorCode | null>(null);
  const [testResult, setTestResult] = useState<TestResult>(null);
  const syncedFor = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getPushStatus().then((next) => {
      if (cancelled) return;
      setStatus(next);
      if (next === "on" && userId && syncedFor.current !== userId) {
        syncedFor.current = userId;
        void syncPushSubscription().catch(() => {
          /* the next enable/disable will report it; no banner for a background sync */
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const run = useCallback(async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setTestResult(null);
    try {
      await action();
    } catch (e) {
      const code: PushErrorCode = e instanceof PushError ? e.code : "server";
      setError(code);
      if (code === "denied") setStatus("denied");
    } finally {
      setBusy(false);
    }
  }, []);

  const enable = useCallback(() => run(async () => setStatus(await enablePush())), [run]);
  const disable = useCallback(
    () =>
      run(async () => {
        await disablePush();
        setStatus("off");
      }),
    [run]
  );
  const test = useCallback(() => run(async () => setTestResult({ sent: await sendTestPush() })), [run]);

  return { status, busy, error, testResult, enable, disable, test };
}
