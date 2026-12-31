// stage/transitions.js — the eight transitions of DESIGN §4.5, ported from mockup/reservoir.html.
// Each animates, then leaves the stage settled in the target slide's mode, so any transition can
// enter any slide. Timings are the reservoir's (DESIGN §4.8, motion-design skill): slide motion on
// cubic-bezier(0.65,0,0.35,1); arrivals decelerate (0.05,0.7,0.1,1); departures accelerate.
//
// makeTransitions(k) gets the stage's internals:
//   k.now, k.history, k.cam, k.fx      the layers
//   k.wheel                            {turnMoons, ramp, rate}
//   k.applyMode(mode)                  toggles mode-wheel / mode-droste
//   k.settle(entry, lead)              renders the history for the entry's mode; `lead` (a .past
//                                      wrapper) is reused as the newest frame so it can animate
//   k.wrap(el)                         wraps a slide element as a .past frame
//   k.pinned(entry)                    the earlier slide a callback answers, as a still slide element
//   k.reduced                          prefers-reduced-motion

export const EASE = 'cubic-bezier(0.65, 0, 0.35, 1)';
export const LAND = 'cubic-bezier(0.05, 0.7, 0.1, 1)';
export const DURATIONS = { turn: 1250, seed: 2400, eclipse: 3000, freeze: 1900, thaw: 2600, file: 1100, dive: 4100, surface: 1800 };
export const NAMES = Object.keys(DURATIONS);

const sleep = ms => new Promise(r => setTimeout(r, ms));
const clean = el => el && el.getAnimations?.().forEach(a => a.cancel());
const DISC = 'inset(20% 33.1% round 216px)', FULL = 'inset(0% 0% round 0px)', FRAME = 'inset(0% 0% round 14px)';

