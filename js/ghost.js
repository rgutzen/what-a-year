// js/ghost.js — the ghost of 2026 (SPECS §G, STORY §4.5, item 3a).
//
//   createGhost(api, opts) → ghost       ARCHITECTURE § 10; the host calls createGhost(api)
//
// It reads the haunt points from content (content/ghost.js) and plays each one when its trigger
// fires on the timeline. A presence haunt shows a dialog; an offer runs the offer flow:
//
//   pick a player → the same dialog on the TV and on that phone, the conductor gets "exorcise"
//   → first result wins: a tap runs that button's operation, an exorcise cancels,
//     30 s of silence lets the ghost choose (the row's onTimeout button)
//   → a fork then asks the whole room which segment stays; the other is dropped.
//
// Every operation goes through the timeline guard (timeline.can / round.canChaos) before the
// dialog opens, so the ghost never offers what the engine would refuse. One offer at a time.
// The ghost's own memory lives in host state under `state.ghost`, so a host reload keeps it.
//
// opts: { scale }  multiplies every wait (tests run at scale 0.01); `api.ghostScale` does the same.

const DEFAULT_SECONDS = { offer: 30, vote: 60, presenceTv: 8, presencePhone: 15, result: 3 };   // vote: the fork's room vote (v2)
const REVEAL_DELAY = 2.5;           // s after a reveal mark before its dialog, so the reveal slide is up
const SHOW_DELAY = 1;               // s after a segment's first slide before an enter/exit presence (review-3 #1)
const KIND_ALIAS = { write: 'text', predict: 'longtext', tap: 'timed-tap', guess: 'guess-author', vote: 'vote-entries', draw: 'draw' };

