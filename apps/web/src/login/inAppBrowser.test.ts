import { describe, expect, it } from "vitest";
import { chromeIntent, inAppBrowser } from "./inAppBrowser";

const IG_IOS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 336.0.0.15.92 (iPhone14,5; iOS 17_5; it_IT; it; scale=3.00; 1170x2532; 612456789)";
const IG_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/127.0.6533.103 Mobile Safari/537.36 Instagram 343.0.0.33.101 Android (34/14; 420dpi; 1080x2400; Google; Pixel 8; shiba; shiba; it_IT; 627400398)";
const FB_IOS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/475.0.0.38.109;FBBV/628413712;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.5;FBSS/3;FBLC/it_IT;FBOP/5]";
const TIKTOK =
  "Mozilla/5.0 (Linux; Android 13; SM-G991B Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.6478.134 Mobile Safari/537.36 trill_350402 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/35.4.2 ByteLocale/it ByteFullLocale/it Region/IT BytedanceWebview/d8a21c6";
const SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const CHROME_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Mobile Safari/537.36";
const CHROME_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36";

describe("built-in browsers of social apps", () => {
  it("recognises Instagram, Facebook and TikTok, with the phone's system", () => {
    expect(inAppBrowser(IG_IOS)).toEqual({ app: "Instagram", os: "ios" });
    expect(inAppBrowser(IG_ANDROID)).toEqual({ app: "Instagram", os: "android" });
    expect(inAppBrowser(FB_IOS)).toEqual({ app: "Facebook", os: "ios" });
    expect(inAppBrowser(TIKTOK)).toEqual({ app: "TikTok", os: "android" });
  });

  it("leaves real browsers alone", () => {
    for (const ua of [SAFARI, CHROME_ANDROID, CHROME_MAC]) expect(inAppBrowser(ua)).toBeNull();
  });

  it("on Android, the same address opened in Chrome", () => {
    expect(chromeIntent("https://tramafootball.app/#/esercizio/rondo")).toBe(
      "intent://tramafootball.app/#/esercizio/rondo#Intent;scheme=https;package=com.android.chrome;end",
    );
    expect(chromeIntent("http://localhost:4173/")).toBeNull();
  });
});