export function makeTransitions(k) {
  const A = (el, kf, ms, o = {}) => el.animate(kf, { duration: ms, easing: EASE, fill: 'both', ...o }).finished.catch(() => {});
  const wheelOn = e => { k.wheel.rate = e.mode === 'wheel' ? 1 : 0; };

  const T = {
    // No animation: reload, deep links, and a show queued behind another.
    async none({ oldEl, newEl, entry }) {
      const p = oldEl ? k.wrap(oldEl) : null;
      k.now.append(newEl); k.settle(entry, p); wheelOn(entry);
    },
    // prefers-reduced-motion: every transition becomes a 300 ms cross-fade (motion-design: slide → fade).
    async fade({ oldEl, newEl, entry }) {
      k.now.append(newEl);
      await Promise.all([oldEl && A(oldEl, [{ opacity: 1 }, { opacity: 0 }], 300), A(newEl, [{ opacity: 0 }, { opacity: 1 }], 300)]);
      const p = oldEl ? k.wrap(oldEl) : null; clean(p?.firstChild); clean(newEl); k.settle(entry, p); wheelOn(entry);
    },
    // wheel → wheel: the slide turns on the wheel's axis like a dial; the moons advance one step.
    async turn({ oldEl, newEl, entry }) {
      k.wheel.turnMoons(); k.now.append(newEl);
      await Promise.all([oldEl && A(oldEl, [{ rotate: '0deg', scale: 1, opacity: 1 }, { rotate: '-28deg', scale: .9, opacity: 0 }], 1100),
        A(newEl, [{ rotate: '28deg', scale: .9, opacity: 0 }, { rotate: '0deg', scale: 1, opacity: 1 }], 1100, { delay: 150 })]);
      const p = oldEl ? k.wrap(oldEl) : null; clean(p?.firstChild); clean(newEl); k.settle(entry, p); wheelOn(entry);
    },
    // wheel → wheel: the slide falls into the centre, a ring wave expands, the next opens like an iris.
    async seed({ oldEl, newEl, entry }) {
      if (oldEl) await A(oldEl, [{ scale: 1, opacity: 1, filter: 'blur(0px)' }, { scale: .03, opacity: 0, filter: 'blur(4px)' }], 900);
      const ring = document.createElement('div'); ring.className = 'wave'; k.fx.append(ring);
      A(ring, [{ width: '0px', height: '0px', opacity: 1 }, { width: '1600px', height: '1600px', opacity: 0 }], 1400, { easing: LAND }).then(() => ring.remove());
      k.wheel.turnMoons(); k.now.append(newEl);
      await A(newEl, [{ clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(80% at 50% 50%)' }], 1300, { delay: 200 });
      const p = oldEl ? k.wrap(oldEl) : null; clean(p?.firstChild); clean(newEl); k.settle(entry, p); wheelOn(entry);
    },
    // any → any: a dark moon crosses; at totality only a corona shows, and behind it everything changes.
    async eclipse({ oldEl, newEl, entry }) {
      const d = document.createElement('div'); d.className = 'eclipse'; k.fx.append(d);
      await A(d, [{ translate: '-1900px 0' }, { translate: '0px 0' }], 1000, { easing: 'cubic-bezier(0.3,0,0.2,1)' });
      const p = oldEl ? k.wrap(oldEl) : null; k.now.append(newEl); k.wheel.turnMoons(); k.settle(entry, p); wheelOn(entry);
      const c = document.createElement('div'); c.className = 'corona'; k.fx.append(c);
      await A(c, [{ opacity: 0, scale: .9 }, { opacity: 1, scale: 1 }], 500);
      await sleep(500);
      A(c, [{ opacity: 1 }, { opacity: 0 }], 400).then(() => c.remove());
      await A(d, [{ translate: '0px 0' }, { translate: '1900px 0' }], 1000, { easing: 'cubic-bezier(0.8,0,0.7,1)' });
      d.remove();
    },
    // frames → frames: the present shrinks and tilts into the corner; the next arrives out of a blur.
    async file({ oldEl, newEl, entry, lead }) {
      const p = lead || (oldEl ? k.wrap(oldEl) : null); k.now.append(newEl); k.settle(entry, p);
      const rot = p ? p.style.rotate || '0deg' : '0deg';
      await Promise.all([p && A(p, [{ scale: 1, rotate: '0deg' }, { scale: .45, rotate: rot }], 1100),
        A(newEl, [{ opacity: 0, scale: 1.25, filter: 'blur(8px)' }, { opacity: 1, scale: 1, filter: 'blur(0px)' }], 1100)]);
      clean(p); clean(newEl); wheelOn(entry);
    },
    // wheel → frames: the wheel slows to a stop; the slide contracts into a disc, unfolds into a frame, is filed.
    async freeze({ oldEl, newEl, entry }) {
      k.wheel.ramp(k.wheel.rate, 0, 900);
      const p = oldEl ? k.wrap(oldEl) : null; k.now.append(newEl); newEl.style.opacity = 0; k.settle(entry, p);
      const R = p ? p.style.rotate || '0deg' : '0deg';
      await Promise.all([p && A(p, [{ scale: 1, rotate: '0deg', clipPath: FULL }, { offset: .35, scale: 1, rotate: '0deg', clipPath: DISC }, { offset: .55, scale: .9, rotate: '0deg', clipPath: DISC }, { scale: .45, rotate: R, clipPath: FRAME }], 1900),
        A(newEl, [{ opacity: 0, filter: 'blur(8px)' }, { opacity: 1, filter: 'blur(0px)' }], 900, { delay: 1100 })]);
      newEl.style.opacity = ''; clean(p); clean(newEl); wheelOn(entry);
    },
    // frames → wheel: the frames fade; the slide folds into a disc and sinks; the wheel turns again.
    async thaw({ oldEl, newEl, entry }) {
      k.applyMode('wheel'); k.wheel.ramp(0, 1, 1600);
      if (oldEl) await A(oldEl, [{ clipPath: FULL, scale: 1, opacity: 1 }, { offset: .45, clipPath: DISC, scale: 1, opacity: 1 }, { clipPath: DISC, scale: .12, opacity: 0 }], 1400);
      k.wheel.turnMoons(); k.now.append(newEl);
      await A(newEl, [{ clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(80% at 50% 50%)' }], 1200);
      const p = oldEl ? k.wrap(oldEl) : null; clean(p?.firstChild); clean(newEl); k.settle(entry, p);
      if (entry.mode === 'droste') k.wheel.rate = 0;
    },
    // any → frames, callbacks: the earlier slide being answered appears in the corner; the camera
    // dives into it until it is the present again; then the answer arrives and files it away.
    async dive({ oldEl, newEl, entry }) {
      const pin = k.wrap(k.pinned(entry)); pin.style.rotate = '0deg'; pin.classList.add('pin');
      k.wheel.ramp(k.wheel.rate, 0, 600); k.applyMode('droste');
      k.history.innerHTML = ''; k.history.append(pin);
      await Promise.all([A(pin, [{ opacity: 0 }, { opacity: 1 }], 600), oldEl && A(oldEl, [{ opacity: 1 }, { opacity: 0 }], 500, { easing: 'cubic-bezier(0.3,0,1,1)' })]);
      await A(k.cam, [{ scale: 1 }, { scale: 1 / .45 }], 1500);
      // Inside the past: swap the zoomed frame for a full-size copy of its slide, reset the camera.
      const back = pin.querySelector(':scope > .slide');
      oldEl?.remove();
      k.now.innerHTML = ''; k.now.append(back); k.history.innerHTML = ''; clean(k.cam);
      await sleep(900);
      const lead = k.wrap(back); lead.classList.add('pin');
      await T.file({ oldEl: null, newEl, entry, lead });
    },
    // any → any, the loop: the camera pulls back; the present was inside the next slide all along.
    async surface({ oldEl, newEl, entry }) {
      const p = oldEl ? k.wrap(oldEl) : null; k.now.append(newEl); k.applyMode('droste');
      k.history.innerHTML = ''; if (p) { p.style.rotate = '0deg'; k.history.append(p); }
      await Promise.all([A(k.cam, [{ scale: 1 / .45 }, { scale: 1 }], 1800), A(newEl, [{ opacity: 0 }, { offset: .4, opacity: 0 }, { opacity: 1 }], 1800)]);
      clean(newEl);
      clean(k.cam); clean(p); k.settle(entry, p); wheelOn(entry);
    },
  };
  return T;
}
