import * as THREE from 'three';
import { CHARACTERS, HATS } from '../game/characters.js';
import { TASKS, MAIN_CARD, FINALE, FINALE_UNLOCK, PAGES } from '../game/tasks.js';
import { ITEM_DEFS } from '../world/itemDefs.js';
import { SEASONS } from '../world/palette.js';
import { fmtClock, fmtTime, clamp, damp } from '../core/math.js';
import { dateKey } from '../core/rng.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const face = (p, ruined) => (ruined ? '😭' : p > 80 ? '😊' : p > 55 ? '😐' : p > 30 ? '😠' : '🤬');
const COLLECT = Object.entries(ITEM_DEFS).filter(([, d]) => !d.temp && !d.nasty && d.value > 0);

export class UI {
  constructor(g) {
    this.g = g;
    this.floaters = [];
    this.npcEls = new Map();
    this.screenStack = [];
    this.lastPrompt = '';
    this.v = new THREE.Vector3();
    this.selChar = 'monkey';
    this.selSeason = 'autumn';
    this.portraits = {};
    this.photos = [];
    this.noteId = null;
    this.noteK = 0;
    this.noteHold = 0;
    this.beat = 0;
    this.paperAt = 0;
    this.bindButtons();
    this.buildHelp();
  }
  pic(id, cls = 'pic') {
    const src = this.portraits[id];
    return src ? `<img class="${cls}" src="${src}" alt="">` : `<span class="${cls} blank">${id === 'town' ? '🏘️' : id === 'bonus' ? '⭐' : '📋'}</span>`;
  }

  // ================================================================== screens
  show(name) {
    for (const el of document.querySelectorAll('.screen')) el.classList.remove('show');
    if (name) $('screen-' + name).classList.add('show');
    if (!name || name === 'title') this.screenStack.length = 0;
    this.current = name;
  }
  overlay(name) {
    if (this.current === name) return;
    this.screenStack.push(this.current);
    this.show(name);
  }
  // Close whatever sheet is open and go back to where it was opened from: the title, the pause menu, or the game.
  back() {
    const to = this.screenStack.pop() || null;
    this.show(to);
    if (!to && this.g.mode !== 'title' && !this.g.ended && !this.bookOpen && !this.paperOpen) this.g.paused = false;
  }
  // Sheets that Esc, or a click beside them, will always put away.
  get sheetOpen() {
    return ['help', 'settings', 'collection'].includes(this.current);
  }

