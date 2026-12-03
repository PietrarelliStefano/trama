/**
 * The app's videos on the site (docs/PIANO_SITO.md S6): `preload="none"` in the HTML, so nothing downloads until a
 * video comes on screen; then it plays muted in a loop, and pauses when it leaves. With «reduce motion» it never
 * starts by itself: the poster stays, with the controls to play it.
 */
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

for (const video of document.querySelectorAll<HTMLVideoElement>("video[data-autoplay]")) {
  video.muted = true;
  if (still) {
    video.controls = true;
    continue;
  }
  new IntersectionObserver(
    ([entry]) => {
      if (entry?.isIntersecting) void video.play().catch(() => (video.controls = true));
      else video.pause();
    },
    { threshold: 0.35 },
  ).observe(video);
}
