'use strict';

// Pure game logic: no sockets, no timers. The server drives it and broadcasts views.

const BUILDINGS = [
  { id: 'paprika', ja: 'パプリカ', en: 'Paprika', color: '#ff5a36' },
  { id: 'basil', ja: 'バジル', en: 'Basil', color: '#2fbf71' },
  { id: 'rosemary', ja: 'ローズマリー', en: 'Rosemary', color: '#8b7bff' },
  { id: 'turmeric', ja: 'ターメリック', en: 'Turmeric', color: '#ffc21a' },
  { id: 'other', ja: 'その他・ゲスト', en: 'Other / Guest', color: '#9aa0a6' },
];
const BUILDING_IDS = new Set(BUILDINGS.map((b) => b.id));

const ANSWERABLE = new Set(['quiz', 'poll']);
const BASE_POINTS = 500;
const SPEED_POINTS = 500;
const MAX_NAME = 20;

function cleanName(name) {
  if (typeof name !== 'string') return '';
  // Strip control characters, collapse whitespace.
  return name.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
}

function randomId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

class Game {
  constructor(show, { now = Date.now, idGen = randomId } = {}) {
    this.now = now;
    this.idGen = idGen;
    this.loadShow(show);
  }

  loadShow(show) {
    if (!show || !Array.isArray(show.steps) || show.steps.length === 0) {
      throw new Error('show.steps must be a non-empty array');
    }
    show.steps.forEach((s, i) => validateStep(s, i));
    this.show = show;
    this.reset();
  }

  reset() {
    this.players = new Map();
    this.stepIndex = 0;
    this.stepStates = new Map();
    this.version = 0;
    this.enterStep(0);
  }

  // Scores only: keep players, restart the show from the top.
  restartShow() {
    for (const p of this.players.values()) p.score = 0;
    this.stepStates = new Map();
    this.stepIndex = 0;
    this.enterStep(0);
  }

  get step() {
    return this.show.steps[this.stepIndex];
  }

  get stepState() {
    return this.stepStates.get(this.stepIndex) || null;
  }

  touch() {
    this.version++;
  }

  // ---------- players ----------

  join({ playerId, name, building } = {}) {
    if (playerId && this.players.has(playerId)) {
      const p = this.players.get(playerId);
      p.connected = true;
      this.touch();
      return { ok: true, player: p, rejoined: true };
    }
    const n = cleanName(name);
    if (!n) return { ok: false, reason: 'name_required' };
    if (!BUILDING_IDS.has(building)) return { ok: false, reason: 'building_required' };
    const p = {
      id: this.idGen(),
      name: n,
      building,
      score: 0,
      connected: true,
      joinedAt: this.now(),
    };
    this.players.set(p.id, p);
    this.touch();
    return { ok: true, player: p, rejoined: false };
  }

  setConnected(playerId, connected) {
    const p = this.players.get(playerId);
    if (p && p.connected !== connected) {
      p.connected = connected;
      this.touch();
    }
  }

  kick(playerId) {
    const ok = this.players.delete(playerId);
    if (ok) {
      for (const st of this.stepStates.values()) st.answers && st.answers.delete(playerId);
      this.touch();
    }
    return ok;
  }

  // ---------- navigation ----------

  enterStep(i) {
    this.stepIndex = Math.max(0, Math.min(i, this.show.steps.length - 1));
    const s = this.step;
    if (ANSWERABLE.has(s.type) && !this.stepStates.has(this.stepIndex)) {
      const t = this.now();
      this.stepStates.set(this.stepIndex, {
        phase: 'open',
        openedAt: t,
        deadline: t + (s.time || 20) * 1000,
        answers: new Map(),
      });
    }
    this.touch();
  }

  // Next: on an open/locked question, reveal first. Otherwise go forward.
  next() {
    const st = this.stepState;
    if (st && st.phase !== 'revealed') {
      this.reveal();
      return 'revealed';
    }
    if (this.stepIndex < this.show.steps.length - 1) {
      this.enterStep(this.stepIndex + 1);
      return 'moved';
    }
    return 'end';
  }

  prev() {
    if (this.stepIndex > 0) this.enterStep(this.stepIndex - 1);
  }

  goto(i) {
    if (Number.isInteger(i) && i >= 0 && i < this.show.steps.length) this.enterStep(i);
  }

