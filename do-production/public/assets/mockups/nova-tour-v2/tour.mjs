const tour = document.querySelector('[data-tour]');
const CLIPS_READY = true; // the real-app clips (Security 11f86341 for T-02, T-03, T-05, T-06) are in media/
const CLIPS_HELD = new Set(['media/T-02.mp4', 'media/T-03.mp4']);

const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
const NOVA_IMG = '../../team/nova-roster-thumb.jpg';
const NEW_LINE = 'Forum hours: weekdays, 9:00 to 17:00 CET. Questions that come in at the weekend are answered on Monday.';
const ANSWER = 'We answer on the forum on weekdays, 9:00 to 17:00 CET. Questions that come in at the weekend are answered on Monday.';

const $ = (root, sel) => root.querySelector(sel);
const $$ = (root, sel) => [...root.querySelectorAll(sel)];
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const button = (cls, text) => {
  const b = el('button', cls, text);
  b.type = 'button';
  return b;
};
const novaAvatar = (size) => {
  const a = el('span', 'ava');
  const img = el('img');
  img.src = NOVA_IMG;
  img.alt = '';
  img.width = size;
  img.height = size;
  img.draggable = false;
  a.append(img);
  return a;
};

const timers = new Set();
const later = (fn, ms) => {
  const t = setTimeout(() => { timers.delete(t); fn(); }, ms);
  timers.add(t);
  return t;
};
const wait = (ms) => new Promise((r) => later(r, mq.matches ? 0 : ms));
const typeInto = (node, text, { prop = 'textContent', speed = 16, onTick } = {}) => new Promise((r) => {
  if (mq.matches) { node[prop] = text; onTick?.(); r(); return; }
  let i = 0;
  const tick = () => {
    i += 1;
    node[prop] = text.slice(0, i);
    onTick?.();
    if (i >= text.length) r(); else later(tick, speed);
  };
  tick();
});
const pulse = (n) => {
  if (mq.matches) return;
  n.classList.remove('is-pulse');
  void n.offsetWidth;
  n.classList.add('is-pulse');
};
const focusIn = (n) => {
  n.focus({ preventScroll: true });
  n.scrollIntoView({ block: 'nearest' });
};

const aimed = new Map(); // step number → the control that carries the marker
const unmark = (n) => { n.classList.remove('is-next'); n.removeAttribute('data-here'); };
function aim(step, target, where = 'below') {
  const old = aimed.get(step);
  if (old) unmark(old);
  aimed.delete(step);
  if (target) {
    target.classList.add('is-next');
    target.dataset.here = where;
    aimed.set(step, target);
  }
  syncNext();
}

const live = $(tour, '[data-say]');
let pending = '';
let sayTimer = 0;
const say = (msg) => {
  pending = pending ? `${pending} ${msg}` : msg;
  if (sayTimer) return;
  live.textContent = '';
  sayTimer = later(() => { live.textContent = pending; pending = ''; sayTimer = 0; }, 80);
};

const pressGroup = (buttons, onPick) => buttons.forEach((b) => b.addEventListener('click', () => {
  buttons.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  onPick(b);
}));
const isOff = (b) => b.getAttribute('aria-disabled') === 'true';

let lastDrag = 0;
const justDragged = () => performance.now() - lastDrag < 400;

