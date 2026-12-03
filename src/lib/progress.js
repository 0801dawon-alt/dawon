// Practice log, goals and badges — kept in this browser until accounts arrive.
import { loadJSON, saveJSON } from './util.js';

const LOG_KEY = 'lawgic:daylog', GOAL_KEY = 'lawgic:goals';
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Topics read, by day: { '2026-12-03': ['s1', 't95'] }.
export function logRead(id) {
  const log = loadJSON(LOG_KEY, {}), k = dayKey();
  const ids = log[k] || [];
  if (!ids.includes(id)) { log[k] = [...ids, id]; saveJSON(LOG_KEY, log); }
}
export const readLog = () => loadJSON(LOG_KEY, {});

// Goals the person sets: how many topics to read and questions to answer each day, and how many full-structure answers a week.
export const GOAL_DEFS = [
  { k: 'read', label: '지식서가 주제 읽기', unit: '개', per: '하루', min: 1, max: 10, def: 2 },
  { k: 'answer', label: '예상질문 답하기', unit: '개', per: '하루', min: 1, max: 10, def: 3 },
  { k: 'full', label: '네 단계 모두 갖춘 답변', unit: '개', per: '한 주', min: 1, max: 20, def: 3 },
];
export const loadGoals = () => ({ ...Object.fromEntries(GOAL_DEFS.map(g => [g.k, g.def])), ...loadJSON(GOAL_KEY, {}) });
export const saveGoals = g => saveJSON(GOAL_KEY, g);

// The four steps of a structured answer, found in the words of the answer itself.
export const STEPS = [
  ['입장', /(찬성|반대|생각합니다|봅니다|해야 합니다|저는|결론)/],
  ['근거', /(때문|왜냐하면|예를 들어|예컨대|사례|근거|이유는)/],
  ['반론 인정', /(물론|다만|우려|반론|한계|인정|하지만|반면)/],
  ['대안', /(대안|방안|제안|보완|해결|개선|따라서 .{0,20}(해야|필요))/],
];
export const stepsOf = text => STEPS.map(([, re]) => re.test(text || ''));
export const structOf = a => (a && a.struct) || stepsOf(a && a.text);

const startOfWeek = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };

// Per-day results for the last n days, newest last.
export function days(attempts, goals, n = 7) {
  const log = readLog(), out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i); const k = dayKey(d);
    const ans = attempts.filter(a => a.date && dayKey(new Date(a.date)) === k && (a.text || '').trim());
    const read = (log[k] || []).length;
    out.push({ k, d, read, answer: ans.length, done: read >= goals.read && ans.length >= goals.answer });
  }
  return out;
}

export function weekFull(attempts) {
  const s = startOfWeek(new Date());
  return attempts.filter(a => a.date && new Date(a.date) >= s && structOf(a).every(Boolean)).length;
}

// Milestone badges; each earned badge counts toward the member tier.
export function badges(attempts, viewed, goals) {
  const log = readLog();
  const done = Object.keys(log).filter(k => {
    const ans = attempts.filter(a => a.date && dayKey(new Date(a.date)) === k && (a.text || '').trim()).length;
    return log[k].length >= goals.read && ans >= goals.answer;
  }).sort();
  let streak = 0, best = 0, prev = null;
  done.forEach(k => { const d = new Date(k); streak = prev && (d - prev) / 864e5 === 1 ? streak + 1 : 1; best = Math.max(best, streak); prev = d; });
  const answered = attempts.filter(a => (a.text || '').trim()).length;
  const full = attempts.filter(a => structOf(a).every(Boolean)).length;
  return [
    { k: 'first', name: '첫 답변', note: '예상질문에 처음 답하기', got: answered >= 1 },
    { k: 'day1', name: '오늘의 목표', note: '하루 목표를 처음 달성', got: done.length >= 1 },
    { k: 'day7', name: '목표 7일', note: '하루 목표를 7번 달성', got: done.length >= 7 },
    { k: 'streak3', name: '3일 연속', note: '사흘 연달아 목표 달성', got: best >= 3 },
    { k: 'streak7', name: '7일 연속', note: '일주일 연달아 목표 달성', got: best >= 7 },
    { k: 'read30', name: '서가 30', note: '지식서가 주제 30개 읽기', got: viewed.length >= 30 },
    { k: 'read100', name: '서가 100', note: '지식서가 주제 100개 읽기', got: viewed.length >= 100 },
    { k: 'ans30', name: '답변 30', note: '예상질문 30개 답하기', got: answered >= 30 },
    { k: 'full10', name: '설계도 10', note: '네 단계 모두 갖춘 답변 10개', got: full >= 10 },
    { k: 'full50', name: '설계도 50', note: '네 단계 모두 갖춘 답변 50개', got: full >= 50 },
  ];
}

// Member tiers by badge count; the benefits open once accounts arrive.
export const TIERS = [
  { min: 0, name: '새내기', perk: '분야별 주제 5개, 학교별 모의면접 1회' },
  { min: 2, name: '성실', perk: '지식서가 전체 열람' },
  { min: 4, name: '집중', perk: '다른 면접자의 답변 열람' },
  { min: 6, name: '단단', perk: '스터디 만들기, 후기 매주 1편' },
  { min: 9, name: '로직 마스터', perk: '후기 무제한, 추천 답변자 표시' },
];
export const tierOf = n => [...TIERS].reverse().find(t => n >= t.min);

// Recordings, one per answer, in IndexedDB.
const db = () => new Promise((ok, no) => { const r = indexedDB.open('lawgic-audio', 1); r.onupgradeneeded = () => r.result.createObjectStore('rec'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export async function putAudio(id, blob) { try { const d = await db(); d.transaction('rec', 'readwrite').objectStore('rec').put(blob, id); } catch { /* storage unavailable */ } }
export async function getAudio(id) { try { const d = await db(); return await new Promise(ok => { const q = d.transaction('rec').objectStore('rec').get(id); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); }); } catch { return null; } }
