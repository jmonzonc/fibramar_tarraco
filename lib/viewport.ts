/**
 * Some phone browsers (Chrome on iOS, the ones inside other apps) resize `vh`, `lvh` and `svh` every time the
 * address bar slides in or out. The story is ten screens tall, so on the way up everything below it jumped by
 * hundreds of pixels. On touch screens the units are measured once and only measured again when the width changes.
 *
 * --vh / --svh: 1% of the large / small viewport, frozen. --stage: tallest screen seen. --bar: what the address bar covers of it.
 * Serialized into an inline script so it runs before first paint: keep it self-contained.
 */
function fitViewport() {
  const root = document.documentElement;
  const touch = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  let width = 0;
  let large = 0;
  let small = 0;
  const probe = (unit: string) => {
    const el = document.createElement('div');
    el.style.cssText = `position:fixed;top:0;width:0;visibility:hidden;height:100vh;height:100${unit}`;
    root.appendChild(el);
    const h = el.offsetHeight;
    el.remove();
    return h || window.innerHeight;
  };
  const stage = () => {
    root.style.setProperty('--stage', `${large}px`);
    root.style.setProperty('--bar', `${Math.max(0, large - small)}px`);
  };
  const measure = () => {
    width = root.clientWidth;
    large = probe('lvh');
    small = Math.min(window.innerHeight, probe('svh'));
    root.style.setProperty('--vh', `${large / 100}px`);
    root.style.setProperty('--svh', `${small / 100}px`);
    root.dataset.short = small <= 345 ? 'xs' : small <= 580 ? 's' : small <= 640 ? 'm' : '';
    stage();
  };
  const update = () => {
    if (!touch || root.clientWidth !== width || !root.style.getPropertyValue('--vh')) return measure();
    // same width: the address bar moved. Only the pinned stage may follow it, which shifts nothing else on the page
    const l = Math.max(large, probe('lvh'));
    const h = window.innerHeight;
    const s = h < small && small - h < 160 ? h : small; // a bigger drop is the keyboard
    if (l === large && s === small) return;
    large = l;
    small = s;
    stage();
  };
  measure();
  window.addEventListener('resize', update);
  window.addEventListener('orientationchange', () => window.setTimeout(update, 300));
  (window as Window & { fitViewport?: () => void }).fitViewport = update;
}

export const viewportScript = `(${fitViewport.toString()})()`;