function draggable(item, { handle = item, targets, onDrop, canDrag = () => true }) {
  handle.classList.add('is-grab');
  item.addEventListener('dragstart', (e) => e.preventDefault());
  handle.addEventListener('pointerdown', (e) => {
    if ((e.pointerType === 'mouse' && e.button !== 0) || !canDrag()) return;
    const id = e.pointerId;
    const sx = e.clientX;
    const sy = e.clientY;
    let ghost = null;
    let over = null;
    let zones = [];
    let ox = 0;
    let oy = 0;

    const move = (ev) => {
      if (ev.pointerId !== id) return;
      if (!ghost) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
        const r = item.getBoundingClientRect();
        ox = sx - r.left;
        oy = sy - r.top;
        ghost = item.cloneNode(true);
        $$(ghost, '[id]').forEach((n) => n.removeAttribute('id'));
        ghost.classList.remove('is-lifted');
        unmark(ghost);
        $$(ghost, '.is-next').forEach(unmark);
        ghost.classList.add('drag-ghost');
        ghost.setAttribute('aria-hidden', 'true');
        ghost.inert = true;
        ghost.hidden = false;
        ghost.style.width = `${r.width}px`;
        tour.append(ghost);
        item.classList.add('is-lifted');
        document.body.classList.add('is-dragging');
        zones = targets();
        zones.forEach((z) => z.classList.add('is-ready'));
      }
      ev.preventDefault();
      ghost.style.transform = `translate(${ev.clientX - ox}px, ${ev.clientY - oy}px)`;
      const hit = document.elementFromPoint(ev.clientX, ev.clientY);
      const zone = zones.find((z) => z.contains(hit)) || null;
      if (zone !== over) {
        over?.classList.remove('is-over');
        zone?.classList.add('is-over');
        over = zone;
      }
    };

    const end = (ev) => {
      if (ev.pointerId !== id) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (!ghost) return;
      lastDrag = performance.now();
      ghost.remove();
      item.classList.remove('is-lifted');
      document.body.classList.remove('is-dragging');
      zones.forEach((z) => z.classList.remove('is-ready', 'is-over'));
      if (over && ev.type === 'pointerup') onDrop(over);
    };

    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  });
}

const log = [];
const record = (what, verdict) => log.push({ what, v: verdict, at: new Date() });
const loadedAt = Date.now();

function stepTeam(v) {
  const team = $(v, '[data-drop="team"]');
  const list = $(v, '[data-team]');
  const empty = $(v, '[data-empty]');
  $$(v, '[data-agent]').forEach((card) => {
    const btn = $(card, '[data-add]');
    const name = $(card, 'strong').textContent;
    const placed = () => card.classList.contains('is-placed');
    const add = () => {
      if (placed()) return;
      card.classList.add('is-placed');
      btn.textContent = '✓ On your team';
      btn.setAttribute('aria-disabled', 'true');
      const who = el('span');
      who.append(el('strong', null, name), el('small', null, '✓ On your team'));
      const member = el('li', 'mk-member');
      member.append($(card, '.ava').cloneNode(true), who);
      list.append(member);
      empty.hidden = true;
      team.classList.add('has-members');
      pulse(team);
      say(`${name} is on your team.`);
      if (card.dataset.agent === 'nova') { aim(1, null); markDone(1); }
    };
    btn.addEventListener('click', () => { if (!justDragged()) add(); });
    draggable(card, { handle: $(card, '.mk-grip'), targets: () => [team], onDrop: add, canDrag: () => !placed() });
  });
  aim(1, $(v, '[data-agent="nova"] [data-add]'), 'below');
}

function stepBrain(v) {
  const newDoc = $(v, '[data-newdoc]');
  const form = $(v, '[data-form]');
  const area = $(v, '[data-drop="knowledge"]');
  const create = $(v, '[data-create]');
  let readers = 'all';
  let added = false;

  newDoc.addEventListener('click', () => {
    if (added || isOff(newDoc)) return;
    form.hidden = false;
    area.classList.add('is-aim');
    aim(2, create, 'left');
    focusIn(create);
    say('New document form open. Title: Forum hours. Knowledge area: knowledge. Press Create, or drag it onto Knowledge on the map.');
  });
  pressGroup($$(form, '[data-vis]'), (b) => { readers = b.dataset.vis; });

  const add = () => {
    if (added) return;
    added = true;
    form.hidden = true;
    newDoc.setAttribute('aria-disabled', 'true');
    area.classList.remove('is-aim');
    area.classList.add('is-filled');
    $(area, '[data-count]').textContent = '8';
    pulse(area);
    $(v, '[data-newdot]').hidden = false;
    const doc = el('li', 'br-doc is-new');
    doc.tabIndex = -1;
    doc.append(el('strong', null, 'Forum hours'), el('small', null, `knowledge${readers === 'local' ? ' · local-only' : ''}`));
    $(v, '[data-docs]').prepend(doc);
    $(v, '[data-doccount]').textContent = '61 documents';
    $(v, '[data-foot]').textContent = '61 / 61 documents · 7 dimensions';
    aim(2, null);
    focusIn(doc);
    say(`Forum hours is in the Brain, under Knowledge, as forum-hours.md. ${readers === 'local' ? 'Local only.' : 'Everyone in the company can read it.'}`);
    markDone(2);
  };
  create.addEventListener('click', () => { if (!justDragged()) add(); });
  draggable(form, { handle: $(form, '[data-handle]'), targets: () => [area], onDrop: add, canDrag: () => !added });
  aim(2, newDoc, 'below-end');
}

