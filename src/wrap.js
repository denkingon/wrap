'use strict';
// Self-paced Wrap: keeps each device's answers and turns them into totals.
// Shared by the Cloudflare Worker and the local Node server.

const { WORLD, GLOBE, okay } = require('../public/wrap/map.js');

const ID_RE = /^[A-Za-z0-9-]{16,40}$/;

// What values each question accepts, read from the same file the page uses.
function questionsOf(content) {
  const qs = {};
  for (const c of content.cards) {
    if (!c.id || ['write', 'draw', 'champ'].includes(c.type)) continue; // kept in src/writes.js, src/draws.js and src/champ.js
    if (c.type === 'building') qs[c.id] = { min: 0, max: content.buildings.length - 1 };
    else if (c.type === 'map') qs[c.id] = { min: 0, max: WORLD + GLOBE.length - 1, map: c.places };
    else if (c.type === 'number') qs[c.id] = { min: 1, max: c.max };
    else qs[c.id] = { min: 0, max: c.choices.length - 1, answer: c.type === 'quiz' ? c.answer : undefined };
  }
  return qs;
}

class Wrap {
  constructor(content, { maxPeople = 3000 } = {}) {
    this.content = content;
    this.qs = questionsOf(content);
    this.buildingQ = content.cards.find((c) => c.type === 'building').id;
    this.maxPeople = maxPeople;
    this.people = new Map(); // device id -> { questionId: value }
  }

  load(entries) {
    for (const [id, answers] of entries) this.people.set(id, answers);
  }

  // The first answer to a question counts; sending it again changes nothing.
  // A phone starts over (/?again). Only it knows its id, so nobody can do this to another.
  leave(id) { return typeof id === 'string' && this.people.delete(id); }

  // Only on the map can people move, as a finger easily misses.
  // Returns { ok, changed, answers }.
  merge(id, answers) {
    if (typeof id !== 'string' || !ID_RE.test(id)) return { ok: false, error: 'bad id' };
    if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return { ok: false, error: 'bad answers' };
    const old = this.people.get(id);
    const mine = { ...(old || {}) };
    let changed = false;
    for (const [q, spec] of Object.entries(this.qs)) {
      const v = answers[q];
      if (!Object.hasOwn(answers, q) || mine[q] === v || (Object.hasOwn(mine, q) && !spec.map)) continue;
      if (!Number.isInteger(v) || v < spec.min || v > spec.max || (spec.map && !okay(v, spec.map))) continue;
      mine[q] = v;
      changed = true;
    }
    if (changed) {
      if (!old && this.people.size >= this.maxPeople) return { ok: false, error: 'full' };
      this.people.set(id, mine);
    }
    return { ok: true, changed, answers: mine };
  }

  results() {
    const q = {};
    for (const [id, s] of Object.entries(this.qs)) q[id] = new Array(s.map ? 1 : s.max - s.min + 1).fill(0);
    const buildings = this.content.buildings.map((b) => ({ id: b.id, people: 0, answered: 0, correct: 0 }));
    // Polls and quizzes also by building: by[question][choice][building]. On the map only the
    // dots that someone is on, and q[question] is just how many answered.
    const by = {};
    for (const c of this.content.cards) {
      if (c.type === 'poll' || c.type === 'quiz') by[c.id] = c.choices.map(() => buildings.map(() => 0));
      if (c.type === 'map') by[c.id] = {};
    }
    for (const a of this.people.values()) {
      const b = buildings[a[this.buildingQ]];
      if (b) b.people++;
      for (const [id, v] of Object.entries(a)) {
        const s = this.qs[id];
        if (!s) continue;
        q[id][s.map ? 0 : v - s.min]++;
        if (b && s.map) (by[id][v] ||= buildings.map(() => 0))[a[this.buildingQ]]++;
        else if (b && by[id]) by[id][v][a[this.buildingQ]]++;
        if (b && s.answer !== undefined) { b.answered++; if (v === s.answer) b.correct++; }
      }
    }
    return { people: this.people.size, q, by, buildings };
  }
}

module.exports = { Wrap, questionsOf };
