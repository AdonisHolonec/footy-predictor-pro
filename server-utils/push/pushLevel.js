/** How much a notification weighs. The service worker (public/sw.js) picks the icon colour by it. */
export const PUSH_LEVEL = {
  /** A new ticket, the matches of the day, the plan. */
  INFO: "info",
  /** A recommendation or a ticket that came out. */
  WIN: "win",
  /** A ticket won at high odds, a very good day. */
  TOP: "top"
};