const onTopic = (q) => /forum|weekend|monday/i.test(q);
const NEED_DOC = 'Nova can only find Forum hours once it is in the Brain. Do step 2 first.';

function stepChat(v) {
  const logEl = $(v, '[data-log]');
  const suggest = $(v, '[data-suggest]');
  const form = $(v, '[data-compose]');
  const input = $(form, 'input');
  const note = $(v, '[data-note]');
  const offTopic = note.textContent;
  let asked = false;
  const toEnd = () => { logEl.scrollTop = logEl.scrollHeight; };

  const ask = async (question) => {
    if (!done.has(2)) { note.textContent = NEED_DOC; note.hidden = false; say(note.textContent); asked = false; aim(3, tour.querySelector('[data-go="2"]')); return; }
    if (asked) return;
    asked = true;
    const hadFocus = suggest.contains(document.activeElement);
    suggest.hidden = true;
    note.hidden = true;
    input.value = '';
    $(v, '[data-empty]')?.remove();
    logEl.append(el('p', 'msg-me', question), el('span', 'msg-meta', 'Saved'));

    const from = el('div', 'msg-from');
    from.append(el('strong', null, 'Nova'), el('span', 'v-tag', 'AI'), el('span', 'v-tag', 'Local'));
    const text = el('p', 'msg-text');
    const dots = el('span', 'msg-typing');
    dots.append(el('i'), el('i'), el('i'));
    text.append(dots);
    const card = el('div', 'msg-card');
    card.append(from, text);
    const msg = el('div', 'msg-ai');
    msg.append(novaAvatar(28), card);
    logEl.append(msg);
    toEnd();
    say('Nova is answering.');

    await wait(1000);
    text.textContent = '';
    const reply = /\b(who|drafts?)\b/i.test(question) ? 'Devon drafts each answer and a teammate posts it.' : ANSWER;
    await typeInto(text, reply, { onTick: toEnd });

    const line = el('div', 'brainline');
    const said = el('p');
    said.append(el('strong', null, 'Searched Brain first'), ' — 1 match, before it wrote a word');
    const view = button(null, 'view matches');
    const matches = el('ul', 'matches');
    matches.id = 'tour-matches';
    matches.hidden = true;
    const hit = el('li');
    hit.append(el('code', null, 'forum-hours.md'), el('span', null, 'Forum hours'), el('small', null, 'knowledge'));
    matches.append(hit);
    view.setAttribute('aria-expanded', 'false');
    view.setAttribute('aria-controls', matches.id);
    view.addEventListener('click', () => {
      const open = matches.hidden;
      matches.hidden = !open;
      view.setAttribute('aria-expanded', String(open));
      if (open) { say('1 match: forum-hours.md, Forum hours, in knowledge.'); toEnd(); }
    });
    view.addEventListener('click', () => { if (aimed.get(3) === view) aim(3, null); }, { once: true });
    line.append(said, view);
    card.append(line, matches);
    aim(3, view, 'below-end');
    if (hadFocus) focusIn(view);
    toEnd();
    say(`Nova: ${reply} Searched Brain first — 1 match, before it wrote a word. Press view matches to see it.`);
    markDone(3);
  };

  $(v, '[data-ask]').addEventListener('click', (e) => ask(e.currentTarget.textContent));
  aim(3, $(v, '[data-ask]'), 'above');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q || asked) return;
    if (onTopic(q)) { ask(q); return; }
    note.textContent = offTopic;
    note.hidden = false;
    say(note.textContent);
  });
}