  bindButtons() {
    const g = this.g;
    document.body.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-act]');
      if (!b) return;
      b.blur();
      g.audio.init();
      g.audio.sfx('ui', null, 1);
      const act = b.dataset.act;
      const acts = {
        help: () => this.overlay('help'),
        collection: () => (this.buildCollection(), this.overlay('collection')),
        settings: () => (this.buildSettings(), this.overlay('settings')),
        close: () => this.back(),
        back: () => this.show('title'),
        go: () => g.startGame({ mode: this.pendingMode, char: this.selChar, season: this.selSeason }),
        resume: () => g.setPaused(false),
        restart: () => {
          g.setPaused(false);
          g.restart();
        },
        quit: () => g.quitToTitle(),
        again: () => g.restart(),
      };
      if (['story', 'rush', 'daily'].includes(act)) {
        this.pendingMode = act;
        this.buildSelect(act);
        this.show('select');
      } else if (acts[act]) acts[act]();
    });
    $('fortune').addEventListener('click', () => this.closeFortune());
    $('paper').addEventListener('click', () => this.paperT > 0.8 && this.closePaper());
    for (const el of document.querySelectorAll('.screen')) el.addEventListener('click', (e) => {
      if (e.target === el && this.sheetOpen) this.back();
    });
    $('book').addEventListener('click', (e) => {
      if (e.target.id === 'book') return this.toggleBook(false);
      const t = e.target.closest('[data-page]');
      if (t) {
        this.bookPage = t.dataset.page;
        g.audio.sfx('page', null, 0.7);
        this.renderBook();
        return;
      }
      const q = e.target.closest('.prank');
      if (q) q.classList.toggle('open');
      else if (!e.target.closest('.spread')) this.toggleBook(false);
    });
  }

  titleScreen() {
    const s = this.g.save;
    const tot = MAIN_CARD.length + 1;
    const bits = [];
    if (s.story.monkey.done.length) bits.push(`Kiki ${s.story.monkey.done.length}/${tot}`);
    if (s.story.raccoon.done.length) bits.push(`Doro ${s.story.raccoon.done.length}/${tot}`);
    const best = Math.max(s.best.rush.monkey, s.best.rush.raccoon);
    if (best) bits.push(`Best rush ${best.toLocaleString()}`);
    if (s.stats.ruined) bits.push(`${s.stats.ruined} day${s.stats.ruined > 1 ? 's' : ''} ruined`);
    const today = s.best.daily[dateKey()];
    $('dailyLabel').textContent = today ? `Today's best: ${today.toLocaleString()}` : 'The same challenge for everyone today';
    $('titleBest').textContent = bits.join('  ·  ');
    this.show('title');
  }

  buildSelect(mode) {
    const g = this.g;
    const s = g.save;
    const wrap = $('charCards');
    wrap.innerHTML = '';
    for (const id of ['monkey', 'raccoon']) {
      const c = CHARACTERS[id];
      const el = document.createElement('button');
      el.className = 'charcard' + (this.selChar === id ? ' sel' : '');
      const stat = (k, label) => `<div class="stat"><span>${label}</span><span class="pips">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= c.stats[k] ? 'on' : ''}"></i>`).join('')}</span></div>`;
      const prog = mode === 'story' ? `${s.story[id].done.length} of ${MAIN_CARD.length + 1} pranks done` : mode === 'rush' ? `Best: ${s.best.rush[id].toLocaleString()}` : '';
      el.innerHTML = `${this.pic(id, 'big')}<div class="cinfo"><div class="nm">${c.name}<small>${c.species}</small></div><div class="tag">${c.tagline}</div>
        ${stat('speed', 'Speed')}${stat('climb', 'Climbing')}${stat('throw', 'Throwing')}${stat('stealth', 'Stealth')}${stat('strength', 'Strength')}
        <ul>${c.perks.map((p) => `<li class="good">${p}</li>`).join('')}${c.flaws.map((p) => `<li class="bad">${p}</li>`).join('')}</ul><div class="prog">${prog}</div></div>`;
      el.addEventListener('click', () => {
        this.selChar = id;
        g.audio.init();
        g.audio.bark(CHARACTERS[id].barkKind, null, null);
        this.buildSelect(mode);
      });
      wrap.appendChild(el);
    }
    const opts = $('selectOptions');
    const eq = s.hats.equipped[this.selChar] || 'none';
    let html = '';
    if (s.hats.unlocked.length > 1) html += `<div class="opt"><b>Hat</b>${s.hats.unlocked.map((h) => `<button data-hat="${h}" class="${h === eq ? 'sel' : ''}">${HATS[h] ? HATS[h].name : h}</button>`).join('')}</div>`;
    if (mode === 'story') html += `<div class="opt"><b>Season</b>${Object.values(SEASONS).map((se) => `<button data-season="${se.id}" class="${se.id === this.selSeason ? 'sel' : ''}">${se.name}</button>`).join('')}</div>`;
    else if (mode === 'rush') html += '<div class="opt">Five pranks at a time. Clear the list for 45 more seconds and another five.</div>';
    else html += `<div class="opt">${dateKey()}. Everyone gets the same season and the same lists today.</div>`;
    opts.innerHTML = html;
    for (const b of opts.querySelectorAll('button[data-hat]')) b.addEventListener('click', () => {
      s.hats.equipped[this.selChar] = b.dataset.hat;
      g.persist();
      this.buildSelect(mode);
    });
    for (const b of opts.querySelectorAll('button[data-season]')) b.addEventListener('click', () => {
      this.selSeason = b.dataset.season;
      this.buildSelect(mode);
    });
  }

  buildHelp() {
    const k = (s) => s.split(' ').map((x) => `<span class="key">${x}</span>`).join('');
    const groups = [
      ['Getting about', [['Move', k('W A S D')], ['Run', k('Shift')], ['Sneak', k('C')], ['Jump, climb, leap off', k('Space')]]],
      ['Hands', [['Grab, use, steal a hat', k('E') + ' or click'], ['Throw at whatever the mouse is on', 'hold click, let go'], ['Eat, tear, wash, yank trousers', k('R')]]],
      ['Being horrible', [['Bark', k('Q')], ['Pee (hold, aim with the mouse)', k('Z')], ['Poop', k('X')], ['Slap your backside at them', k('T')]]],
      ['On a head', [['Steer them', k('W A S D')], ['Jump off', k('Space')]]],
      ['In a bus', [['Drive', k('W A S D')], ['Handbrake', k('Space')], ['Horn', k('Q')], ['Bail out', k('E')]]],
      ['Everything else', [['Notebook', k('Tab')], ['Hint', k('H')], ['Map', k('M')], ['Zoom', 'scroll'], ['Turn camera', k('[ ]')], ['Pause', k('Esc')]]],
    ];
    const html = `<div class="helpgrid">${groups.map(([t, rows]) => `<div><h3>${t}</h3>${rows.map(([a, b]) => `<div class="hr"><span>${a}</span><span>${b}</span></div>`).join('')}</div>`).join('')}</div>`;
    $('helpBody').innerHTML = `${html}<div class="tips"><p><b>Sneaking up.</b> People stop and listen. When the dots appear over somebody's head, they are about to turn round. Freeze, or be behind something.</p>
      <p><b>Bad moods.</b> Everybody starts the day happy. Each new thing you do to them makes it worse; the same thing twice barely counts. Get someone all the way down and they lose it completely.</p>
      <p><b>Wet floors.</b> Puddles, presents, fish, cans and marbles all do the same job: put them where people walk.</p>
      <p><b>Home</b> is the nest in the bamboo, far south-west. Nobody will follow you in, and anything you leave there is yours.</p></div>`;
  }

  buildCollection() {
    const s = this.g.save;
    const hats = Object.entries(HATS).filter(([id]) => id !== 'none').map(([id, h]) => {
      const has = s.hats.unlocked.includes(id);
      return `<div class="colitem ${has ? '' : 'no'}"><b>${h.name}</b><small>${h.unlock}</small></div>`;
    }).join('');
    const found = COLLECT.filter(([id]) => s.collection[id]).length;
    const items = COLLECT.map(([id, d]) => {
      const n = s.collection[id] || 0;
      return `<div class="colitem ${n ? '' : 'no'} ${d.rare ? 'rare' : ''}">${n ? esc(d.name) : '???'}${n > 1 ? `<span class="n">×${n}</span>` : ''}</div>`;
    }).join('');
    const st = s.stats;
    const rows = [['Days ruined', st.ruined], ['People slipped over', st.slips], ['Things stolen', st.stolen], ['Things smashed', st.smashed], ['Residents peed on', st.peed], ['Presents left', st.poops], ['Close calls', st.closeCalls], ['Times arrested', st.caught], ['Barks', st.barks]];
    $('collectionBody').innerHTML = `<h3>Career</h3><div class="stats">${rows.map(([a, b]) => `<div><b>${(b || 0).toLocaleString()}</b><small>${a}</small></div>`).join('')}</div>
      <h3>Hats</h3><div class="colgrid">${hats}</div><h3>Treasures in the nest <small>${found} of ${COLLECT.length}</small></h3><div class="colgrid tight">${items}</div>`;
  }

  buildSettings() {
    const g = this.g;
    const s = g.save.settings;
    const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-set="${key}" data-val="${v}" class="${String(s[key]) === String(v) ? 'sel' : ''}">${l}</button>`).join('')}</div>`;
    $('settingsBody').innerHTML = `
      <div class="setrow"><label for="setMusic">Music</label><input type="range" min="0" max="1" step="0.05" value="${s.music}" id="setMusic"></div>
      <div class="setrow"><label for="setSfx">Sounds</label><input type="range" min="0" max="1" step="0.05" value="${s.sfx}" id="setSfx"></div>
      <div class="setrow"><span>Townsfolk</span>${seg('difficulty', [['chill', 'Dozy'], ['normal', 'Normal'], ['sharp', 'Sharp']])}</div>
      <div class="setrow"><span>Hints</span>${seg('hints', [[true, 'On'], [false, 'Off']])}</div>
      <div class="setrow"><span>Screen shake</span>${seg('shake', [[true, 'On'], [false, 'Off']])}</div>
      <div class="setrow"><span>Progress</span><button id="resetSave">Erase everything</button></div><div class="setnote" id="setNote">Townsfolk changes start with your next day.</div>`;
    const vol = (id, key) => $(id).addEventListener('input', (e) => {
      s[key] = +e.target.value;
      g.audio.setVolumes(s.music, s.sfx);
      g.persist();
    });
    vol('setMusic', 'music');
    vol('setSfx', 'sfx');
    for (const b of $('settingsBody').querySelectorAll('button[data-set]')) b.addEventListener('click', () => {
      const v = b.dataset.val;
      s[b.dataset.set] = v === 'true' ? true : v === 'false' ? false : v;
      g.persist();
      this.buildSettings();
    });
    const rb = $('resetSave');
    rb.addEventListener('click', () => {
      if (rb.dataset.armed) {
        g.resetProgress();
        this.buildSettings();
        $('setNote').textContent = 'All gone. A fresh start.';
        return;
      }
      rb.dataset.armed = '1';
      rb.textContent = 'Really? Click again';
      setTimeout(() => {
        if (!rb.isConnected) return;
        delete rb.dataset.armed;
        rb.textContent = 'Erase everything';
      }, 4000);
    });
  }

  // ================================================================== the note in the corner
  showHUD(on) {
    $('hud').classList.toggle('hidden', !on);
    $('vignette').style.opacity = 0;
    document.body.classList.toggle('timed', this.g.mode !== 'story' && this.g.mode !== 'title');
  }
  prankRow(id, hint) {
    const tm = this.g.tasks;
    const t = TASKS[id];
    if (!tm.isVisible(id)) {
      const need = FINALE_UNLOCK - tm.mainDoneCount();
      return `<div class="prank locked"><i></i><span>...something bigger, after ${need} more</span></div>`;
    }
    const done = tm.done.has(id);
    const pr = tm.progress(id);
    const cnt = pr && !done ? ` <em>${pr.n}/${pr.of}</em>` : '';
    return `<div class="prank ${done ? 'done' : ''}" data-id="${id}"><i></i><span><u>${esc(t.title)}</u>${cnt}${hint ? `<small>${esc(t.hint)}</small>` : ''}</span></div>`;
  }
  // which page matters right now? Whoever you're nearest to.
  notePage() {
    const g = this.g;
    const tm = g.tasks;
    if (g.mode !== 'story') return tm.pages[0];
    const p = g.player;
    if (p.state === 'drive') return tm.page('town');
    let best = null;
    let bd = 13;
    for (const n of g.npcs) {
      if (!n.active || !tm.page(n.id)) continue;
      const d = Math.hypot(n.pos.x - p.pos.x, n.pos.z - p.pos.z) - (n.id === this.noteId ? 2.5 : 0) - (this.noteHoldId === n.id ? 6 : 0);
      if (d < bd) {
        bd = d;
        best = n.id;
      }
    }
    return best ? tm.page(best) : null;
  }
  buildCard() {
    this.noteKey = null;
  }
  // The note is a scrap of paper, not a spreadsheet: long lists show what's new, what's next and a count.
  noteRows(pg) {
    const done = this.g.tasks.done;
    let list = pg.tasks;
    let more = 0;
    if (list.length > 6) {
      const just = this.justDone && list.includes(this.justDone) && this.noteHold > 0 ? [this.justDone] : [];
      const open = list.filter((t) => !done.has(t));
      list = just.concat(open.slice(0, 6 - just.length));
      more = open.length - (list.length - just.length);
    }
    return list.map((t) => this.prankRow(t, this.hintOn)).join('') + (more > 0 ? `<div class="nmore">and ${more} more <span class="key">Tab</span></div>` : '');
  }
  updateNote(dt) {
    const g = this.g;
    if (!g.tasks) return;
    this.noteHold -= dt;
    let pg = this.noteHold > 0 && this.noteHoldId ? g.tasks.page(this.noteHoldId) : this.notePage();
    const el = $('note');
    if (!pg) {
      el.classList.remove('in');
      this.noteId = null;
      return;
    }
    const n = g.npcById(pg.id);
    const key = pg.id + pg.tasks.map((t) => (g.tasks.done.has(t) ? 1 : 0) + ':' + (g.tasks.progress(t)?.n || 0)).join('') + (this.hintOn ? 'h' : '') + (this.noteHold > 0 ? this.justDone : '') + (n ? Math.round(n.peace) + n.ruined : '');
    if (key !== this.noteKey) {
      this.noteKey = key;
      const mood = n && n.id !== 'town' ? `<div class="mood ${n.ruined ? 'ruined' : ''}"><span class="mf">${face(n.peace, n.ruined)}</span><span class="mb"><b style="width:${n.ruined ? 0 : n.peace}%"></b></span></div>` : '';
      el.innerHTML = `<div class="nh">${g.mode === 'story' ? this.pic(pg.id) : ''}<div><div class="nn">${esc(pg.name)}</div>${mood}</div></div>${this.noteRows(pg)}`;
    }
    this.noteId = pg.id;
    el.classList.add('in');
  }
  showHint() {
    this.hintOn = !this.hintOn;
    this.noteKey = null;
    if (this.hintOn && !this.notePage()) this.toast('Nobody nearby. Go and find someone.', 'info', 2200, 'hint');
  }
  stamp(id) {
    const t = TASKS[id];
    const g = this.g;
    const pg = g.tasks.pages.find((p) => p.tasks.includes(id));
    if (pg) {
      this.noteHoldId = pg.id;
      this.justDone = id;
      this.noteHold = 4.5;
      this.noteKey = null;
      this.updateNote(0);
      const el = $('note').querySelector(`[data-id="${id}"]`);
      if (el) el.classList.add('fresh');
    }
    const box = document.createElement('div');
    box.className = 'stampcard';
    box.innerHTML = `<span class="hanko">済</span><span>${esc(t.title)}</span>`;
    $('bigtext').appendChild(box);
    setTimeout(() => box.remove(), 3000);
  }
  taskProgress(id, n, of) {
    if (n < of && of <= 10) this.toast(`${TASKS[id].title}: ${n} of ${of}`, 'info', 1900, 'prog-' + id);
  }

  // ================================================================== the notebook (Tab)
  get bookOpen() {
    return !$('book').classList.contains('hidden');
  }
  toggleBook(on = !this.bookOpen) {
    const g = this.g;
    if (on === this.bookOpen || !g.tasks) return;
    $('book').classList.toggle('hidden', !on);
    g.paused = on;
    g.audio.sfx('page', null, 0.8);
    if (on) {
      const pg = this.notePage();
      this.bookPage = pg ? pg.id : this.bookPage && g.tasks.page(this.bookPage) ? this.bookPage : g.tasks.pages[0].id;
      this.renderBook();
    }
  }
  renderBook() {
    const g = this.g;
    const tm = g.tasks;
    const cur = tm.page(this.bookPage) || tm.pages[0];
    const row = (p) => {
      const n = g.npcById(p.id);
      const done = p.tasks.filter((t) => tm.done.has(t)).length;
      return `<button class="who ${p === cur ? 'sel' : ''}" data-page="${p.id}">${this.pic(p.id)}<span class="wn">${esc(p.name)}<small>${esc(p.place)}</small></span><span class="wf">${n ? face(n.peace, n.ruined) : ''}</span><span class="wd ${done === p.tasks.length ? 'all' : ''}">${done}/${p.tasks.length}</span></button>`;
    };
    $('bookL').innerHTML = `<h2><span class="jp">いたずら帳</span></h2>${tm.pages.map(row).join('')}`;
    const n = g.npcById(cur.id);
    const log = n && n.log.length ? `<div class="logt">Today so far</div><ul class="log">${n.log.slice(-6).map((l) => `<li>${esc(l.label)}</li>`).join('')}</ul>` : '';
    const mood = n ? `<div class="mood big ${n.ruined ? 'ruined' : ''}"><span class="mf">${face(n.peace, n.ruined)}</span><span class="mb"><b style="width:${n.ruined ? 0 : n.peace}%"></b></span><span class="ml">${n.ruined ? 'Day comprehensively ruined' : n.peace > 95 ? 'Having a lovely day' : n.peace > 60 ? 'A bit put out' : n.peace > 30 ? 'Properly upset' : 'One more thing and they will snap'}</span></div>` : '';
    $('bookR').innerHTML = `<div class="ph">${this.pic(cur.id, 'big')}<div><h2>${esc(cur.name)}</h2><div class="jp">${cur.jp}</div>${mood}</div></div><div class="list">${cur.tasks.map((t) => this.prankRow(t, true)).join('')}</div>${log}<div class="foot"><span class="key">Tab</span> put the notebook away</div>`;
  }

  // ================================================================== pops, toasts, comic noise
  toast(msg, type = 'info', dur = 3000, key = null) {
    const box = $('toasts');
    let el = key ? box.querySelector(`[data-key="${key}"]`) : null;
    if (el) {
      clearTimeout(el._t1);
      clearTimeout(el._t2);
    } else {
      el = document.createElement('div');
      if (key) el.dataset.key = key;
      box.appendChild(el);
    }
    el.className = 'toast ' + type;
    el.textContent = msg;
    while (box.children.length > 2) box.removeChild(box.firstChild);
    el._t1 = setTimeout(() => el.classList.add('out'), dur);
    el._t2 = setTimeout(() => el.remove(), dur + 400);
  }
  bigText(text, sub) {
    const el = document.createElement('div');
    el.className = 'big-pop';
    el.innerHTML = `${esc(text)}${sub ? `<small>${esc(sub)}</small>` : ''}`;
    $('bigtext').appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }
  titleCard(jp, a, b) {
    const el = $('titlecard');
    el.innerHTML = `<div><span class="jp">${esc(jp)}</span><p>${esc(a)}</p><p>${esc(b)}</p></div>`;
    el.className = '';
    void el.offsetWidth;
    el.className = 'go';
  }
  ruined(n) {
    const el = document.createElement('div');
    el.className = 'ruinedcard';
    el.innerHTML = `${this.pic(n.id, 'big')}<div><b>${esc(n.name)}</b><span>Day ruined</span></div>`;
    $('bigtext').appendChild(el);
    setTimeout(() => el.remove(), 4200);
    this.noteKey = null;
  }
  addFloater(cls, html, pos, life, rise, extra) {
    if (this.floaters.length > 26) this.floaters.shift().el.remove();
    const el = document.createElement('div');
    el.className = cls;
    el.innerHTML = html;
    $('world').appendChild(el);
    const f = { el, pos: { x: pos.x, y: pos.y || 0, z: pos.z }, t: 0, life, rise, rot: 0, ...extra };
    this.floaters.push(f);
    this.placeFloater(f);
    return f;
  }
  floatText(pos, text, label, combo) {
    if (!label && !text) return;
    this.addFloater('floater' + (combo > 2 ? ' hot' : ''), `${text ? `<b>${esc(text)}</b>` : ''}${esc(label || '')}`, { x: pos.x, y: (pos.y || 0) + 1.5, z: pos.z }, 1.5, 0.7, { stack: true });
  }
  comic(pos, text, kind = 'bonk') {
    this.addFloater('comic ' + kind, `<span>${esc(text)}</span>`, { x: pos.x, y: (pos.y || 0) + 0.45, z: pos.z }, 1.05, 0.25, { rot: (Math.random() - 0.5) * 24, big: true });
  }
  barkText(pos, jp) {
    this.addFloater('barkfx', `<span>${esc(jp)}</span>`, { x: pos.x, y: (pos.y || 0) + 1.05, z: pos.z }, 0.75, 0.4, { rot: (Math.random() - 0.5) * 16, big: true });
  }
  // the small cruelty of watching the bar go down
  moodPop(n, before, after, label, fresh) {
    if (n.id === this.noteId || Math.abs(before - after) < 1) this.noteKey = null;
    if (!fresh || before <= after) return;
    const p = this.g.player;
    if (!p || Math.hypot(n.pos.x - p.pos.x, n.pos.z - p.pos.z) > 17) return;
    let rec = this.npcEls.get(n);
    if (!rec) return;
    rec.moodT = 2.3;
    rec.moodFrom = rec.moodT > 0 && rec.moodShown !== undefined ? rec.moodShown : before;
    rec.moodShown = rec.moodFrom;
  }

  fortune(f) {
    $('fortuneKanji').textContent = f[0];
    $('fortuneEn').textContent = f[1];
    $('fortuneText').textContent = f[2];
    $('fortune').classList.remove('hidden');
    this.fortuneT = 0;
  }
  closeFortune() {
    $('fortune').classList.add('hidden');
  }
  get fortuneOpen() {
    return !$('fortune').classList.contains('hidden');
  }

  openDrainMenu(from, drains, onPick) {
    const list = $('drainList');
    list.innerHTML = '';
    this.drainPick = onPick;
    this.drainOptions = drains.filter((d) => d !== from);
    this.drainOptions.forEach((d, i) => {
      const b = document.createElement('button');
      b.innerHTML = `<span class="key">${i + 1}</span>${esc(d.name)}`;
      b.addEventListener('click', () => onPick(d));
      list.appendChild(b);
    });
    $('drainMenu').classList.remove('hidden');
  }
  closeDrainMenu() {
    $('drainMenu').classList.add('hidden');
    this.drainPick = null;
  }
  get drainOpen() {
    return !$('drainMenu').classList.contains('hidden');
  }
  // The same Controls sheet the menus use. The town waits while you read it.
  openControls() {
    this.g.paused = true;
    this.g.audio.engine(0, null, false);
    this.overlay('help');
  }
  fade(on) {
    $('fade').classList.toggle('on', on);
  }

  // ================================================================== the evening paper
  paperHtml(d) {
    const photo = (npc) => this.photos.find((p) => p.npc === npc) || null;
    const ph = photo(d.lead.npc) || this.photos[0];
    const img = ph ? `<figure><img src="${ph.src}" alt=""><figcaption>${esc(ph.caption)}</figcaption></figure>` : `<figure class="none">${this.pic(this.g.player.id, 'big')}<figcaption>The suspect. Do not approach. Do not feed.</figcaption></figure>`;
    return `<div class="news">
      <div class="mast"><span class="jp">もみじ新聞</span><b>The Momiji Shimbun</b><span class="ed">Evening edition No. ${d.edition}<br>${esc(d.weather)}</span></div>
      <h1>${esc(d.lead.head)}</h1>
      <div class="cols"><div class="main">${img}<p>${esc(d.lead.text)}</p></div>
      <div class="side">${d.side.map((s) => `<h3>${esc(s.head)}</h3><p>${esc(s.text)}</p>`).join('')}
      <div class="box"><b>Today in numbers</b>${d.numbers.map(([a, b]) => `<div>${a}<i>${b}</i></div>`).join('')}</div><div class="ad">${esc(d.ad)}</div></div></div>
      ${d.victims.length ? `<div class="victims">${d.victims.map((v) => `<div>${this.pic(v.id)}<span><b>${esc(v.name)}</b>${v.notes.map(esc).join('. ')}.</span><em>${v.ruined ? 'RUINED' : face(v.peace, false)}</em></div>`).join('')}</div>` : ''}</div>`;
  }
  newspaper(d, onClose) {
    $('paperBody').innerHTML = this.paperHtml(d) + '<div class="pressany">Press Space or click for tomorrow</div>';
    $('paper').classList.remove('hidden');
    this.paperAt = performance.now();
    this.onPaper = onClose;
    this.g.audio.sfx('page', null, 1);
    this.g.music.stinger('ruined');
  }
  // seconds the paper has been up: a moment's grace, so a mashed key doesn't skip the front page
  get paperT() {
    return (performance.now() - this.paperAt) / 1000;
  }
  get paperOpen() {
    return !$('paper').classList.contains('hidden');
  }
  closePaper() {
    $('paper').classList.add('hidden');
    this.photos = [];
    const f = this.onPaper;
    this.onPaper = null;
    if (f) f();
  }

  // ================================================================== per frame
  project(x, y, z) {
    const v = this.v.set(x, y, z).project(this.g.camera);
    return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight, vis: v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.15, nx: v.x, ny: v.y, z: v.z };
  }
  placeFloater(f) {
    const k = f.t / f.life;
    const s = this.project(f.pos.x, f.pos.y + f.rise * (1 - (1 - k) ** 2), f.pos.z);
    const pop = f.big ? (f.t < 0.09 ? 0.4 + f.t * 9 : 1 + Math.max(0, 0.21 - (f.t - 0.09) * 1.6)) : Math.min(1, 0.6 + f.t * 6);
    f.el.style.transform = `translate(${s.x.toFixed(1)}px,${(s.y + (f.dy || 0)).toFixed(1)}px) translate(-50%,-50%) rotate(${f.rot}deg) scale(${pop.toFixed(3)})`;
    f.el.style.opacity = s.vis ? String(clamp((1 - k) * 4, 0, 1)) : '0';
  }

  update(dt) {
    const g = this.g;
    const p = g.player;
    if (!p) return;
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.t += dt;
      if (f.t > f.life) {
        f.el.remove();
        this.floaters.splice(i, 1);
      } else this.placeFloater(f);
    }
    for (const n of g.npcs) this.updateNpc(n, p, dt);
    this.updateNote(dt);
    this.updatePrompts();
    this.updateMeter(p);

    // tension closes in at the edges
    this.beat = Math.max(0, this.beat - dt * 2.6);
    const ten = clamp((g.tension - 0.25) / 0.75, 0, 1);
    $('vignette').style.opacity = (ten * 0.75 + this.beat * 0.16 * ten).toFixed(3);

    if (g.mode === 'story') {
      const c = fmtClock(g.clock);
      if (c !== this.lastClock) $('clock').textContent = this.lastClock = c;
    } else {
      $('timer').textContent = fmtTime(g.timeLeft);
      $('timer').classList.toggle('low', g.timeLeft < 30);
      this.shownScore = damp(this.shownScore ?? 0, g.score.points, 10, dt);
      $('scoreVal').textContent = Math.round(this.shownScore).toLocaleString();
    }
    const cb = $('combo');
    cb.textContent = g.score.combo > 2 ? `${g.score.combo} in a row` : '';
    cb.style.opacity = clamp(g.score.comboT / 1.2, 0, 1);
    const hb = $('heat');
    hb.style.opacity = g.heat > 0.25 ? 1 : 0;
    [...hb.children].forEach((el, i) => el.style.setProperty('--fill', clamp((g.heat - i) * 100, 0, 100) + '%'));

    // plumbing
    const f = p.bladder / 100;
    $('peeFill').setAttribute('y', String(37 - f * 33));
    $('gPee').classList.toggle('full', f > 0.9);
    $('gPee').classList.toggle('on', p.peeing);
    $('gPoop').classList.toggle('ready', p.belly >= 1);
    $('poopN').textContent = Math.floor(p.belly);
    if (!$('mapwrap').classList.contains('hidden')) this.drawMap();
    if (this.fortuneOpen) this.fortuneT = (this.fortuneT || 0) + dt;
  }

  updateNpc(n, p, dt) {
    let rec = this.npcEls.get(n);
    if (!rec) {
      const b = document.createElement('div');
      b.className = 'bubble';
      const ic = document.createElement('div');
      ic.className = 'npcicon';
      const m = document.createElement('div');
      m.className = 'moodpop';
      m.innerHTML = '<span></span><i><b></b></i>';
      $('world').append(b, ic, m);
      rec = { b, ic, m, text: '', icon: '', moodT: 0 };
      this.npcEls.set(n, rec);
    }
    const seated = n.active || n.mode === 'bus';
    const dist = Math.hypot(n.pos.x - p.pos.x, n.pos.z - p.pos.z);
    n.headTop(this.v);
    const s = this.project(n.isDown ? n.pos.x : this.v.x, (n.isDown ? n.pos.y + 0.9 : this.v.y) + 0.24, n.isDown ? n.pos.z : this.v.z);
    // speech
    const showB = seated && n.bubble && n.bubbleT > 0 && s.vis && dist < 26;
    if (showB) {
      if (rec.text !== n.bubble) {
        rec.b.textContent = n.bubble;
        rec.text = n.bubble;
        rec.b.className = 'bubble' + (/^[^a-z]*[A-Z]{3}/.test(n.bubble) || /!!/.test(n.bubble) ? ' loud' : '');
      }
      rec.b.style.display = 'block';
      if (rec.wText !== rec.text) {
        rec.wText = rec.text;
        rec.half = rec.b.offsetWidth / 2 + 10; // measured once per line, so the bubble can stay on screen
      }
      rec.b.style.transform = `translate(${clamp(s.x, rec.half, window.innerWidth - rec.half).toFixed(1)}px,${Math.max(46, s.y - (rec.icon ? 34 : 8)).toFixed(1)}px) translate(-50%,-100%)`;
    } else {
      rec.b.style.display = 'none';
      rec.text = '';
    }
    // what they're thinking: dots = listening, ? = half-seen you, ! = run
    let icon = n.iconT > 0 ? n.icon : null;
    const chase = n.mode === 'chase' || n.mode === 'lunge' || n.mode === 'alert';
    if (n.sleeping) icon = 'Zzz';
    if (chase) icon = '!';
    else if (!icon && n.awareness > 0.12 && ['routine', 'watch', 'investigate', 'lookback', 'search', 'tidy', 'retrieve', 'return'].includes(n.mode)) icon = '?';
    let sx = s.x;
    let sy = s.y;
    let edge = false;
    if (chase && !s.vis && dist < 30) {
      // somebody is coming and you can't see them
      edge = true;
      const k = 0.9 / Math.max(Math.abs(s.nx), Math.abs(s.ny), 0.01) * (s.z > 1 ? -1 : 1);
      sx = (s.nx * k * 0.5 + 0.5) * window.innerWidth;
      sy = (-s.ny * k * 0.5 + 0.5) * window.innerHeight;
    }
    const showI = seated && icon && (s.vis || edge) && dist < 30;
    if (showI) {
      if (rec.icon !== icon || rec.edge !== edge) {
        rec.ic.textContent = icon;
        rec.ic.className = 'npcicon ' + (icon === '?' ? 'q' : icon === '!' ? 'x' : icon === '…' ? 'dots' : icon === 'Zzz' ? 'z' : 'em') + (edge ? ' edge' : '');
        rec.icon = icon;
        rec.edge = edge;
      }
      if (icon === '?') rec.ic.style.setProperty('--a', clamp(n.awareness, 0.05, 1) * 100 + '%');
      rec.ic.style.display = 'block';
      const sc = icon === '?' ? 0.7 + Math.min(1, n.awareness) * 0.55 : icon === '!' ? 1.15 : 1;
      rec.ic.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) translate(-50%,-100%) scale(${sc.toFixed(2)})`;
    } else {
      rec.ic.style.display = 'none';
      rec.icon = '';
    }
    // mood draining away
    if (rec.moodT > 0) {
      rec.moodT -= dt;
      rec.moodShown = damp(rec.moodShown, n.peace, 4, dt);
      rec.m.style.display = s.vis ? 'flex' : 'none';
      rec.m.style.opacity = clamp(rec.moodT * 2.5, 0, 1);
      rec.m.firstChild.textContent = face(n.peace, n.ruined);
      rec.m.lastChild.firstChild.style.width = rec.moodShown + '%';
      const below = this.project(n.pos.x, n.pos.y - 0.12, n.pos.z);
      rec.m.style.transform = `translate(${below.x.toFixed(1)}px,${(below.y + 12).toFixed(1)}px) translate(-50%,0)`;
      if (rec.moodT <= 0) rec.m.style.display = 'none';
    }
  }

  // tug of war and wriggling both need a "how's it going"
  updateMeter(p) {
    let v = null;
    let two = false;
    if (p.state === 'tug' && p.tug) {
      v = (p.tug.v + 1) / 2;
      two = true;
    } else if (p.state === 'carried') v = p.wriggle;
    const el = $('meter');
    el.classList.toggle('hidden', v === null);
    if (v === null) return;
    const n = two ? p.tug.n : p.carrier;
    const s = this.project((p.pos.x + n.pos.x) / 2, Math.max(p.pos.y, n.pos.y) + (two ? 0.1 : 2.1), (p.pos.z + n.pos.z) / 2);
    el.classList.toggle('two', two);
    el.style.transform = `translate(${s.x.toFixed(1)}px,${(s.y + (two ? 34 : 0)).toFixed(1)}px) translate(-50%,-50%)`;
    el.firstElementChild.style.width = clamp(v, 0, 1) * 100 + '%';
  }

  updatePrompts() {
    const g = this.g;
    const p = g.player;
    const out = [];
    const st = p.state;
    if (!g.controlsEnabled || st === 'drain' || st === 'caught') out.length = 0;
    else if (st === 'carried') out.push(['Space', 'Mash to wriggle free!', 1]);
    else if (st === 'tug') out.push(['E', 'Mash it, and pull away!', 1]);
    else if (st === 'drive') out.push(['E', 'Bail out'], ['Q', 'Honk']);
    else if (st === 'ride') {
      out.push(['Space', 'Jump off']);
      if (p.belly >= 1) out.push(['X', 'Leave a present']);
      if (p.focusInfo) out.push(['E', p.focusInfo.label]);
    } else {
      if (p.aiming) out.push(['let go', p.aim.npc ? `Throw at ${p.aim.npc.name}` : 'Throw']);
      else {
        if (p.focusInfo) out.push(['E', p.focusInfo.label]);
        if (p.rInfo) out.push(['R', p.rInfo.label]);
        if (p.held && p.held.canThrow && (this.throwSeen || 0) < 6) out.push(['hold click', 'Aim and throw']);
        if (st === 'climb') out.push(['Space', 'Leap off']);
        else if (st === 'perch') out.push(['Space', 'Jump']);
        else if (st === 'bathe') out.push(['WASD', 'Get out']);
      }
    }
    const html = out.slice(0, 3).map(([k, l, hot]) => `<div class="prompt${hot ? ' hot' : ''}"><span class="key">${k}</span>${esc(l)}</div>`).join('');
    if (html !== this.lastPrompt) {
      $('prompts').innerHTML = html;
      this.lastPrompt = html;
    }
  }

  // ================================================================== map (M)
  toggleMap() {
    $('mapwrap').classList.toggle('hidden');
  }
  buildMapBase() {
    const g = this.g;
    const W = 400;
    const H = 354;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    const b = g.world.bounds;
    const sx = W / (b.maxX - b.minX);
    const sz = H / (b.maxZ - b.minZ);
    this.mapT = { sx, sz, b };
    const X = (x) => (x - b.minX) * sx;
    const Z = (z) => (z - b.minZ) * sz;
    ctx.fillStyle = g.pal.snow ? '#e8eceb' : '#d5dcb8';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#c9c4b8';
    ctx.fillRect(0, Z(-3), W, Z(3) - Z(-3));
    ctx.fillStyle = '#ebe1cb';
    ctx.fillRect(X(-3.6), Z(-37), X(3.6) - X(-3.6), Z(-3) - Z(-37));
    ctx.fillRect(X(-14), Z(-58), X(14) - X(-14), Z(-37) - Z(-58));
    ctx.fillStyle = '#a9cdd0';
    for (const w of g.world.waters) {
      if (w.tiny) continue;
      if (w.kind === 'box') ctx.fillRect(X(w.minX), Z(w.minZ), (w.maxX - w.minX) * sx, (w.maxZ - w.minZ) * sz);
      else {
        ctx.beginPath();
        ctx.ellipse(X(w.x), Z(w.z), (w.rx || w.r) * sx, (w.rz || w.r) * sz, 0, 0, 7);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#a5957f';
    for (const col of g.world.colliders) if (col.kind === 'box' && col.roof) ctx.fillRect(X(col.minX), Z(col.minZ), (col.maxX - col.minX) * sx, (col.maxZ - col.minZ) * sz);
    ctx.fillStyle = 'rgba(122,146,96,0.5)';
    for (const t of g.town.trees) {
      ctx.beginPath();
      ctx.arc(X(t.x), Z(t.z), 3.6, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = '#e2bf5c';
    ctx.beginPath();
    ctx.arc(X(-50.5), Z(34.5), 8, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#4c423b';
    ctx.font = '700 12px "Zen Maru Gothic", sans-serif';
    ctx.textAlign = 'center';
    for (const [t, x, z] of [['Shrine', 0, -46], ['Farm', -40, -23], ['Hot spring', 42, -42], ["Grandma's", 42, -13], ['Shops', 0, -20], ['Park', 18, 24], ['Paddies', -28, 19], ['Home', -50.5, 41], ['Bus stop', 15, 7.5]]) ctx.fillText(t, X(x), Z(z));
    this.mapBase = c;
  }
  drawMap() {
    const g = this.g;
    if (!this.mapBase) this.buildMapBase();
    const ctx = $('minimap').getContext('2d');
    const { sx, sz, b } = this.mapT;
    const X = (x) => (x - b.minX) * sx;
    const Z = (z) => (z - b.minZ) * sz;
    ctx.drawImage(this.mapBase, 0, 0);
    const dot = (x, z, r, fill) => {
      ctx.fillStyle = fill;
      ctx.strokeStyle = '#4c423b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(X(x), Z(z), r, 0, 7);
      ctx.fill();
      ctx.stroke();
    };
    if (g.bus && g.bus.state !== 'away') {
      ctx.fillStyle = '#5f9a96';
      ctx.fillRect(X(g.bus.pos.x) - 8, Z(g.bus.pos.z) - 4, 16, 8);
    }
    for (const n of g.npcs) if (n.active) dot(n.pos.x, n.pos.z, 4.5, n.mode === 'chase' ? '#c9604d' : n.def.officer ? '#6f8fb0' : '#fbf6ea');
    const p = g.player;
    dot(p.pos.x, p.pos.z, 6.5, '#d98a4e');
    const z = g.world.zoneAt(p.pos.x, p.pos.z);
    $('zoneName').textContent = z ? z.label : 'Momiji-chō';
  }

  // ================================================================== results
  results(r) {
    const rows = r.rows.map(([a, b]) => `<div><b>${esc(b)}</b><small>${esc(a)}</small></div>`).join('');
    $('resultsBody').innerHTML = `<div class="results"><h2>${esc(r.title)}</h2><div class="score">${r.score.toLocaleString()}</div><div class="rank">${esc(r.rank)}${r.best ? ' <em>New best!</em>' : ''}</div>
      <div class="stats">${rows}</div>${r.unlocks.map((u) => `<div class="unl">Unlocked ${esc(u)}</div>`).join('')}</div>${this.paperHtml(r.paper)}`;
    this.show('results');
  }

  clearWorld() {
    for (const id of ['world', 'toasts', 'bigtext', 'prompts']) $(id).innerHTML = '';
    for (const id of ['book', 'paper', 'mapwrap', 'drainMenu', 'fortune']) $(id).classList.add('hidden');
    $('note').classList.remove('in');
    $('titlecard').className = '';
    this.npcEls.clear();
    this.floaters = [];
    this.photos = [];
    this.mapBase = null;
    this.lastPrompt = '';
    this.noteKey = null;
    this.noteId = null;
    this.shownScore = 0;
    this.hintOn = false;
  }
}

export { PAGES, FINALE };
