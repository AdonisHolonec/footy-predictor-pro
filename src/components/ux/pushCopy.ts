import type { PushErrorCode } from "../../services/pushService";

/** i18n keys for push errors: one map for the Account card and the arrival prompt. */
export const PUSH_ERROR_KEY: Record<PushErrorCode, string> = {
  unsupported: "account.push.unsupported",
  denied: "account.push.denied",
  unconfigured: "account.push.unconfigured",
  rate_limited: "account.push.errorRateLimited",
  server: "account.push.errorServer"
};