const SEARCH_TOPIC = /forum|weekend|monday|hours/i;
const OTHER_PAGES = ['Forum guidelines', 'Answer an approval', 'Who does what', 'The first ten minutes'];
const SENTENCES = [
  'We answer on the forum on weekdays, 9:00 to 17:00 CET.',
  'Devon drafts each answer and a teammate posts it.',
  'Questions that come in at the weekend are answered on Monday.',
];
const bestSentence = (q) => {
  if (/who|post|draft|write/i.test(q)) return SENTENCES[1];
  if (/weekend|saturday|sunday|monday/i.test(q)) return SENTENCES[2];
  return SENTENCES[0];
};

function stepSearch(v) {
  const input = $(v, 'input');
  const results = $(v, '[data-results]');
  const none = $(v, '[data-none]');
  const noMatch = none.textContent;
  let debounce = 0;
  let typing = false;
  let shown = 'empty'; // what the list last showed: empty, need, none or the result count

  const show = (raw, announce = false) => {
    const q = raw.trim();
    results.replaceChildren();
    results.hidden = true;
    none.hidden = true;
    const tell = (state, msg) => {
      if (announce || state !== shown) say(msg);
      shown = state;
    };
    if (q.length < 3) { shown = 'empty'; return; }
    if (!SEARCH_TOPIC.test(q)) { none.textContent = noMatch; none.hidden = false; tell('none', none.textContent); return; }
    if (!done.has(2)) { none.textContent = NEED_DOC; none.hidden = false; tell('need', none.textContent); aim(4, tour.querySelector('[data-go="2"]')); return; }
    const top = el('li', 'is-top');
    const snippet = bestSentence(q);
    top.append(el('strong', null, 'Forum hours'), el('span', 'se-meta', 'knowledge · forum-hours.md'), el('span', 'se-snip', snippet));
    results.append(top, ...OTHER_PAGES.map((t) => el('li', null, t)));
    results.hidden = false;
    tell(String(OTHER_PAGES.length + 1), `${OTHER_PAGES.length + 1} results. First: Forum hours. ${snippet}`);
    aim(4, null);
    markDone(4);
  };

  input.addEventListener('input', () => {
    if (typing) return;
    clearTimeout(debounce);
    debounce = later(() => show(input.value), 280);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { clearTimeout(debounce); show(input.value, true); }
  });
  $$(v, '[data-q]').forEach((chip) => chip.addEventListener('click', async () => {
    if (typing) return;
    typing = true;
    aim(4, null);
    clearTimeout(debounce);
    input.value = '';
    await typeInto(input, chip.textContent, { prop: 'value', speed: 28 });
    typing = false;
    show(input.value, true);
  }));
  aim(4, $(v, '[data-q]'), 'below');
}

const BLOCKS = {
  file: { tag: 'Change a passage in a file', title: 'welcome-post-draft.md', sub: 'changes one passage of this file' },
  task: { tag: 'Task for an AI agent', title: 'an AI agent does this', sub: 'an AI agent does this as a task' },
};