  // Re-open the current question from scratch (undo its points).
  replayStep() {
    const st = this.stepState;
    if (!st) return;
    for (const a of st.answers.values()) {
      const p = this.players.get(a.playerId);
      if (p) p.score -= a.points;
    }
    this.stepStates.delete(this.stepIndex);
    this.enterStep(this.stepIndex);
  }

  addTime(seconds) {
    const st = this.stepState;
    if (!st || st.phase === 'revealed') return;
    st.deadline = Math.max(st.deadline, this.now()) + seconds * 1000;
    st.phase = 'open';
    this.touch();
  }

  lock() {
    const st = this.stepState;
    if (st && st.phase === 'open') {
      st.phase = 'locked';
      this.touch();
    }
  }

  reveal() {
    const st = this.stepState;
    if (!st || st.phase === 'revealed') return;
    st.phase = 'revealed';
    const s = this.step;
    if (s.type === 'quiz') {
      const total = st.deadline - st.openedAt;
      for (const a of st.answers.values()) {
        a.correct = a.choice === s.answer;
        if (a.correct) {
          const remaining = Math.max(0, st.deadline - a.at);
          a.points = Math.round(BASE_POINTS + SPEED_POINTS * (total > 0 ? Math.min(1, remaining / total) : 0));
          const p = this.players.get(a.playerId);
          if (p) p.score += a.points;
        }
      }
    }
    this.touch();
  }

  // Called by the server on an interval. Returns true if something changed.
  tick() {
    const st = this.stepState;
    if (st && st.phase === 'open' && this.now() >= st.deadline) {
      st.phase = 'locked';
      this.touch();
      return true;
    }
    return false;
  }

  // ---------- answers ----------

  answer(playerId, choice) {
    const p = this.players.get(playerId);
    if (!p) return { ok: false, reason: 'not_joined' };
    const st = this.stepState;
    const s = this.step;
    if (!st) return { ok: false, reason: 'no_question' };
    if (st.phase !== 'open' || this.now() > st.deadline) return { ok: false, reason: 'closed' };
    if (!Number.isInteger(choice) || choice < 0 || choice >= s.choices.length) {
      return { ok: false, reason: 'bad_choice' };
    }
    if (st.answers.has(playerId)) return { ok: false, reason: 'already_answered' };
    st.answers.set(playerId, { playerId, choice, at: this.now(), points: 0, correct: null });
    if (this.connectedCount() > 0 && st.answers.size >= this.connectedCount()) st.phase = 'locked';
    this.touch();
    return { ok: true };
  }

  connectedCount() {
    let n = 0;
    for (const p of this.players.values()) if (p.connected) n++;
    return n;
  }

  distribution() {
    const st = this.stepState;
    const s = this.step;
    if (!st) return null;
    const counts = new Array(s.choices.length).fill(0);
    for (const a of st.answers.values()) counts[a.choice]++;
    return counts;
  }

  // ---------- rankings ----------

