// Top-10 word frequency over a lowercase ASCII text.
//
// The file is scanned once as raw bytes.  Words are counted in a
// hand-rolled open-addressing hash table that stores, per slot, the
// offset and length of the word's first occurrence plus its count,
// so repeated words cost no string allocation.  A slot only matches
// when length, hash and every byte agree, which keeps distinct words
// that merely share a hash (or a long common prefix) apart, and a
// word like "constructor" is just bytes, never a prototype key.

import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";

const inputName = readdirSync("/input")[0];
const buf = readFileSync("/input/" + inputName);
const size = buf.length;

// Capacity: a power of two comfortably above the plausible number of
// distinct words for a file this size; the table also grows if the
// load factor ever passes one half.
let cap = 1 << 14;
while (cap < size / 4 && cap < 1 << 19) cap <<= 1;
let mask = cap - 1;
let starts = new Int32Array(cap).fill(-1);
let lens = new Int32Array(cap);
let hashes = new Int32Array(cap);
let counts = new Int32Array(cap);
let used = 0;
// Slots that hold a word, so the final top-10 scan touches only the
// distinct words instead of the whole (much larger) table.
let occupied = [];

function grow() {
  const oldStarts = starts;
  const oldLens = lens;
  const oldHashes = hashes;
  const oldCounts = counts;
  cap <<= 1;
  mask = cap - 1;
  starts = new Int32Array(cap).fill(-1);
  lens = new Int32Array(cap);
  hashes = new Int32Array(cap);
  counts = new Int32Array(cap);
  occupied = [];
  for (let i = 0; i < oldStarts.length; i++) {
    const s = oldStarts[i];
    if (s < 0) continue;
    let slot = oldHashes[i] & mask;
    while (starts[slot] >= 0) slot = (slot + 1) & mask;
    starts[slot] = s;
    lens[slot] = oldLens[i];
    hashes[slot] = oldHashes[i];
    counts[slot] = oldCounts[i];
    occupied.push(slot);
  }
}

let i = 0;
while (i < size) {
  // skip whitespace (anything that is not a lowercase letter)
  let c = buf[i];
  while (c < 97 || c > 122) {
    i++;
    if (i >= size) break;
    c = buf[i];
  }
  if (i >= size) break;
  const start = i;
  let h = 2166136261 | 0;
  while (i < size) {
    c = buf[i];
    if (c < 97 || c > 122) break;
    h = Math.imul(h ^ c, 16777619);
    i++;
  }
  const len = i - start;
  h ^= h >>> 16;
  let slot = h & mask;
  for (;;) {
    const s = starts[slot];
    if (s < 0) {
      starts[slot] = start;
      lens[slot] = len;
      hashes[slot] = h;
      counts[slot] = 1;
      used++;
      occupied.push(slot);
      if (used * 2 > cap) grow();
      break;
    }
    if (hashes[slot] === h && lens[slot] === len) {
      let same = true;
      for (let k = 0; k < len; k++) {
        if (buf[s + k] !== buf[start + k]) {
          same = false;
          break;
        }
      }
      if (same) {
        counts[slot]++;
        break;
      }
    }
    slot = (slot + 1) & mask;
  }
}

// Keep the best ten, ordered by count descending then word ascending.
// A candidate only materialises its word string when its count can
// plausibly enter the list.
const topWords = [];
const topCounts = [];
for (let oi = 0; oi < occupied.length; oi++) {
  const slot = occupied[oi];
  const count = counts[slot];
  const n = topWords.length;
  if (n === 10 && count < topCounts[9]) continue;
  const word = buf.toString("latin1", starts[slot], starts[slot] + lens[slot]);
  if (n === 10 && count === topCounts[9] && word > topWords[9]) continue;
  let pos = n;
  while (
    pos > 0 &&
    (topCounts[pos - 1] < count ||
      (topCounts[pos - 1] === count && topWords[pos - 1] > word))
  ) {
    pos--;
  }
  topWords.splice(pos, 0, word);
  topCounts.splice(pos, 0, count);
  if (topWords.length > 10) {
    topWords.length = 10;
    topCounts.length = 10;
  }
}

let out = "";
for (let k = 0; k < topWords.length; k++) {
  out += topWords[k] + " " + topCounts[k] + "\n";
}
mkdirSync("/output", { recursive: true });
const stem = inputName.endsWith(".in") ? inputName.slice(0, -3) : inputName;
writeFileSync("/output/" + stem + ".out", out);