function stepWorkflow(v) {
  const slots = $$(v, '[data-slot]');
  const blocks = $$(v, '[data-blk]');
  const run = $(v, '[data-run]');
  const addStep = $(v, '[data-addstep]');
  const status = $(v, '[data-status]');
  const card = $(v, '[data-approval]');
  const fileLine = $(v, '[data-fileline]');
  let phase = 'build'; // build → ready → running → done
  let decide = null;

  const setStatus = (text, cls = '') => {
    status.textContent = text;
    status.className = `wf-status ${cls}`.trim();
  };
  const setState = (slot, text, cls = '') => {
    const chip = $(slot, '.wf-state');
    chip.textContent = text;
    chip.className = `wf-state ${cls}`.trim();
  };

  const fill = (slot, key, i) => {
    const b = BLOCKS[key];
    slot.dataset.key = key;
    slot.classList.add('is-filled');
    const who = el('div', 'wf-node-who');
    who.append(novaAvatar(24), el('strong', null, 'Nova'), el('span', null, 'does this step'));
    const box = el('div', 'wf-node-box');
    box.append(el('span', `wf-node-tag k-${key}`, b.tag), el('strong', null, b.title), el('small', null, b.sub));
    const foot = el('div', 'wf-node-foot');
    foot.append(el('code', null, `forum_hours_${i + 1}`), el('span', 'wf-state', `0${i + 1}`));
    slot.replaceChildren(who, box, foot);
  };

  const place = (key, target) => {
    if (phase !== 'build' || slots.some((s) => s.dataset.key === key)) return;
    const slot = target || slots.find((s) => !s.dataset.key);
    if (!slot || slot.dataset.key) return;
    const i = slots.indexOf(slot);
    fill(slot, key, i);
    const blk = blocks.find((b) => b.dataset.blk === key);
    blk.setAttribute('aria-disabled', 'true');
    const nextBlk = blocks.find((b) => !isOff(b));
    aim(5, nextBlk || null, 'right');
    const msg = `${BLOCKS[key].tag} added as step ${i + 1}.`;
    if (slots.some((s) => !s.dataset.key)) {
      setStatus('Add one more step');
      say(`${msg} Add one more step.`);
      return;
    }
    phase = 'ready';
    addStep.setAttribute('aria-disabled', 'true');
    run.setAttribute('aria-disabled', 'false');
    aim(5, run, 'left');
    setStatus('Ready to run · uses the saved steps', 'is-ready');
    say(`${msg} Ready to run · uses the saved steps. Press Run.`);
  };

  blocks.forEach((b) => {
    b.addEventListener('click', () => { if (!justDragged() && !isOff(b)) place(b.dataset.blk); });
    draggable(b, {
      targets: () => slots.filter((s) => !s.dataset.key),
      onDrop: (slot) => place(b.dataset.blk, slot),
      canDrag: () => phase === 'build' && !isOff(b),
    });
  });
  addStep.addEventListener('click', () => {
    const next = blocks.find((b) => !isOff(b));
    if (next) place(next.dataset.blk);
  });
  aim(5, blocks[0], 'right');

  pressGroup($$(card, '[data-mode]'), (b) => {
    const inline = b.dataset.mode === 'inline';
    $(card, '[data-inline]').hidden = !inline;
    $(card, '[data-side]').hidden = inline;
  });
  const answer = (ok) => {
    if (!decide) return;
    const resolve = decide;
    decide = null;
    card.hidden = true;
    record(ok ? 'approved an approval' : 'rejected an approval', ok ? 'passed' : 'refused');
    focusIn(status);
    resolve(ok);
  };
  $(card, '[data-approve]').addEventListener('click', () => answer(true));
  $(card, '[data-reject]').addEventListener('click', () => answer(false));

  run.addEventListener('click', async () => {
    if (phase !== 'ready') return;
    phase = 'running';
    run.setAttribute('aria-disabled', 'true');
    aim(5, null);
    slots.forEach((s, i) => setState(s, `0${i + 1}`));
    record('started a run', 'passed');
    say('Run started.');
    for (const [i, slot] of slots.entries()) {
      setStatus(`Running · step ${i + 1} of ${slots.length}`);
      setState(slot, 'running', 'is-run');
      await wait(900);
      if (slot.dataset.key === 'task') {
        setState(slot, '✓ done', 'is-ok');
        say(`Step ${i + 1} done.`);
        continue;
      }
      setState(slot, 'waiting for you', 'is-wait');
      setStatus(`Step ${i + 1} is waiting for you`, 'is-wait');
      const open = button('v-btn-main wf-open', 'Open approval');
      $(slot, '.wf-node-foot').append(open);
      open.addEventListener('click', () => {
        card.hidden = false;
        aim(5, $(card, '[data-approve]'), 'below');
        focusIn($(card, '.ap-k'));
        say(`Approval for welcome-post-draft.md. What it says now: Forum hours: (to fill in). What it would say: ${NEW_LINE} Approve or Reject.`);
      });
      aim(5, open, 'below-end');
      focusIn(open);
      say(`Step ${i + 1} is waiting for you. Press Open approval.`);
      const ok = await new Promise((r) => { decide = r; });
      aim(5, null);
      open.remove();
      if (!ok) {
        setState(slot, 'rejected', 'is-no');
        setStatus('Stopped · you rejected it, nothing has been changed. Press ▶ Run to try again.', 'is-wait');
        say('Rejected. Nothing has been changed. The run stopped.');
        phase = 'ready';
        run.setAttribute('aria-disabled', 'false');
        aim(5, run, 'left');
        return;
      }
      setState(slot, '✓ approved', 'is-ok');
      fileLine.textContent = NEW_LINE;
      fileLine.classList.add('is-changed');
      pulse(fileLine);
      say(`Approved. welcome-post-draft.md now says: ${NEW_LINE}`);
    }
    phase = 'done';
    setStatus('Finished · welcome-post-draft.md has the forum hours', 'is-good');
    say('The run finished.');
    markDone(5);
  });
}

