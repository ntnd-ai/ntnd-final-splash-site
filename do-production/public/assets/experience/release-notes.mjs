
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const motion = () => (reduced() ? 'auto' : 'smooth');

const carousel = document.querySelector('[data-rn-carousel]');
const track = carousel && carousel.querySelector('[data-rn-track]');
const prev = carousel && carousel.querySelector('[data-rn-prev]');
const next = carousel && carousel.querySelector('[data-rn-next]');
if (carousel && track && prev && next) {
  const slides = [...track.children];
  const count = carousel.querySelector('[data-rn-count]');
  const chips = [...carousel.querySelectorAll('[data-rn-group]')];

  const step = () => {
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    return slides[0] ? slides[0].getBoundingClientRect().width + gap : track.clientWidth;
  };
  const firstVisible = () => Math.min(slides.length - 1, Math.max(0, Math.round(track.scrollLeft / step())));
  const perView = () => Math.max(1, Math.round(track.clientWidth / step()));
  const atStart = () => track.scrollLeft <= 2;
  const atEnd = () => track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;

  const update = () => {
    const i = firstVisible();
    const n = perView();
    const last = Math.min(slides.length, i + n);
    if (count) count.textContent = n > 1 ? `${i + 1}–${last} of ${slides.length}` : `${i + 1} / ${slides.length}`;
    prev.setAttribute('aria-disabled', String(atStart()));
    next.setAttribute('aria-disabled', String(atEnd()));
    const group = slides[i] ? slides[i].dataset.group : 'new';
    chips.forEach((c) => {
      const on = c.dataset.rnGroup === group;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-current', String(on));
    });
  };

  const forward = () => {
    if (atEnd()) track.scrollTo({ left: 0, behavior: motion() });
    else track.scrollBy({ left: step(), behavior: motion() });
  };
  prev.addEventListener('click', () => { stopByUser(); if (!atStart()) track.scrollBy({ left: -step(), behavior: motion() }); });
  next.addEventListener('click', () => { stopByUser(); if (!atEnd()) track.scrollBy({ left: step(), behavior: motion() }); });

  const play = carousel.querySelector('[data-rn-play]');
  let stopped = reduced();
  let hovering = false;
  let visible = true;
  let tick = 0;
  const held = () => hovering || track.contains(document.activeElement);
  const run = () => {
    clearInterval(tick);
    if (!stopped && !held() && visible && !document.hidden) tick = setInterval(forward, 5000);
  };
  const showPlay = () => {
    if (!play) return;
    play.hidden = false;
    play.dataset.state = stopped ? 'stopped' : 'playing';
    play.setAttribute('aria-label', stopped ? 'Play the cards' : 'Pause the cards');
  };
  function stopByUser() { stopped = true; showPlay(); run(); }
  if (play) play.addEventListener('click', () => { stopped = !stopped; showPlay(); run(); });
  track.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { hovering = true; run(); } });
  track.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { hovering = false; run(); } });
  track.addEventListener('touchmove', stopByUser, { passive: true, once: true });
  track.addEventListener('wheel', (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) stopByUser(); }, { passive: true });
  track.addEventListener('focusin', run);
  track.addEventListener('focusout', () => setTimeout(run, 0));
  document.addEventListener('visibilitychange', run);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; run(); }, { threshold: 0.25 }).observe(track);
  }
  showPlay();
  run();
  chips.forEach((c) => c.addEventListener('click', () => {
    stopByUser();
    const target = slides.find((s) => s.dataset.group === c.dataset.rnGroup);
    if (target) track.scrollTo({ left: target.offsetLeft - track.offsetLeft, behavior: motion() });
  }));
  let timer = 0;
  track.addEventListener('scroll', () => { clearTimeout(timer); timer = setTimeout(update, 150); }, { passive: true });
  window.addEventListener('resize', update);
  update();
}

const spy = (links, strip, lastAtBottom) => {
  const map = new Map();
  links.forEach((a) => {
    const el = document.getElementById(decodeURIComponent(a.hash.slice(1)));
    if (el) map.set(el, a);
  });
  if (!map.size || !('IntersectionObserver' in window)) return;
  const seen = new Set();
  const mark = (target) => {
    map.forEach((a, el) => {
      const on = el === target;
      a.classList.toggle('is-active', on);
      if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      if (on && strip) strip.scrollTo({ left: Math.max(0, a.getBoundingClientRect().left - strip.getBoundingClientRect().left + strip.scrollLeft - 20), behavior: motion() });
    });
  };
  const atBottom = () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)));
    const inView = [...map.keys()].filter((el) => seen.has(el));
    const keys = [...map.keys()];
    const target = lastAtBottom && atBottom() ? keys[keys.length - 1] : inView.pop();
    if (target) mark(target);
  }, { rootMargin: '-80px 0px -55% 0px' });
  map.forEach((_, el) => io.observe(el));
};
const jump = document.querySelector('[data-rn-jump]');
if (jump) spy([...jump.querySelectorAll('a[href^="#"]')], jump.querySelector('.rn-jump-inner'));
const index = document.querySelector('[data-rn-index]');
if (index) spy([...index.querySelectorAll('a[href^="#"]')], null, true);

const openTarget = (hash) => {
  if (!hash) return;
  const t = document.getElementById(decodeURIComponent(hash.slice(1)));
  if (!t) return;
  let opened = false;
  const open = (d) => { if (!d.open) { d.open = true; opened = true; } };
  if (t.tagName === 'DETAILS') open(t);
  let d = t.parentElement && t.parentElement.closest('details');
  while (d) { open(d); d = d.parentElement && d.parentElement.closest('details'); }
  if (t.classList.contains('rn-older')) {
    const fold = t.querySelector('.rn-older-fold');
    if (fold) open(fold);
  }
  if (opened) t.scrollIntoView({ behavior: motion(), block: 'start' });
};
document.addEventListener('click', (e) => {
  const a = e.target instanceof Element && e.target.closest('a[href^="#"]');
  if (a && a.hash.length > 1) setTimeout(() => openTarget(a.hash), 0);
});
window.addEventListener('hashchange', () => openTarget(location.hash));
openTarget(location.hash);
