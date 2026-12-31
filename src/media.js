'use strict';
// Photos and short videos shown in the Wrap. They are uploaded from /admin and
// kept in storage, never in this repository.

const CHUNK = 1024 * 1024;
const LIST = 'media';
const MAX_BYTES = 12 * 1024 * 1024;
const MAX_ITEMS = 24;
const MAX_VIDEO_SECS = 10;
const MAX_FINALE_SECS = 90; // the closing video, one at most, plays in full
const PHOTO_SECS = 5;
const PLACES = ['onsen', 'song']; // a photo that belongs on a card ("photo" in content.json), one each
// 'song' is not a photo but the music of the whole Wrap, an .m4a laid out as sound.js wants it.
const MAX_SONG = 3 * 1024 * 1024; // every phone loads it

function sniff(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return 'video/mp4'; // "ftyp", also .mov
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (String.fromCharCode(...b.slice(0, 4), ...b.slice(8, 12)) === 'RIFFWEBP') return 'image/webp';
  return null;
}
const SHAPED = ['image/png', 'image/webp']; // can be see-through: only for a photo that belongs on a card
// Sent on 1 January through the box for photos with a card of their own, but it
// belongs on a card. That box makes a JPEG of everything, so this cut-out is black
// where it was see-through ("flat"): the page cuts it out again (cutOut in wrap.js).
const STRAY = { '9af94a835637e8a5834962d7': { place: 'onsen', flat: true } };

class Media {
  // store: { get(key), put(key, value), delete(key) }, all async
  constructor(store) { this.store = store; this.items = []; }
  async load() { this.items = ((await this.store.get(LIST)) || []).map((x) => (x.place ? x : { ...x, ...STRAY[x.id] })); }

  // Returns { item } or { error }.
  async add(bytes, { secs, caption, finale, silent, place } = {}) {
    if (!bytes || bytes.length > MAX_BYTES) return { error: 'too big' };
    if (place && !PLACES.includes(place)) return { error: 'bad place' };
    if (!finale && !place && this.items.filter((x) => !x.finale && !x.place).length >= MAX_ITEMS) return { error: 'too many' };
    const type = sniff(bytes);
    if (!type || (!place && SHAPED.includes(type))) return { error: 'not a JPEG or MP4' };
    const video = type === 'video/mp4';
    if (place === 'song' && !(video && bytes.length <= MAX_SONG)) return { error: 'not a song' };
    if (place && place !== 'song' && video) return { error: 'not a photo' };
    if (finale && !video) return { error: 'not a video' };
    if (finale && !(secs > 0 && secs <= MAX_FINALE_SECS + 0.5)) return { error: 'too long' };
    const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
    const item = {
      id, type, size: bytes.length,
      secs: finale ? Number(secs) : video ? Math.min(MAX_VIDEO_SECS, Math.max(3, Number(secs) || 6)) : PHOTO_SECS,
      caption: String(caption || '').trim().slice(0, 60),
      ...(place && { place }),
      ...(finale && { finale: true }),
      ...(finale && silent && { silent: true }), // no sound in it, so nothing to switch on
    };
    for (let i = 0; i * CHUNK < bytes.length; i++) await this.store.put(`media:${id}:${i}`, bytes.slice(i * CHUNK, (i + 1) * CHUNK));
    const before = this.items.find((x) => (finale && x.finale) || (place && x.place === place));
    this.items = [...this.items, item];
    await this.store.put(LIST, this.items);
    if (before) await this.remove(before.id);
    return { item };
  }

  async remove(id) {
    const item = this.items.find((x) => x.id === id);
    if (!item) return false;
    this.items = this.items.filter((x) => x !== item);
    await this.store.put(LIST, this.items);
    for (let i = 0; i * CHUNK < item.size; i++) await this.store.delete(`media:${id}:${i}`);
    return true;
  }

  async read(id) {
    const item = this.items.find((x) => x.id === id);
    if (!item) return null;
    const out = new Uint8Array(item.size);
    for (let i = 0; i * CHUNK < item.size; i++) out.set(await this.store.get(`media:${id}:${i}`), i * CHUNK);
    return { type: item.type, bytes: out };
  }
}

// iPhones only play a video when the server answers partial requests.
function ranged(bytes, type, range) {
  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(range || '');
  if (!m || (!m[1] && !m[2])) return { status: 200, headers, body: bytes };
  const last = bytes.length - 1;
  const from = m[1] ? Number(m[1]) : Math.max(0, bytes.length - Number(m[2]));
  const to = m[1] && m[2] ? Math.min(last, Number(m[2])) : last;
  if (from > to) return { status: 416, headers: { ...headers, 'Content-Range': `bytes */${bytes.length}` }, body: null };
  return { status: 206, headers: { ...headers, 'Content-Range': `bytes ${from}-${to}/${bytes.length}` }, body: bytes.subarray(from, to + 1) };
}

module.exports = { Media, ranged, MAX_BYTES };
