/**
 * The browsers built into social apps (Instagram, Facebook, Messenger, TikTok…), where Google refuses to sign in
 * («Errore 403: disallowed_useragent»): someone who taps the link in an Instagram bio lands here. The login page
 * tells them to open the page in Safari or Chrome instead of showing a button that cannot work.
 */
export type InAppBrowser = { app: string; os: "ios" | "android" | "other" };

const APPS: [RegExp, string][] = [
  [/Instagram/i, "Instagram"],
  [/FBAN|FBAV|FB_IAB|FBIOS/i, "Facebook"],
  [/Messenger|MessengerForiOS/i, "Messenger"],
  [/musical_ly|BytedanceWebview|TikTok/i, "TikTok"],
  [/Threads|Barcelona/, "Threads"],
  [/LinkedInApp/i, "LinkedIn"],
  [/Snapchat/i, "Snapchat"],
  [/\bLine\//, "LINE"],
];

/** The app whose built-in browser this is, or null in a real browser (Safari, Chrome, Firefox, Edge…). */
export function inAppBrowser(userAgent: string): InAppBrowser | null {
  const found = APPS.find(([re]) => re.test(userAgent));
  if (!found) return null;
  const os = /iPhone|iPad|iPod/i.test(userAgent) ? "ios" : /Android/i.test(userAgent) ? "android" : "other";
  return { app: found[1], os };
}

/** On Android an `intent:` address opens the same page in Chrome (or asks which browser); iOS has no such door. */
export function chromeIntent(href: string): string | null {
  const url = new URL(href);
  if (url.protocol !== "https:") return null;
  return `intent://${url.host}${url.pathname}${url.search}${url.hash}#Intent;scheme=https;package=com.android.chrome;end`;
}