export async function createGhost(api, opts = {}) {
  const content = api.content || {};
  const words = content.ghost || {};
  const SEC = { ...DEFAULT_SECONDS, ...(words.seconds || {}) };
  const scale = opts.scale ?? api.ghostScale ?? 1;
  const now = () => (api.now ? api.now() : Date.now());
  const sleep = s => new Promise(r => setTimeout(r, Math.max(0, s * 1000 * scale)));
  const tl = api.timeline;
  const log = (...a) => { try { api.log?.('ghost', ...a); } catch {} };

  const mem = () => {
    const st = api.state?.() || {};
    return (st.ghost ||= { fired: [], counts: {}, exorcisms: 0, title: words.titles?.unnamed || 'System', results: [], steps: {} });
  };
  const save = () => { try { api.save?.(); } catch {} };
  const fired = id => mem().fired.includes(id);
  const markFired = id => { if (!fired(id)) { mem().fired.push(id); save(); } };

  // The title bar follows the ghost's phase (STORY §4.5.1); restore it after a reload.
  const setTitle = t => { mem().title = t; if (api.stage) api.stage.dialogTitle = t; save(); };
  if (api.stage) api.stage.dialogTitle = mem().title;

  const haunts = (content.haunts || words.haunts || []).filter(h => h && h.on && h.at);
  const byEvent = {};
  for (const h of haunts) (byEvent[h.at.event] ||= []).push(h);

  // ---------- tokens ----------
  const players = () => (api.players?.() || []);
  const nameOf = pid => players().find(p => p.pid === pid)?.name || 'someone';
  const hhmm = t => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const startOf = seg => tl.history().find(e => e.ev === 'enter' && e.seg === seg)?.at;
  const segTitle = id => { const s = (content.segments || []).find(x => x.id === id); return s?.title || s?.label || id; };
  function fill(text, extra = {}) {
    if (!text) return text;
    const t = { t3: startOf('red-asked'), t5: startOf('minute'), t8: startOf('red-returned') };
    return String(text).replace(/\[(\w+)\]/g, (m, k) => {
      if (k in extra && extra[k] != null) return String(extra[k]);
      if (k in t) return t[k] ? hhmm(t[k]) : m;
      if (k === 'n') return String(players().length);
      return m;
    });
  }

  // ---------- trigger matching ----------
  const itemCat = (seg, item) => {
    const s = (content.segments || []).find(x => x.id === seg);
    const all = [...(s?.items || []), ...(s?.pool || [])];
    return all.find(i => i.id === item)?.cat ?? null;
  };
  const CAT = { P: 'past', S: 'scheduled', U: 'unknowable' };
  const catName = c => CAT[c] || c;
  const inputMatches = (want, p) => !want || p.kind === want || p.kind === KIND_ALIAS[want] || String(p.input || '').includes(want)
    || (api.ctx && (() => { try { return api.ctx().peek(p.seg)?.[want] === p.input; } catch { return false; } })());
  const rewoundYet = () => tl.history().some(e => e.ev === 'op' && e.op === 'rewind');

  function matches(h, ev, p) {
    const at = h.at;
    if (at.seg && at.seg !== p.seg) return false;           // replays (`seg~n`) carry no haunts
    if (at.requires === 'no-rewind-yet' && rewoundYet()) return false;
    switch (ev) {
      case 'enter': return !p.again;
      case 'exit': return true;
      case 'reveal': {
        if (at.item) return p.item === at.item;
        if (at.cat) {
          const cats = [].concat(at.cat);
          if (!p.item || !cats.includes(catName(itemCat(p.seg, p.item)))) return false;
          if (at.skip?.includes(p.item)) return false;
          const key = `${h.id}:cat`; const c = (mem().counts[key] = (mem().counts[key] || 0) + 1); save();
          return c === (at.nth || 1);
        }
        if (at.card != null) return cardNumber(p) === at.card;
        if (typeof at.n === 'number') return p.n === at.n;
        return false;
      }
      case 'timer': return inputMatches(at.input, p) && p.elapsed >= (at.elapsed || 0);
      case 'answers-closed': return inputMatches(at.input, p);
      case 'join': return (p.count || 0) >= (at.count || 1);
      case 'submit': return inputMatches(at.input, p);
      case 'step': return at.step == null || stepCount(p.seg) === at.step;
      default: return false;
    }
  }
  function cardNumber(p) {
    const c = p.card || (() => { try { return api.ctx().peek(p.seg)?.runs?.[p.run]?.card; } catch { return null; } })();
    if (!c) return null;
    if (typeof c.n === 'number') return c.n;
    const deck = content.decks?.oracle?.cards || [];
    const i = deck.findIndex(d => d.name === c.name);
    return i >= 0 ? (deck[i].n ?? i + 1) : null;
  }
  const stepCount = seg => mem().steps[seg] || 0;

  // ---------- showing ----------
  const busy = { offer: false };
  // v2 (user note 5): a TV-only presence dialog stays until the conductor closes it ('close ghost
  // dialogs', or the key d on the TV): no autoClose, no closeOnShow. A host reload loses them.
  const kept = new Set();
  const openKept = () => [...kept].filter(h => h && !h.closed);
  // Safety cap (orchestrator, 5d): at most MAX_KEPT such dialogs stay open; a new one first closes the
  // oldest, so a few missed closes never bury the question text (seen in the v2 evening screenshots).
  const MAX_KEPT = 2;
  function makeRoom() { const open = openKept(); while (open.length >= MAX_KEPT) { const h = open.shift(); try { h.close?.(); } catch {} kept.delete(h); } }
  function keep(handle) {
    if (!handle) return handle;
    kept.add(handle);
    handle.clicked?.then?.(() => kept.delete(handle));
    return handle;
  }

  function tvDialog(spec, more = {}) {
    if (!api.stage?.dialog) return null;
    try { return api.stage.dialog({ ...spec, ...more }); } catch (e) { log('tv dialog failed', e?.message); return null; }
  }
  // An overlay dialog on some phones (to: [pid]) or every phone (to omitted). Returns {iid, result}.
  function phoneDialog(spec, { to, seconds } = {}) {
    const ctx = api.ctx();
    const iid = ctx.ask('dialog', spec, { ...(to ? { to } : {}), overlay: true, owner: 'ghost', ...(seconds ? { seconds } : {}) });
    const result = ctx.wait(iid, { need: to ? to.length : Math.max(1, players().length), seconds: seconds ?? 3600 });
    return { iid, result, close: () => { try { api.ctx().close(iid); } catch {} } };
  }
  // A short line on one phone, shown over its screen for SEC.result seconds; no buttons, nothing waits.
  function phoneNote(pid, voice) {
    try { api.ctx().ask('dialog', { title: mem().title, text: '', voice, buttons: [] }, { to: [pid], overlay: true, owner: 'ghost', seconds: SEC.result }); } catch {}
  }
  const specOf = h => ({ title: h.dialog?.title || mem().title, text: h.dialog?.text || '', buttons: h.dialog?.buttons || ['OK'] });

  async function presence(h, p) {
    const spec = specOf(h); const extra = {};
    if (h.where === 'phone' || h.where === 'tv+phone') {
      let pid = null;
      if (h.at.phone === 'joiner' || h.at.phone === 'submitter') pid = p.pid;
      else pid = api.pickPlayer?.();
      if (!pid) return;
      if (h.at.phone === 'submitter' && p.input) {
        try { const v = api.ctx().answers(p.input)?.[pid]; if (v?.ms != null) extra.x = (v.ms / 1000).toFixed(1); } catch {}
      }
      extra.Name = nameOf(pid);
      // [k]: the number of a ghost this player is guessing (H7d), from its guess-author spec (review-3 #7)
      if (/\[k\]/.test(spec.text) && p.input) {
        try { const inp = api.state?.()?.inputs?.[p.input]; const it = inp?.per?.[pid]?.items || inp?.spec?.items || []; if (it[0]?.n != null) extra.k = it[0].n; } catch {}
      }
      let ptext = fill(spec.text, extra);
      if (/\[k\]/.test(ptext)) ptext = ptext.replace(/ghost \[k\]/g, 'this ghost').replace(/\[k\]/g, 'this one');
      const d = phoneDialog({ ...spec, title: fill(spec.title, extra), text: ptext }, { to: [pid], seconds: SEC.presencePhone });
      d.result.then(d.close);
      if (h.where === 'phone') return;
    }
    const tvOnly = h.where === 'tv';
    const handle = tvOnly ? (makeRoom(), keep(tvDialog({ ...spec, text: fill(spec.text, extra) })))
      : tvDialog({ ...spec, text: fill(spec.text, extra) }, { autoClose: SEC.presenceTv * 1000 * scale, closeOnShow: true });
    if (h.id === 'H5a' && handle?.flicker) { await sleep(1.5); handle.flicker(words.titles?.named || '2026', 200); }
  }

  // The offer flow (ARCHITECTURE § 10). Returns {by: 'tap'|'timeout'|'exorcise', button, result}.
  async function offer(h, p) {
    const op = h.op, args = { ...(h.args || {}) };
    if (!legal(h)) { log('offer skipped (guard)', h.id); return { by: 'skipped' }; }
    if (busy.offer) { log('offer skipped (busy)', h.id); return { by: 'busy' }; }
    const pid = api.pickPlayer?.(); if (!pid) return { by: 'skipped' };
    busy.offer = true;
    try {
      const name = nameOf(pid), spec = specOf(h), ex = { Name: name, operation: op };
      const text = fill(spec.text, ex), flow = words.flow || {};
      const tv = tvDialog({ ...spec, text, footer: fill(flow.open?.tv || 'Waiting for [Name].', ex), seconds: SEC.offer * scale });
      const phone = phoneDialog({ ...spec, text, voice: flow.open?.phone || 'it is asking you.', seconds: SEC.offer }, { to: [pid], seconds: SEC.offer });
      const alert = api.notify?.({ text: fill(flow.open?.conductor || 'ghost → [Name] · [operation]', ex).replace(/\s*·\s*\[exorcise\]\s*$/, ''), actions: ['exorcise'] }, { seconds: SEC.offer }) || new Promise(() => {});
      const out = await Promise.race([
        phone.result.then(got => (got && got[pid] != null ? { by: 'tap', button: +got[pid].button } : { by: 'timeout' })),
        alert.then(a => (a === 'exorcise' ? { by: 'exorcise' } : new Promise(() => {}))),
      ]);
      phone.close(); api.cancelAlert?.();
      let line;
      if (out.by === 'exorcise') {
        line = exorciseLine();
      } else {
        if (out.by === 'timeout') out.button = h.onTimeout ?? (spec.buttons.length - 1);
        const label = spec.buttons[out.button] ?? '';
        line = fill(out.by === 'tap' ? flow.tap?.tv || '[Name] chose [button].' : flow.timeout?.tv || 'I choose [button].', { ...ex, button: label });
      }
      tv?.update?.({ footer: '' }); tv?.line?.(line);
      // the chosen phone hears how it ended (STORY §4.5.2): its own line, or the same exorcise line
      const phoneLine = out.by === 'tap' ? (flow.tap?.phone || 'done. it will remember that.')
        : out.by === 'timeout' ? (flow.timeout?.phone || 'it chose for you.') : line;
      phoneNote(pid, phoneLine);
      mem().results.push({ id: h.id, by: out.by, button: out.button ?? null, pid, at: now() }); save();
      log(h.id, out.by, out.button);
      if (out.by !== 'exorcise') {
        const bop = (h.buttons || [])[out.button];
        if (bop) out.result = await run(h, bop, args, out.by === 'tap' ? pid : null, tv);
      }
      await sleep(SEC.result); tv?.close?.();
      return out;
    } finally { busy.offer = false; }
  }

  function exorciseLine() {
    const lines = words.exorciseLines || ['Exorcised.'];
    const line = lines[mem().exorcisms++ % lines.length]; save();
    return line;
  }

  // Is the row's operation legal right now? (the guard, checked before any dialog opens)
  function legal(h) {
    const args = h.args || {};
    if (h.op === 'fork') {
      const pair = args.pair || h.stage2?.options;
      return tl.forkOptions().some(([a, b]) => pair && pair.includes(a) && pair.includes(b));
    }
    if (h.op === 'rewind') return tl.can('rewind', args).ok;
    if (h.op === 'skip') return tl.can('skip').ok;
    if (h.op === 'chaos') {
      if (!tl.can('chaos', args).ok) return false;
      const r = api.round?.(); if (!r) return false;
      return r.canChaos ? !!r.canChaos(api.ctx(), { effect: args.effect })?.ok : !!r.chaos;
    }
    return true;
  }

  async function run(h, op, args, by, tv) {
    if (op === 'fork') return fork(h, tv);
    if (op === 'chaos') {
      const r = api.round?.(); const res = r?.chaos?.(api.ctx(), { effect: args.effect, by });
      if (res && res.ok === false) { log('chaos refused', h.id, res.reason); return res; }
      return tl.apply('chaos', { effect: args.effect }, by ? 'player' : 'ghost');
    }
    if (!tl.can(op, args).ok) { log('guard refused at apply', h.id, op); return null; }
    return tl.apply(op, op === 'skip' ? {} : args, by ? 'player' : 'ghost');
  }

  // Stage 2 of a fork: the room votes which segment stays; the loser is dropped. The conductor can still
  // exorcise while the room votes (STORY §4.5.2 step 2, review-3 #2): that cancels the drop. The vote is a
  // group-choice input opened through ctx (as host.vote does), so an exorcise can close it at once.
  async function fork(h, tv) {
    const s2 = h.stage2 || {}, ids = s2.options || h.args?.pair || [];
    const options = ids.map((id, i) => ({ id, title: s2.buttons?.[i] || segTitle(id) }));
    tv?.close?.();
    // v2: the room vote gets SEC.vote (60 s) and ends as soon as everyone has voted; the offer keeps 30 s.
    const tv2 = tvDialog({ title: s2.title || mem().title, text: s2.text || 'Which one stays?', buttons: options.map(o => o.title),
      footer: words.flow?.forkWaiting || 'Waiting for all of you.', seconds: SEC.vote * scale, place: 'center' });
    const ctx = api.ctx();
    const iid = ctx.ask('group-choice', { prompt: s2.text || 'Which one stays?', options }, { seconds: SEC.vote, owner: 'vote' });
    const voted = ctx.wait(iid, { need: Math.max(1, players().length), seconds: SEC.vote }).then(got => ({ by: 'vote', got }));
    const alert = api.notify?.({ text: `ghost → the room votes: ${options.map(o => o.title).join(' or ')}`, actions: ['exorcise'] }, { seconds: SEC.vote }) || new Promise(() => {});
    const out = await Promise.race([voted, alert.then(a => (a === 'exorcise' ? { by: 'exorcise' } : new Promise(() => {})))]);
    try { api.ctx().close(iid); } catch {}
    api.cancelAlert?.();
    if (out.by === 'exorcise') {
      const line = exorciseLine();
      mem().results.push({ id: h.id, stage: 2, by: 'exorcise', button: null, pid: null, at: now() }); save();
      log(h.id, 'stage 2 exorcised');
      tv2?.update?.({ footer: '' }); tv2?.line?.(line);
      await sleep(SEC.result); tv2?.close?.();
      return { exorcised: true };
    }
    const tally = Object.fromEntries(ids.map(id => [id, 0]));
    for (const v of Object.values(out.got || {})) if (v?.option in tally) tally[v.option]++;
    const max = Math.max(0, ...Object.values(tally));
    const leaders = ids.filter(id => tally[id] === max);
    const winner = max === 0 || leaders.length !== 1 ? (s2.onTie || ids[0]) : leaders[0];   // no votes or a tie: the ghost's choice
    mem().results.push({ id: h.id, stage: 2, by: 'room', tally, winner, at: now() }); save();
    if (!tl.can('fork', { winner }).ok) { tv2?.close?.(); log('fork refused at apply', winner); return null; }
    const res = await tl.apply('fork', { winner }, 'room');
    const loser = res.drop;
    tv2?.update?.({ footer: '' });
    tv2?.line?.(fill(words.flow?.forkResult || '[Winner] stays. [Loser] will never have happened.', { Winner: segTitle(winner), Loser: segTitle(loser) }));
    const after = words.afterDrop?.[loser];
    mem().afterDrop = { dropped: loser, kept: winner, host: after?.host || null, transition: after?.transition || null }; save();
    if (after?.host) api.notify?.({ text: 'say: ' + after.host, actions: ['ok'] }, { seconds: 25 });
    await sleep(SEC.result); tv2?.close?.();
    return res;
  }

  // ---------- the two set pieces ----------

  // Round 4's reveal (STORY §4.5.5): on every screen, then the title bar becomes "2026".
  async function introduce() {
    const R = words.reveal || {}, [s1, s2] = R.steps || [];
    if (!s1) return;
    const tv = tvDialog({ title: s1.title, text: s1.text, buttons: s1.buttons, place: 'center' });
    const d1 = phoneDialog({ title: s1.title, text: s1.text, buttons: s1.buttons }, { seconds: 20 });
    // step 2 comes 4 s later, or as soon as any phone taps (STORY §4.5.5)
    let offTap = () => {};
    const firstTap = new Promise(r => { offTap = tl.on('submit', p => { if (p.input === d1.iid) r(); }); });
    await Promise.race([d1.result, firstTap, sleep(s2?.after ?? 4)]);
    offTap();
    d1.close();
    if (!s2) { tv?.close?.(); return; }
    setTitle(words.titles?.named || s2.title || '2026');
    tv?.update?.({ title: words.titles?.named || s2.title, text: s2.text, buttons: s2.buttons });
    const d2 = phoneDialog({ title: words.titles?.named || s2.title, text: s2.text, buttons: s2.buttons }, { seconds: 15 });
    const got = await d2.result; d2.close();
    if (Object.values(got || {}).some(v => +v?.button === 1) && R.onNo) tv?.line?.(R.onNo);
    if (R.host) api.notify?.({ text: 'say: ' + R.host, actions: ['ok'] }, { seconds: 20 });
    await sleep(6); tv?.close?.();
  }

  // 00:00 (H00a): the ghost stops responding on the TV. After 4 s the text becomes "2026 has closed." and
  // the dialog fades, before the host's midnight sequence reaches the truths (review-3 #6). The phones'
  // [Let it go] dialog belongs to js/midnight.js, which opens it by the phone's own clock (review-3 #5).
  async function midnight() {
    if (fired('H00a')) return;
    markFired('H00a');
    const M = words.midnight || {};
    setTitle(words.titles?.closed || '2026 (not responding)');
    const tv = M.tv ? tvDialog({ title: M.tv.title, text: M.tv.text, buttons: M.tv.buttons, place: 'center', state: 'hung' }) : null;
    await sleep(M.tv?.after ?? 4);
    if (M.tv?.then) tv?.update?.({ text: M.tv.then, buttons: [] });
    await sleep(2);
    tv?.close?.();
  }

  // ---------- dispatch ----------
  async function play(h, ev, p) {
    if (fired(h.id)) return;
    if (h.id === 'H15a') { markFired(h.id); return; }          // the beginning round shows "Restart the year? [Yes]" itself
    markFired(h.id);
    if (h.at.delay) await sleep(h.at.delay);
    if (ev === 'reveal') { await sleep(REVEAL_DELAY); await api.stage?.settled?.(); }
    // An enter or exit presence waits for the segment's first slide: a dialog opened before that show()
    // would be closed by it at once (closeOnShow; review-3 #1). An exit presence waits for the next enter.
    const isPresence = !h.op || h.op === 'presence';
    if (isPresence && !h.dialogRef && (ev === 'enter' || ev === 'exit')) {
      if (ev === 'exit') await new Promise(r => { const off = tl.on('enter', () => { off(); r(); }); setTimeout(() => { off(); r(); }, 90000 * scale); });
      await sleep(SHOW_DELAY); await api.stage?.settled?.();
    }
    try {
      if (h.dialogRef === 'reveal') return await introduce();
      if (h.dialogRef === 'midnight') return await midnight();
      if (!h.op || h.op === 'presence') return await presence(h, p);
      return await offer(h, p);
    } catch (e) { log('haunt failed', h.id, e?.message); }
  }

  function handler(ev) {
    return async p => {
      if (ev === 'step') {
        mem().steps[p.seg] = (mem().steps[p.seg] || 0) + 1; save();
        // The gallery appears on a step, not a reveal mark (js/rounds/ghosts.js).
        const g = haunts.find(h => h.at.event === 'reveal' && h.at.n === 'gallery' && h.at.seg === p.seg);
        if (g && !fired(g.id)) { try { if (api.ctx().peek(p.seg)?.phase === 'gallery') await play(g, 'reveal', p); } catch {} }
      }
      if (ev === 'enter') mem().steps[p.seg] = 0;
      const list = [...(byEvent[ev] || [])];
      if (ev === 'timer') for (const h of byEvent['answers-closed'] || []) if (p.remaining != null && p.remaining <= 1) list.push(h);
      const due = list.filter(h => !fired(h.id));
      const waits = [];
      for (const h of due) {
        const evName = h.at.event === 'answers-closed' ? 'answers-closed' : ev;
        if (h.at.n === 'gallery') continue;
        if (!matches(h, evName, p)) continue;
        const w = play(h, evName, p);
        if (ev === 'exit' && h.op && h.op !== 'presence') waits.push(w);   // only an offer (a fork) holds the next segment
      }
      if (waits.length) await Promise.all(waits);   // a fork must finish before the next segment starts
    };
  }

  const offs = [];
  for (const ev of ['enter', 'exit', 'reveal', 'timer', 'join', 'submit', 'step']) offs.push(tl.on(ev, handler(ev)));

  // The midnight clock: checked every second; fires once at or after 00:00 on 1 January.
  const midnightAt = opts.midnightAt ?? new Date(new Date(now()).getFullYear() + (new Date(now()).getMonth() === 11 ? 1 : 0), 0, 1).getTime();
  const clock = setInterval(() => { if (now() >= midnightAt && tl.started && haunts.some(h => h.id === 'H00a')) midnight(); }, 1000);

  return {
    haunts, fired: () => [...mem().fired], results: () => [...mem().results], get busy() { return busy.offer; },
    fire: (id, p = {}) => { const h = haunts.find(x => x.id === id); return h ? play(h, h.at.event, { seg: h.at.seg, ...p }) : null; },
    midnight, title: () => mem().title,
    // the conductor's 'close ghost dialogs (n)' (v2 note 5)
    openDialogs: () => openKept().map(h => ({ title: h.spec?.title ?? mem().title, text: h.spec?.text ?? '' })),
    closeDialogs() { const list = openKept(); list.forEach(h => { try { h.close?.(); } catch {} }); kept.clear(); return list.length; },
    stop() { offs.forEach(f => f()); clearInterval(clock); },
  };
}