const OLDER = [
  { what: 'chat.reply', who: 'Ava', n: 148, v: 'recorded', ago: 4 },
  { what: 'chat.reply', who: 'Vera', n: 147, v: 'recorded', ago: 6 },
  { what: 'chat.reply.parked', who: 'Ava', n: 146, v: 'recorded', ago: 9 },
];
const VERDICT = { passed: ['✓ passed', 'is-pass'], refused: ['× refused', 'is-refused'], recorded: ['· recorded', ''] };
const time12 = (d) => d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
const time24 = (d) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

function stepRecord(v) {
  const rows = $(v, '[data-rows]');
  const refresh = $(v, '[data-refresh]');
  let seen = 0;

  const row = (e, fresh) => {
    const li = el('li', fresh ? 'gv-row is-new' : 'gv-row');
    const t = el('time', null, time12(e.at));
    t.dateTime = e.at.toISOString();
    const mid = el('div');
    mid.append(el('strong', null, e.what), el('small', null, `${e.who} · #${e.n}`));
    const [label, cls] = VERDICT[e.v];
    li.append(t, mid, el('span', `gv-v ${cls}`.trim(), label));
    return li;
  };

  const read = (announce) => {
    const now = new Date();
    const own = log.map((e, i) => ({ ...e, who: 'You', n: 149 + i, fresh: announce && i >= seen })).reverse();
    const older = OLDER.map((e) => ({ ...e, at: new Date(loadedAt - e.ago * 60000) }));
    rows.replaceChildren(...own.map((e) => row(e, e.fresh)), ...older.map((e) => row(e, false)));
    $(v, '[data-read]').textContent = `Read ${time24(now)}`;
    $(v, '[data-chain]').textContent = `Chain ${own.length ? own[0].n : 148} · verification read at ${time24(now)}`;
    $(v, '[data-foot]').textContent = own.length
      ? `The top ${own.length === 1 ? 'row is' : `${own.length} rows are`} yours, from this tour.`
      : 'Nothing from you yet. Do step 5, then press Refresh.';
    if (announce) {
      const added = own.filter((e) => e.fresh).map((e) => e.what);
      say(added.length ? `${added.length} new: ${added.join(', ')}. Newest first.` : $(v, '[data-foot]').textContent);
    }
    seen = log.length;
  };

  refresh.addEventListener('click', () => {
    if (log.length) aim(6, null);
    read(true);
    if (log.length) markDone(6);
  });
  read(false);
  aim(6, refresh, 'left');
}

const scenes = $$(tour, '[data-scene]');
const stepButtons = $$(tour, '[data-go]');
const prev = $(tour, '[data-prev]');
const next = $(tour, '[data-next]');
const count = $(tour, '[data-stepcount]');
const last = scenes.length - 1;
const setups = { 1: stepTeam, 2: stepBrain, 3: stepChat, 4: stepSearch, 5: stepWorkflow, 6: stepRecord };
const done = new Set();
let at = 0;

stepButtons.forEach((b) => {
  b.dataset.mark = $(b, 'span').textContent;
  b.dataset.label = b.lastChild.textContent.trim();
});

function syncNext() {
  next.classList.toggle('is-next', at === 0 || (at < last && done.has(at) && !aimed.has(at)));
}

function markDone(n) {
  if (done.has(n)) return;
  done.add(n);
  const b = stepButtons[n];
  b.classList.add('is-done');
  $(b, 'span').textContent = '✓';
  b.setAttribute('aria-label', `${b.dataset.label}, done`);
  $(scenes[n], '[data-done]').hidden = false;
  say(`Step ${n} done.`);
  syncNext();
}