  leaderboard(limit = 10) {
    return [...this.players.values()]
      .sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt)
      .slice(0, limit)
      .map((p, i) => ({ rank: i + 1, id: p.id, name: p.name, building: p.building, score: p.score }));
  }

  rankOf(playerId) {
    const sorted = [...this.players.values()].sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
    return sorted.findIndex((p) => p.id === playerId) + 1;
  }

  // Building battle: average score per member, so small buildings can still win.
  buildingBoard() {
    const rows = BUILDINGS.map((b) => ({ ...b, members: 0, total: 0, average: 0 }));
    const byId = new Map(rows.map((r) => [r.id, r]));
    for (const p of this.players.values()) {
      const r = byId.get(p.building);
      r.members++;
      r.total += p.score;
    }
    for (const r of rows) r.average = r.members ? Math.round(r.total / r.members) : 0;
    return rows
      .filter((r) => r.id !== 'other')
      .sort((a, b) => b.average - a.average || b.members - a.members);
  }

  buildingCounts() {
    const c = Object.fromEntries(BUILDINGS.map((b) => [b.id, 0]));
    for (const p of this.players.values()) c[p.building]++;
    return c;
  }

  // ---------- views ----------

  hostView() {
    const s = this.step;
    const st = this.stepState;
    const view = {
      version: this.version,
      serverNow: this.now(),
      stepIndex: this.stepIndex,
      stepCount: this.show.steps.length,
      step: s,
      steps: this.show.steps.map((x, i) => ({ i, type: x.type, label: stepLabel(x) })),
      players: this.players.size,
      connected: this.connectedCount(),
      buildingCounts: this.buildingCounts(),
      buildings: BUILDINGS,
    };
    if (st) {
      view.phase = st.phase;
      view.deadline = st.deadline;
      view.openedAt = st.openedAt;
      view.answered = st.answers.size;
      if (st.phase === 'revealed') view.distribution = this.distribution();
    }
    if (['leaderboard', 'end'].includes(s.type)) view.leaderboard = this.leaderboard(s.top || 10);
    if (['buildings', 'end'].includes(s.type)) view.buildingBoard = this.buildingBoard();
    return view;
  }

  playerView(playerId) {
    const s = this.step;
    const st = this.stepState;
    const p = this.players.get(playerId);
    const view = {
      version: this.version,
      serverNow: this.now(),
      stepIndex: this.stepIndex,
      step: { type: s.type, label: stepLabel(s) },
      buildings: BUILDINGS,
    };
    if (p) {
      view.me = { id: p.id, name: p.name, building: p.building, score: p.score, rank: this.rankOf(p.id), of: this.players.size };
    }
    if (st) {
      view.phase = st.phase;
      view.deadline = st.deadline;
      view.timeTotal = st.deadline - st.openedAt;
      view.step.question = s.question;
      view.step.choices = s.choices;
      const mine = p ? st.answers.get(p.id) : null;
      view.myAnswer = mine ? mine.choice : null;
      if (st.phase === 'revealed') {
        if (s.type === 'quiz') view.correctAnswer = s.answer;
        view.distribution = this.distribution();
        if (mine) view.result = { correct: mine.correct, points: mine.points };
      }
    }
    if (s.type === 'buildings' || s.type === 'end') view.buildingBoard = this.buildingBoard();
    return view;
  }

  // ---------- persistence (survive a server restart / redeploy) ----------

  snapshot() {
    return {
      v: 1,
      players: [...this.players.values()],
      stepIndex: this.stepIndex,
      stepStates: [...this.stepStates.entries()].map(([i, st]) => [i, { ...st, answers: [...st.answers.values()] }]),
      version: this.version,
    };
  }

  restore(snap) {
    if (!snap || snap.v !== 1) return false;
    const steps = this.show.steps;
    this.players = new Map((snap.players || []).map((p) => [p.id, { ...p, connected: false }]));
    this.stepStates = new Map();
    for (const [i, st] of snap.stepStates || []) {
      if (!steps[i] || !ANSWERABLE.has(steps[i].type)) continue;
      this.stepStates.set(i, { ...st, answers: new Map(st.answers.map((a) => [a.playerId, a])) });
    }
    this.stepIndex = Math.max(0, Math.min(snap.stepIndex | 0, steps.length - 1));
    this.version = (snap.version | 0) + 1;
    this.enterStep(this.stepIndex);
    return true;
  }

  // Answer log for later analysis / backup.
  exportResults() {
    return {
      exportedAt: new Date(this.now()).toISOString(),
      players: [...this.players.values()],
      steps: [...this.stepStates.entries()].map(([i, st]) => ({
        stepIndex: i,
        label: stepLabel(this.show.steps[i]),
        phase: st.phase,
        answers: [...st.answers.values()],
      })),
    };
  }
}

function text(l) {
  if (l == null) return '';
  if (typeof l === 'string') return l;
  return l.ja || l.en || '';
}

function stepLabel(s) {
  return text(s.title || s.question || s.label || s.caption) || s.type;
}

const STEP_TYPES = new Set(['lobby', 'title', 'stat', 'ranking', 'chat', 'media', 'quiz', 'poll', 'leaderboard', 'buildings', 'end']);

function validateStep(s, i) {
  if (!s || !STEP_TYPES.has(s.type)) throw new Error(`step ${i}: unknown type ${s && s.type}`);
  if (ANSWERABLE.has(s.type)) {
    if (!s.question) throw new Error(`step ${i}: ${s.type} needs question`);
    if (!Array.isArray(s.choices) || s.choices.length < 2 || s.choices.length > 6) {
      throw new Error(`step ${i}: ${s.type} needs 2-6 choices`);
    }
    if (s.type === 'quiz' && !(Number.isInteger(s.answer) && s.answer >= 0 && s.answer < s.choices.length)) {
      throw new Error(`step ${i}: quiz answer must be a choice index`);
    }
  }
}

module.exports = { Game, BUILDINGS, cleanName, validateStep, text };