const go = (n) => {
  const hadNext = document.activeElement === next;
  at = Math.max(0, Math.min(last, n));
  scenes.forEach((s, i) => { s.hidden = i !== at; s.classList.toggle('is-on', i === at); });
  stepButtons.forEach((b, i) => {
    if (i === at) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  });
  prev.disabled = at === 0;
  next.hidden = at === last;
  next.textContent = at === 0 ? 'Start the tour →' : at === last - 1 ? 'Finish →' : 'Next →';
  count.textContent = at === 0 ? 'Start' : at === last ? 'Done' : `Step ${at} of ${last - 1}`;
  if (at === last && hadNext) $(scenes[last], '.tour-btn-main').focus();
  syncNext();
};

const sideTpl = document.getElementById('tpl-side');
$$(tour, '.app').forEach((app) => {
  const side = sideTpl.content.firstElementChild.cloneNode(true);
  $$(side, '[data-nav]').forEach((n) => n.classList.toggle('is-on', n.dataset.nav === app.dataset.active));
  app.prepend(side);
});

const mountAll = () => {
  Object.entries(setups).forEach(([n, setup]) => {
    const view = $(scenes[n], '[data-view]');
    const tpl = document.querySelector(`template[data-tpl="${n}"]`);
    view.replaceChildren(tpl.content.cloneNode(true));
    view.scrollTop = 0;
    setup(view);
  });
};

const startOver = () => {
  timers.forEach((t) => clearTimeout(t));
  timers.clear();
  sayTimer = 0;
  pending = '';
  log.length = 0;
  done.clear();
  aimed.clear();
  stepButtons.forEach((b) => {
    b.classList.remove('is-done');
    b.removeAttribute('aria-label');
    $(b, 'span').textContent = b.dataset.mark;
  });
  $$(tour, '[data-done]').forEach((d) => { d.hidden = true; });
  mountAll();
  go(0);
  next.focus();
  say('The tour started over.');
};

if (CLIPS_READY) {
  const box = document.querySelector('[data-clipbox]');
  const media = box && box.querySelector('[data-clipmedia]');
  let opener = null;
  const closeClip = () => {
    if (!box || !box.open) return;
    media.querySelectorAll('video').forEach((v) => v.pause());
    box.close();
  };
  if (box && media) {
    box.addEventListener('close', () => { media.replaceChildren(); if (opener) opener.focus(); });
    box.addEventListener('click', (e) => { if (e.target === box) closeClip(); });
    box.querySelector('[data-clipclose]').addEventListener('click', closeClip);
    const clipNote = document.querySelector('[data-clipnote]');
    if (clipNote) clipNote.hidden = false;
    $$(tour, '[data-clip]').forEach((a) => {
      if (CLIPS_HELD.has(a.dataset.clip)) return;
      a.hidden = false;
      a.addEventListener('click', (e) => {
        e.preventDefault();
        opener = a;
        const src = a.dataset.clip;
        let el;
        if (/\.gif$/i.test(src)) {
          el = document.createElement('img');
          el.alt = 'The same step, filmed in the real app';
        } else {
          el = document.createElement('video');
          el.controls = true; el.muted = true; el.playsInline = true; el.loop = true; el.preload = 'metadata';
          el.setAttribute('aria-label', 'The same step, filmed in the real app');
          if (!mq.matches) el.autoplay = true;
        }
        el.src = src;
        media.replaceChildren(el);
        box.showModal();
      });
    });
  }
}

prev.addEventListener('click', () => go(at - 1));
next.addEventListener('click', () => go(at + 1));
stepButtons.forEach((b) => b.addEventListener('click', () => go(Number(b.dataset.go))));
$(tour, '[data-reset]').addEventListener('click', startOver);
document.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (e.target.closest?.('input, textarea, select, [contenteditable], .app, .tour-clip')) return;
  if (e.key === 'ArrowRight') go(at + 1);
  if (e.key === 'ArrowLeft') go(at - 1);
});

mountAll();
go(0);
