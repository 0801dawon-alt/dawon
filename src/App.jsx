import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CAT_ORDER, LAW_GUIDE, QUESTION_CRAFT } from './lib/constants.js';
import { ask, hasApiKey, lastAiIssue } from './lib/ai.js';
import { ANALYSIS_KEY, ATTEMPTS_KEY, ENTRIES_KEY, MYQ_KEY, VIEWED_KEY, SEED_IDS, applyOverlays, libOverlay, loadEntries } from './lib/store.js';
import { connectRecords } from './lib/records.js';
import { ctx, fixQuestion, loadJSON, parseJSON, saveJSON, scrollToEl, track, uid } from './lib/util.js';
import { decodeSync, encodeSync, encodeSyncPlain, mergeAttemptLists } from './lib/sync.js';
import { Footer, Header, Intro, TabBar, Toast } from './components/Chrome.jsx';
import Home from './components/Home.jsx';
import Library from './components/Library.jsx';
import { DetailPanel, EntryForm } from './components/Detail.jsx';
import { useSwipeBack } from './lib/swipeBack.js';
import Questions from './components/Questions.jsx';
import Passage from './components/Passage.jsx';
import { SchoolList } from './components/Schools.jsx';
import CnuRoom from './components/CnuRoom.jsx';
import IndivRoom from './components/IndivRoom.jsx';
import { FORMATS } from './data/schools/formats.js';
import Timer, { MiniTimer } from './components/Timer.jsx';
import { MyPage, Record } from './components/Record.jsx';
import Settings from './components/Settings.jsx';
import QuestionBook from './components/QuestionBook.jsx';
import StudyRoom from './components/StudyRoom.jsx';
import Progress from './components/Progress.jsx';
import Community, { BOARDS } from './components/Community.jsx';
import { logRead } from './lib/progress.js';

const EMPTY_FORM = { title: '', category: '', summary: '', keywords: '', body: '' };
const INTRO_MS = 3400;

function beep(acRef, n) {
  try {
    const ac = acRef.current || (acRef.current = new (window.AudioContext || window.webkitAudioContext)());
    for (let i = 0; i < n; i++) {
      const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ac.destination);
      const t = ac.currentTime + i * 0.28;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.start(t); o.stop(t + 0.24);
    }
  } catch { /* audio unavailable */ }
}

// Sections fade up as they scroll into view; held back until the intro has closed.
function useReveal(t0, introRef) {
  useEffect(() => {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const els = [...document.querySelectorAll('[data-reveal]')];
    els.forEach(el => { el.style.opacity = '0'; el.style.transform = 'translateY(28px)'; });
    const io = new IntersectionObserver(ents => ents.forEach(en => {
      if (!en.isIntersecting) return;
      const el = en.target; io.unobserve(el);
      const introLeft = introRef.current ? Math.max(0, 2900 - (performance.now() - t0)) : 0;
      const d = (+el.dataset.d || 0) + introLeft;
      el.style.transition = `opacity .9s cubic-bezier(.2,.7,.2,1) ${d}ms, transform .9s cubic-bezier(.2,.7,.2,1) ${d}ms`;
      requestAnimationFrame(() => { el.style.opacity = '1'; el.style.transform = 'none'; });
      setTimeout(() => { el.style.transition = ''; el.style.transform = ''; }, d + 1000);
    }), { threshold: 0.12 });
    els.forEach(el => io.observe(el));
    return () => io.disconnect();
  }, [t0, introRef]);
}

export default function App() {
  const [t0] = useState(() => performance.now());
  const [intro, setIntro] = useState(true);
  const introRef = useRef(true); introRef.current = intro;

  const [entries, setEntries] = useState(loadEntries);
  const [attempts, setAttempts] = useState(() => loadJSON(ATTEMPTS_KEY, []));
  const [analysis, setAnalysisState] = useState(() => loadJSON(ANALYSIS_KEY, null));

  const [cat, setCatState] = useState('전체');
  const [search, setSearchState] = useState('');
  const [page, setPageState] = useState(0);
  const [openId, setOpenIdRaw] = useState(null);
  const [form, setFormRaw] = useState(null);
  const [uploading, setUploading] = useState(0);
  const [restructuring, setRestructuring] = useState(false);
  const [settingsOpen, setSettingsOpenRaw] = useState(false);
  // Panels that cover the page (a topic, the edit form, settings) each get their own history entry,
  // so the phone's back swipe or back button closes just the top panel and lands on the screen right behind it.
  const layers = useRef([]); // names of the panels opened through history, bottom to top
  const raw = { topic: setOpenIdRaw, form: setFormRaw, settings: setSettingsOpenRaw };
  const openLayer = name => {
    if (layers.current.includes(name)) return;
    layers.current = [...layers.current, name];
    history.pushState({ layer: layers.current.length }, '', location.href);
  };
  const skipPops = useRef(0); // history steps we started ourselves after closing a panel from its own button
  const afterPop = useRef([]); // page moves waiting until that step has finished
  const closeLayer = name => {
    const i = layers.current.lastIndexOf(name);
    const gone = i < 0 ? [name] : layers.current.slice(i);
    gone.forEach(n => raw[n](n === 'settings' ? false : null));
    if (i < 0) return;
    layers.current = layers.current.slice(0, i);
    skipPops.current += 1;
    history.go(-gone.length); // drop the panel's history entries so back goes to the screen behind
  };
  const setOpenId = v => { if (v == null) closeLayer('topic'); else { openLayer('topic'); setOpenIdRaw(v); } };
  const setForm = v => {
    if (typeof v === 'function') return setFormRaw(v);
    if (v == null) closeLayer('form'); else { openLayer('form'); setFormRaw(v); }
  };
  const setSettingsOpen = v => { if (!v) closeLayer('settings'); else { openLayer('settings'); setSettingsOpenRaw(true); } };
  const [bookOpen, setBookOpen] = useState(false);
  const [aiOn, setAiOn] = useState(hasApiKey);
  useEffect(() => { const id = setTimeout(() => setAiOn(hasApiKey()), 1500); return () => clearTimeout(id); }, []);
  const [toast, setToast] = useState('');

  const [qTopic, setQTopic] = useState('');
  const [qList, setQList] = useState([]);
  // Questions the viewer typed in: [{id, q, date}], kept like answer history.
  const [myQuestions, setMyQuestions] = useState(() => loadJSON(MYQ_KEY, []));
  const myQRef = useRef(myQuestions); myQRef.current = myQuestions;
  const [pTopic, setPTopic] = useState('');

  const [tQuestion, setTQuestion] = useState('');
  // Passage text when practicing a passage question, so feedback can judge its use.
  const [tContext, setTContext] = useState('');
  // Topics the viewer has opened, shown quietly on library cards.
  const [viewed, setViewed] = useState(() => loadJSON(VIEWED_KEY, []));
  const viewedRef = useRef(viewed); viewedRef.current = viewed;
  // Clock-based timer: endsAt (ms) while running, leftMs while paused; remain is the whole seconds shown.
  const [timer, setTimer] = useState({ prep: 300, ans: 180, phase: 'idle', remain: 300, running: false, endsAt: 0, leftMs: 0, overtime: false, over: 0 });
  const timerRef = useRef(timer); timerRef.current = timer;

  // Pages: home, library, or a mock-interview tab; kept in the address as #/library, #/mock/practice …
  const MOCK = ['questions', 'passage', 'practice', 'records'];
  const readRoute = () => {
    const m = location.hash.match(/^#\/(library|mock|schools|study|progress|community)(?:\/(\w+))?/);
    if (!m) return { section: 'home', tab: 'questions' };
    if (m[1] === 'community') return { section: 'community', tab: BOARDS.some(b => b[0] === m[2]) || m[2] === 'guide' ? m[2] : 'home' };
    if (m[1] === 'schools') return { section: 'schools', tab: m[2] === 'cnu' || FORMATS[m[2]] ? m[2] : 'list' };
    return { section: m[1], tab: MOCK.includes(m[2]) ? m[2] : 'questions' };
  };
  const [route, setRoute] = useState(readRoute);
  const depth = useRef(0); // pages this visit moved forward through, so a back swipe never leaves the site
  useEffect(() => {
    const on = () => { const r = readRoute(); if (r.section === 'mock') pendingTab.current = { tab: r.tab, smooth: false }; setRoute(r); };
    const pop = e => {
      if (skipPops.current > 0) {
        skipPops.current -= 1;
        const q = afterPop.current; afterPop.current = []; q.forEach(f => f());
        return;
      }
      const keep = (e.state && e.state.layer) || 0;
      if (layers.current.length > keep) { // stepped back out of one or more panels: close them, stay on this page
        layers.current.slice(keep).forEach(n => raw[n](n === 'settings' ? false : null));
        layers.current = layers.current.slice(0, keep);
        return;
      }
      depth.current = Math.max(0, depth.current - 1); on();
    };
    window.addEventListener('popstate', pop); window.addEventListener('hashchange', on);
    return () => { window.removeEventListener('popstate', pop); window.removeEventListener('hashchange', on); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const nav = (section, tab) => {
    const next = { section, tab: section === 'community' ? (tab || 'home') : section === 'schools' ? (tab || 'list') : tab || (route.section === 'mock' ? route.tab : 'questions') };
    const hash = section === 'home' ? '#/' : section === 'library' ? '#/library' : section === 'study' ? '#/study' : section === 'progress' ? '#/progress' : section === 'community' ? (next.tab === 'home' ? '#/community' : '#/community/' + next.tab) : section === 'schools' ? (next.tab === 'list' ? '#/schools' : '#/schools/' + next.tab) : '#/mock/' + next.tab;
    if (layers.current.length) { layers.current.forEach(n => raw[n](n === 'settings' ? false : null)); layers.current = []; }
    const push = () => { if (location.hash !== hash) { history.pushState(null, '', location.pathname + location.search + hash); depth.current += 1; } };
    if (skipPops.current > 0) afterPop.current.push(push); else push();
    const within = route.section === 'mock' && section === 'mock';
    setRoute(next);
    // Inside the mock-interview page every step sits on one long page: move to that step's screen.
    if (section === 'mock') { pendingTab.current = { tab: next.tab, smooth: within }; if (within) goPanel(next.tab, true); }
    else window.scrollTo(0, 0);
  };
  const pendingTab = useRef(route.section === 'mock' && route.tab !== 'questions' ? { tab: route.tab, smooth: false } : null);
  const panelRefs = { questions: useRef(null), passage: useRef(null), practice: useRef(null), answer: useRef(null), records: useRef(null) };
  const spyLock = useRef(0);
  const goPanel = (tab, smooth) => {
    const el = panelRefs[tab]?.current; if (!el) return;
    spyLock.current = Date.now() + (smooth ? 900 : 200);
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 68, behavior: smooth ? 'smooth' : 'auto' });
  };
  // Arriving on the mock page from elsewhere jumps straight to the chosen step.
  useEffect(() => {
    if (route.section !== 'mock' || !pendingTab.current || pendingTab.current.smooth) return;
    const { tab } = pendingTab.current; pendingTab.current = null;
    setActivePanel(tab);
    requestAnimationFrame(() => requestAnimationFrame(() => goPanel(tab, false)));
  }, [route]); // eslint-disable-line react-hooks/exhaustive-deps
  // The step on screen becomes the current one: it rises into place and the menu follows it.
  const [activePanel, setActivePanel] = useState(route.tab);
  useEffect(() => {
    if (route.section !== 'mock') return undefined;
    document.documentElement.classList.add('snap-on');
    const ratios = {};
    const io = new IntersectionObserver(ents => {
      ents.forEach(en => { ratios[en.target.dataset.panel] = en.intersectionRatio * Math.min(1, en.intersectionRect.height / Math.max(1, window.innerHeight)); });
      const best = Object.entries(ratios).sort((a, b) => b[1] - a[1])[0];
      if (!best || best[1] <= 0) return;
      const key = best[0];
      setActivePanel(key);
      const tab = key === 'answer' ? 'practice' : key;
      if (Date.now() < spyLock.current) return;
      setRoute(r => (r.section === 'mock' && r.tab !== tab ? { ...r, tab } : r));
      const hash = '#/mock/' + tab;
      if (location.hash !== hash) history.replaceState(history.state, '', location.pathname + location.search + hash);
    }, { threshold: [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1] });
    Object.values(panelRefs).forEach(r => r.current && io.observe(r.current));
    return () => { io.disconnect(); document.documentElement.classList.remove('snap-on'); };
  }, [route.section]); // eslint-disable-line react-hooks/exhaustive-deps
  const refs = { lib: useRef(null), q: useRef(null), p: useRef(null), t: useRef(null), r: useRef(null), m: useRef(null) };
  const acRef = useRef(null);
  const toastT = useRef(0);

  useReveal(t0, introRef);
  useEffect(() => { const id = setTimeout(() => setIntro(false), INTRO_MS); return () => clearTimeout(id); }, []);

  const flash = useCallback(t => { setToast(t); clearTimeout(toastT.current); toastT.current = setTimeout(() => setToast(''), Math.max(2600, t.length * 70)); }, []);
  // Older 'scroll to section' calls now open the page that holds that section.
  const PAGE = { lib: ['library'], q: ['mock', 'questions'], p: ['mock', 'passage'], t: ['mock', 'practice'], r: ['mock', 'practice'], m: ['mock', 'records'] };
  const scroll = key => {
    const [sec, tab] = PAGE[key];
    if (route.section === sec && (!tab || route.tab === tab || sec === 'mock')) { if (sec === 'mock') goPanel(key === 'r' ? 'answer' : tab, true); else scrollToEl(refs[key].current); return; }
    nav(sec, tab);
  };
  // History goes to the viewer's private space on claude.ai when available, else this browser.
  const attemptsRef = useRef(attempts); attemptsRef.current = attempts;
  const remote = useRef(null);
  const entriesRef = useRef(entries);
  // Library changes made here also go to the viewer's Claude space, card by card, so other devices match.
  const save = useCallback(next => {
    const prev = entriesRef.current, v = typeof next === 'function' ? next(prev) : next;
    entriesRef.current = v; setEntries(v); saveJSON(ENTRIES_KEY, v);
    const r = remote.current;
    if (!r) return;
    const before = new Map(prev.map(e => [e.id, e])), kept = new Set(v.map(e => e.id));
    v.forEach(e => {
      if (before.get(e.id) === e) return;
      const o = libOverlay(e);
      if (o) { libSeen.current[e.id] = JSON.stringify(o); r.putLib(e.id, o); }
    });
    prev.forEach(e => { if (!kept.has(e.id)) { libSeen.current[e.id] = JSON.stringify({ deleted: true }); r.putLib(e.id, { deleted: true }); } });
  }, []);
  // Overlays already applied on this device, by card id, so a sync only touches cards that changed.
  const libSeen = useRef({});
  const [recordsRemote, setRecordsRemote] = useState(false);
  // '나의 생각' from the private space (null = not connected, use the entry's local myView).
  const [notes, setNotes] = useState(null);
  const notesRef = useRef(notes); notesRef.current = notes;
  const noteTimers = useRef({});
  // Article clippings per topic: [{id, source, text}], kept like notes.
  const [scraps, setScraps] = useState(null);
  const scrapsRef = useRef(scraps); scrapsRef.current = scraps;
  const scrapTimers = useRef({});
  useEffect(() => {
    let live = true, conn = null;
    connectRecords({
      local: { attempts: attemptsRef.current, analysis: loadJSON(ANALYSIS_KEY, null), notes: Object.fromEntries(entries.filter(e => e.myView).map(e => [e.id, e.myView])), myQuestions: myQRef.current, viewed: viewedRef.current, scraps: Object.fromEntries(entries.filter(e => (e.scraps || []).length).map(e => [e.id, e.scraps])), lib: Object.fromEntries(entries.map(e => [e.id, libOverlay(e)]).filter(([, o]) => o)) },
      onAttempts: list => { if (!live) return; attemptsRef.current = list; setAttempts(list); },
      onAnalysis: an => { if (live) setAnalysisState(an); },
      onMyQuestions: list => { if (live) setMyQuestions(list); },
      onViewed: ids => { if (live) { viewedRef.current = ids; setViewed(ids); } },
      onLibrary: lib => {
        if (!live) return;
        const changed = {};
        Object.entries(lib).forEach(([id, d]) => { const j = JSON.stringify(d); if (libSeen.current[id] !== j) { libSeen.current[id] = j; changed[id] = d; } });
        if (!Object.keys(changed).length) return;
        const v = applyOverlays(entriesRef.current, changed);
        entriesRef.current = v; setEntries(v); saveJSON(ENTRIES_KEY, v);
      },
      onScraps: map => { if (live) setScraps(prev => { const next = { ...map }; Object.keys(scrapTimers.current).forEach(id => { if (prev && id in prev) next[id] = prev[id]; }); return next; }); },
      // Keep text still waiting to be written so a sync never rolls back what is being typed.
      onNotes: map => { if (live) setNotes(prev => { const next = { ...map }; Object.keys(noteTimers.current).forEach(id => { if (prev && id in prev) next[id] = prev[id]; }); return next; }); },
      onFail: () => {
        if (!live || !remote.current) return;
        remote.current = null; setRecordsRemote(false);
        saveJSON(ATTEMPTS_KEY, attemptsRef.current.slice(0, 200));
        saveJSON(MYQ_KEY, myQRef.current);
        saveJSON(VIEWED_KEY, viewedRef.current);
        const n = notesRef.current;
        const sc = scrapsRef.current;
        if (n || sc) save(list => list.map(e => ({ ...e, ...(n && e.id in n ? { myView: n[e.id] } : {}), ...(sc && e.id in sc ? { scraps: sc[e.id] } : {}) })));
        flash('Claude 계정에 저장할 수 없어 이 브라우저에 저장합니다');
      },
    }).then(r => { if (!live) { r && r.unsubscribe(); return; } conn = r; if (r) { remote.current = r; setRecordsRemote(true); } })
      .catch(() => {});
    return () => { live = false; conn && conn.unsubscribe(); remote.current = null; };
  }, [flash, save]);
  const saveAttempts = useCallback(fn => {
    const prev = attemptsRef.current, next = fn(prev).slice(0, 200);
    attemptsRef.current = next; setAttempts(next);
    const r = remote.current;
    if (!r) { saveJSON(ATTEMPTS_KEY, next); return; }
    const before = new Map(prev.map(a => [a.id, a]));
    next.forEach(a => { if (before.get(a.id) !== a) r.put(a); });
    const kept = new Set(next.map(a => a.id));
    prev.forEach(a => { if (!kept.has(a.id)) r.remove(a.id); });
  }, []);
  const openTopic = id => {
    setOpenId(id); track('topic', '주제 열람'); logRead(id);
    if (viewedRef.current.includes(id)) return;
    const ids = [...viewedRef.current, id]; viewedRef.current = ids; setViewed(ids);
    if (remote.current) remote.current.putViewed(ids); else saveJSON(VIEWED_KEY, ids);
  };
  const saveMyQuestions = list => { setMyQuestions(list); myQRef.current = list; if (remote.current) remote.current.putMyQuestions(list); else saveJSON(MYQ_KEY, list); };
  // Questions carried between the claude.ai page and the recording homepage join the list once.
  const mergeMyQuestions = qs => {
    const have = new Set(myQRef.current.map(x => x.q.trim()));
    const add = [...new Set(qs.map(s => (s || '').trim()))].filter(s => s && !have.has(s));
    if (!add.length) return 0;
    const now = Date.now();
    saveMyQuestions([...add.map((q, i) => ({ id: uid(), q, date: new Date(now - i).toISOString() })), ...myQRef.current]);
    return add.length;
  };
  // Records from the other side (answers and my questions) join this side's lists once.
  const importSync = payload => {
    if (!payload) return null;
    const list = (payload.attempts || []).filter(a => a && a.id);
    const before = new Map(attemptsRef.current.map(a => [a.id, a]));
    const added = list.filter(a => !before.has(a.id)).length;
    const updated = list.filter(a => before.has(a.id) && a.fb && !before.get(a.id).fb).length;
    if (list.length) saveAttempts(prev => mergeAttemptLists(prev, list));
    // Model answers written on the other side; answers already here are kept.
    const models = payload.models || {};
    if (Object.keys(models).length) save(prev => prev.map(e => (models[e.id] ? { ...e, models: { ...models[e.id], ...(e.models || {}) } } : e)));
    // Topics opened, notes and own library cards from a device that kept them in its browser.
    const seenNew = (payload.v || []).filter(id => !viewedRef.current.includes(id));
    if (seenNew.length) {
      const ids = [...viewedRef.current, ...seenNew]; viewedRef.current = ids; setViewed(ids);
      if (remote.current) remote.current.putViewed(ids); else saveJSON(VIEWED_KEY, ids);
    }
    let notesAdded = 0;
    Object.entries(payload.n || {}).forEach(([id, text]) => {
      const cur = remote.current ? (notesRef.current || {})[id] : (entriesRef.current.find(e => e.id === id) || {}).myView;
      if (text && !cur && entriesRef.current.some(e => e.id === id)) { onMyView(id, text); notesAdded++; }
    });
    if (payload.lib && Object.keys(payload.lib).length) save(prev => applyOverlays(prev, payload.lib));
    return { added, updated, questions: mergeMyQuestions(payload.mq || []), viewed: seenNew.length, notes: notesAdded };
  };
  // This side's records as one token, for the homepage link and the copy-back text.
  const [syncToken, setSyncToken] = useState('');
  useEffect(() => {
    let on = true;
    const attemptsOut = attempts.slice(0, 80).map(a => (a.context && a.context.length > 1500 ? { ...a, context: a.context.slice(0, 1500) } : a));
    const models = Object.fromEntries(entries.filter(e => e.models && Object.keys(e.models).length).map(e => [e.id, e.models]));
    encodeSync({ attempts: attemptsOut, mq: myQuestions.map(x => x.q), models }).then(t => { if (on) setSyncToken(t); }, () => {});
    return () => { on = false; };
  }, [attempts, myQuestions, entries]);
  // The claude.ai page opens the homepage with #carry=<records>&q=<current question>.
  useEffect(() => {
    const m = location.hash.match(/^#carry=([^&]+)(?:&q=(.*))?$/);
    if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    if (m[2]) setTQuestion(decodeURIComponent(m[2]));
    if (m[1].startsWith('TL')) { decodeSync(m[1]).then(importSync); return; }
    try {
      // Links made before records were carried held only the question list.
      const c = JSON.parse(decodeURIComponent(m[1]));
      mergeMyQuestions(c.mq || []);
      if (c.q) setTQuestion(c.q);
    } catch { /* malformed link */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Everything this browser keeps, as text to paste into the claude.ai page once (moving a device over).
  const deviceRecordsText = () => '[기록] ' + encodeSyncPlain({
    attempts: attemptsRef.current.slice(0, 200), mq: myQRef.current.map(x => x.q), v: viewedRef.current,
    n: Object.fromEntries(entriesRef.current.filter(e => e.myView).map(e => [e.id, e.myView])),
    lib: Object.fromEntries(entriesRef.current.map(e => [e.id, libOverlay(e)]).filter(([, o]) => o)),
  });
  const setAnalysis = an => { setAnalysisState(an); if (remote.current) remote.current.putAnalysis(an); else saveJSON(ANALYSIS_KEY, an); };
  const updateEntry = (id, patch) => save(list => list.map(e => (e.id === id ? { ...e, ...patch } : e)));
  // Say why a generator fell back to its template text.
  const onFallback = msg => flash(msg || '이 주제로 저장된 문제가 아직 없어요 · ' + (lastAiIssue() || 'Claude 답변을 받지 못했어요. 다시 눌러 주세요.'));

  // Timer tick: prep → answer (one beep) → overtime (three beeps) until the answer is ended.
  useEffect(() => {
    if (!timer.running) return;
    const commit = next => { timerRef.current = next; setTimer(next); };
    const id = setInterval(() => {
      const s = timerRef.current;
      if (!s.running) return;
      const left = s.endsAt - Date.now();
      // Past the answer time the clock keeps counting up (overtime) until the answer is ended.
      if (s.overtime) { const o = Math.floor(-left / 1000); if (o !== s.over) commit({ ...s, over: o }); return; }
      if (left > 0) { const r = Math.ceil(left / 1000); if (r !== s.remain) commit({ ...s, remain: r }); return; }
      if (s.phase === 'prep') { beep(acRef, 1); commit({ ...s, phase: 'answer', remain: s.ans, endsAt: s.endsAt + s.ans * 1000 }); }
      else { beep(acRef, 3); commit({ ...s, remain: 0, overtime: true, over: 0 }); }
    }, 100);
    return () => clearInterval(id);
  }, [timer.running]);

  const finishTimer = s => ({ ...s, phase: 'done', running: false, endsAt: 0, leftMs: 0, overtime: false, over: s.overtime ? Math.floor((Date.now() - s.endsAt) / 1000) : 0 });
  const idleTimer = s => ({ ...s, phase: 'idle', running: false, remain: s.prep || s.ans, endsAt: 0, leftMs: 0, overtime: false, over: 0 });
  // 스터디 라운지 연습 화면: a question carried over from the library or the question lists.
  const [studyQ, setStudyQ] = useState(() => loadJSON('lawgic:study-q', null));
  const study = (q, ctx) => {
    const v = { q: fixQuestion(q), ctx: ctx || '' }; setStudyQ(v); saveJSON('lawgic:study-q', v);
    setOpenId(null); nav('study');
  };
  const practice = (q, ctx) => {
    setTQuestion(fixQuestion(q)); setTContext(ctx || ''); setOpenId(null);
    setTimer(idleTimer);
    scroll('t');
  };

  const categories = useMemo(() => {
    const present = [...new Set(entries.map(e => e.category || '기타'))];
    return [...CAT_ORDER.filter(c => present.includes(c)), ...present.filter(c => !CAT_ORDER.includes(c))];
  }, [entries]);

  // One question per calendar day, picked deterministically from the library.
  const today = useMemo(() => {
    const d = new Date(), seed = d.getFullYear() * 1000 + d.getMonth() * 40 + d.getDate();
    const pool = entries.filter(e => (e.questions || []).length);
    if (!pool.length) return null;
    const e = pool[seed % pool.length];
    return { q: e.questions[seed % e.questions.length], cat: e.category + ' · ' + e.title };
  }, [entries]);

  const validId = id => (id && entries.some(e => e.id === id) ? id : entries[0] && entries[0].id) || '';
  const odBase = entries.find(e => e.id === openId) || null;
  const od = odBase && remote.current ? { ...odBase, myView: (notes && notes[odBase.id]) ?? odBase.myView ?? '', scraps: (scraps && scraps[odBase.id]) ?? odBase.scraps ?? [] } : odBase;
  const onScrapsChange = (id, items) => {
    const r = remote.current;
    if (!r) { updateEntry(id, { scraps: items }); return; }
    setScraps(m => ({ ...(m || {}), [id]: items }));
    clearTimeout(scrapTimers.current[id]);
    scrapTimers.current[id] = setTimeout(() => { delete scrapTimers.current[id]; r.putScraps(id, items); }, 800);
  };
  const onMyView = (id, text) => {
    const r = remote.current;
    if (!r) { updateEntry(id, { myView: text }); return; }
    setNotes(n => ({ ...(n || {}), [id]: text }));
    // One write per pause in typing.
    clearTimeout(noteTimers.current[id]);
    noteTimers.current[id] = setTimeout(() => { delete noteTimers.current[id]; r.putNote(id, text); }, 800);
  };

  async function restructureEntry(id, current) {
    const e = current || entries.find(x => x.id === id); if (!e) return false;
    const r = parseJSON(await ask(`다음 자료를 한국 대학/취업 면접 대비용 지식 카드로 재구성해줘. 반드시 JSON 객체만 출력:\n{"title":"주제명(짧게)","category":"${CAT_ORDER.join('|')} 중 하나","summary":"한 문장 요약","keywords":["3개"],"background":"배경 2~3문장","issues":["핵심 쟁점 3개, '-인가/-한가'로 끝낼 것"],"pro":["찬성·긍정 관점 2~3개"],"con":["반대·우려 관점 2~3개"],"questions":["예상 면접 질문 3개, '까?' 또는 '-시오.'로 끝낼 것"]}\n\n자료:\n${ctx(e)}`));
    if (!r || !r.summary) return false;
    updateEntry(id, { edited: true, title: r.title || e.title, category: r.category || e.category, summary: r.summary, keywords: r.keywords || [], background: r.background || '', issues: r.issues || [], pro: r.pro || [], con: r.con || [], questions: r.questions || [] });
    return true;
  }

  // A card added with just a keyword or title: Claude writes the whole card for it.
  async function fillEntry(e) {
    const r = parseJSON(await ask(`너는 한국 로스쿨 구술면접 대비 자료를 만드는 사람이다.\n${LAW_GUIDE}\n${QUESTION_CRAFT}\n아래 주제(키워드)에 대해 면접 대비용 지식 카드를 직접 써라. 사실은 실제로 있는 제도·사건·통계만 쓴다. 반드시 JSON 객체만 출력:\n{"title":"주제명(짧게, 원래 제목을 살린다)","category":"${CAT_ORDER.join('|')} 중 하나","summary":"쟁점이 드러나는 한 문장 요약","keywords":["3~4개"],"tags":["4~5개"],"background":"배경 3~4문장","issues":["핵심 쟁점 3개, '-인가/-한가'로 끝낼 것"],"motion":"찬반 토론 논제 한 문장","pro":["찬성 논거 3개"],"con":["반대 논거 3개"],"questions":["예상 면접 질문 3개, '~입니까?' 또는 '~하시오.'로 끝낼 것"]}\n\n주제: ${e.title}\n분류: ${e.category}\n키워드: ${(e.keywords || []).join(', ')}\n메모: ${(e.body || '').slice(0, 2000)}`));
    if (!r || !r.summary) return false;
    updateEntry(e.id, { title: r.title || e.title, category: CAT_ORDER.includes(r.category) ? r.category : e.category, summary: r.summary, keywords: r.keywords || e.keywords || [], tags: r.tags || [], background: r.background || '', issues: r.issues || [], motion: r.motion || '', pro: r.pro || [], con: r.con || [], questions: r.questions || [] });
    return true;
  }
  // Own cards still without content are filled once each when Claude is available.
  const filling = useRef(new Set());
  useEffect(() => {
    if (!aiOn) return;
    const todo = entries.filter(e => !SEED_IDS.has(e.id) && !(e.background || '').trim() && !(e.questions || []).length && !filling.current.has(e.id)).slice(0, 3);
    if (!todo.length) return;
    todo.forEach(e => filling.current.add(e.id));
    (async () => { for (const e of todo) if (await fillEntry(e)) flash(`‘${e.title}’ 내용을 채웠어요`); })();
  }, [aiOn, entries]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleFiles(files) {
    const list = [...files]; if (!list.length) return;
    setUploading(list.length);
    const added = [];
    for (const f of list) {
      const text = await f.text(), base = f.name.replace(/\.[^.]+$/, '');
      if (/\.json$/i.test(f.name)) {
        const j = parseJSON(text); const arr = Array.isArray(j) ? j : (j ? [j] : []);
        arr.forEach(o => added.push({ id: uid(), category: o.category || '업로드', title: o.title || base, summary: o.summary || '', keywords: o.keywords || [], background: o.background || '', issues: o.issues || [], pro: o.pro || [], con: o.con || [], questions: o.questions || [], body: o.body || '', myView: o.myView || '', source: f.name, _raw: !o.summary }));
        continue;
      }
      // Markdown split on '# 제목' headings → one entry per section.
      const parts = text.split(/\n(?=#\s)/).map(s => s.trim()).filter(Boolean);
      const chunks = parts.length > 1 || /^#\s/.test(text.trim()) ? parts : [text.trim()];
      chunks.forEach(c => {
        let title = base, body = c;
        if (/^#\s/.test(c)) { const nl = c.indexOf('\n'); title = (nl < 0 ? c : c.slice(0, nl)).replace(/^#\s*/, '').trim(); body = nl < 0 ? '' : c.slice(nl + 1).trim(); }
        added.push({ id: uid(), category: '업로드', title, summary: body.replace(/\s+/g, ' ').slice(0, 120), keywords: [], body, myView: '', source: f.name, _raw: true });
      });
    }
    save(prev => [...added.map(({ _raw, ...a }) => a), ...prev]);
    setForm(null); setCatState('전체'); setPageState(0);
    const ai = hasApiKey();
    flash(`${added.length}개 항목을 추가했습니다${ai ? ' · AI 재구성 중…' : ''}`);
    scroll('lib');
    if (ai) {
      for (const a of added.filter(x => x._raw).slice(0, 10)) await restructureEntry(a.id, a);
      flash('재구성 완료');
    }
    setUploading(0);
  }

  const saveForm = () => {
    const f = form;
    if (!f.title.trim()) { flash('제목을 입력하세요'); return; }
    const kw = f.keywords.split(',').map(x => x.trim()).filter(Boolean);
    const patch = { title: f.title.trim(), category: f.category.trim() || '기타', summary: f.summary.trim() || f.body.replace(/\s+/g, ' ').slice(0, 120), keywords: kw, body: f.body };
    if (f.id) updateEntry(f.id, { ...patch, edited: true }); else save(prev => [{ id: uid(), myView: '', ...patch }, ...prev]);
    setForm(null); flash(f.id || patch.summary || !hasApiKey() ? '저장했습니다' : '저장했습니다 · Claude가 내용을 채우는 중…');
  };


  // Phone back swipe: closes the open panel first, then steps back through the pages visited.
  useSwipeBack(() => {
    if (layers.current.length || depth.current > 0) return history.back();
    if (form) return setForm(null);
    if (settingsOpen) return setSettingsOpen(false);
    if (openId) return setOpenId(null);
    if (route.section !== 'home') { history.replaceState(null, '', location.pathname + location.search + '#/'); setRoute({ section: 'home', tab: 'questions' }); window.scrollTo(0, 0); }
  });
  const show = (sec, tab) => route.section === sec && (!tab || sec === 'mock' || route.tab === tab);
  const STEPS = [['questions', '예상 질문'], ['passage', '제시문'], ['practice', '타이머'], ['answer', '답변 기록'], ['records', '내 기록']];
  const panel = key => ({ ref: panelRefs[key], 'data-panel': key, className: 'mock-panel' + (activePanel === key ? ' active' : '') });
  return (
    <div className={'page routed sec-' + route.section + (route.section === 'home' ? ' is-home' : route.section === 'schools' ? ' th-dark' : ' th-light')}>
      <Header section={route.section} tab={route.tab} onNav={(k, t) => nav(k, t)} onSettings={() => setSettingsOpen(true)}
        categories={categories} onCategory={c => { setCatState(c); setPageState(0); nav('library'); }} />
      <main className="main">
      <div hidden={!show('home')}>
        <Home
          entries={entries}
          onLibrary={() => nav('library')}
          onCategory={c => { setCatState(c); setPageState(0); nav('library'); }}
          onMock={tab => nav('mock', tab)}
          onSchools={() => nav('schools')}
          onSearch={v => { setSearchState(v); setCatState('전체'); setPageState(0); nav('library'); }}
          onOpenTopic={openTopic}
        />
      </div>
      <div hidden={!show('library')}>
      <Library
        ref={refs.lib} entries={entries} categories={categories}
        cat={cat} setCat={c => { setCatState(c); setPageState(0); }}
        search={search} setSearch={v => { setSearchState(v); setPageState(0); }}
        page={page} setPage={p => { setPageState(p); scrollToEl(refs.lib.current); }}
        onOpen={openTopic} viewed={viewed} onNew={() => setForm(EMPTY_FORM)}
      />
      </div>
      <div hidden={!show('study')}>
        <StudyRoom active={route.section === 'study'} question={studyQ && studyQ.q} context={studyQ && studyQ.ctx}
          entry={studyQ ? entries.find(e => (e.questions || []).includes(studyQ.q)) : null}
          attempts={attempts} saveAttempts={saveAttempts} flash={flash}
          onBack={() => (depth.current > 0 ? history.back() : nav('mock', 'questions'))} onRecords={() => nav('progress')} />
      </div>
      <div hidden={!show('progress')}>
        {route.section === 'progress' && <Progress attempts={attempts} viewed={viewed} onRecords={() => nav('mock', 'records')} onLibrary={() => nav('library')} onStudy={() => nav('mock', 'questions')} />}
      </div>
      <div hidden={!show('community')}>
        {route.section === 'community' && <Community board={route.tab} onBoard={b => nav('community', b)} />}
      </div>
      <div hidden={!show('schools')}>
        {route.section === 'schools' && route.tab === 'list' && <SchoolList onPick={id => nav('schools', id)} />}
        {route.section === 'schools' && route.tab === 'cnu' && <CnuRoom onBack={() => nav('schools')} />}
        {route.section === 'schools' && FORMATS[route.tab] && <IndivRoom key={route.tab} school={route.tab} onBack={() => nav('schools')} />}
      </div>
      <div hidden={!show('mock')} className="mock-stack">
      <div {...panel('questions')}>
      <Questions ref={refs.q} entries={entries} topicId={validId(qTopic)} setTopicId={setQTopic} qList={qList} setQList={setQList} myQuestions={myQuestions} saveMyQuestions={saveMyQuestions} onPractice={study} onFallback={onFallback} />
      </div>
      <div {...panel('passage')}>
      <Passage ref={refs.p} entries={entries} topicId={validId(pTopic)} setTopicId={setPTopic} onPractice={study} onFallback={onFallback} flash={flash} />
      </div>
      <div {...panel('practice')}>
      <Timer
        ref={refs.t} timer={timer} question={tQuestion} setQuestion={setTQuestion}
        onRandom={() => { const all = entries.flatMap(e => e.questions || []).concat(qList.map(x => x.q), myQuestions.map(x => x.q)); if (all.length) practice(all[Math.floor(Math.random() * all.length)]); }}
        onStart={() => setTimer(s => {
          if (s.overtime) return finishTimer(s);
          if (s.phase === 'idle' || s.phase === 'done') { const p = s.prep > 0 ? 'prep' : 'answer', total = p === 'prep' ? s.prep : s.ans; return { ...s, phase: p, remain: total, running: true, endsAt: Date.now() + total * 1000, leftMs: 0, overtime: false, over: 0 }; }
          return s.running ? { ...s, running: false, leftMs: Math.max(0, s.endsAt - Date.now()), endsAt: 0 } : { ...s, running: true, endsAt: Date.now() + s.leftMs };
        })}
        onSkip={() => setTimer(s => ({ ...s, phase: 'answer', remain: s.ans, running: true, endsAt: Date.now() + s.ans * 1000, leftMs: 0, overtime: false, over: 0 }))}
        onReset={() => setTimer(idleTimer)}
        setPrep={v => setTimer(s => ({ ...s, prep: v, remain: s.phase === 'idle' ? (v || s.ans) : s.remain }))}
        setAns={v => setTimer(s => ({ ...s, ans: v, remain: s.phase === 'idle' && !s.prep ? v : s.remain }))}
      />
      </div>
      <div {...panel('answer')}>
      <Record
        ref={refs.r} timer={timer} question={tQuestion} setQuestion={setTQuestion} context={tContext} entries={entries} attempts={attempts} saveAttempts={saveAttempts}
        onFinish={() => setTimer(finishTimer)}
        onPractice={practice} flash={flash} myQuestions={myQuestions} syncToken={syncToken}
        onCarryQuestions={qs => { const n = mergeMyQuestions(qs); if (n) flash(`홈페이지에서 입력한 질문 ${n}개를 질문 목록에 보관했어요`); }}
        onImport={importSync}
      />
      </div>
      <div {...panel('records')}>
      <MyPage ref={refs.m} attempts={attempts} saveAttempts={saveAttempts} analysis={analysis} setAnalysis={setAnalysis} savedToClaude={recordsRemote} onOpenBook={() => setBookOpen(true)} myQuestions={myQuestions} onImport={importSync}
        bookCount={new Set([...myQuestions.map(x => x.q.trim()), ...attempts.filter(a => a.q && a.q !== '(질문 없음)').map(a => a.q.trim())]).size} onPractice={study} flash={flash} />
      </div>
      <nav className="step-dots" aria-label="모의면접 단계">
        {STEPS.map(([k, l], i) => (
          <button key={k} className={'step-dot' + (activePanel === k ? ' on' : '')} onClick={() => goPanel(k, true)} aria-label={l}>
            <span className="step-dot-label">{String(i + 1).padStart(2, '0')} {l}</span><span className="step-dot-mark" />
          </button>
        ))}
      </nav>
      </div>
      </main>
      <Footer aiOn={aiOn} onSettings={() => setSettingsOpen(true)} />
      <MiniTimer key={route.section + route.tab} timer={timer} timerRef={refs.t} onClick={() => scroll('t')} />
      <TabBar section={route.section} tab={route.tab} onNav={(k, t) => nav(k, t)} />

      {od && (
        <DetailPanel
          entry={od} restructuring={restructuring}
          onClose={() => setOpenId(null)}
          onRestructure={async () => {
            if (restructuring) return;
            if (!hasApiKey()) { flash('AI 재구성은 맨 아래 ‘AI 설정’에서 키를 연결해야 쓸 수 있어요'); return; }
            setRestructuring(true); const ok = await restructureEntry(od.id); setRestructuring(false);
            flash(ok ? '재구성했습니다' : '재구성에 실패했습니다');
          }}
          onEdit={() => setForm({ id: od.id, title: od.title, category: od.category, summary: od.summary || '', keywords: (od.keywords || []).join(', '), body: od.body || '' })}
          onDelete={() => { save(prev => prev.filter(e => e.id !== od.id)); setOpenId(null); flash('삭제했습니다'); }}
          onPractice={study}
          onMyView={v => onMyView(od.id, v)}
          onScraps={items => onScrapsChange(od.id, items)}
          onSaveModel={(q, t) => updateEntry(od.id, { models: { ...(odBase.models || {}), [q]: t } })}
          onToQuestions={() => { setQTopic(od.id); setOpenId(null); scroll('q'); }}
          onToPassage={() => { setPTopic(od.id); setOpenId(null); scroll('p'); }}
        />
      )}
      {form && <EntryForm form={form} setForm={setForm} uploading={uploading} onClose={() => setForm(null)} onSave={saveForm} onFiles={handleFiles} />}
      {settingsOpen && <Settings recordsText={deviceRecordsText} onClose={() => setSettingsOpen(false)} onSaved={msg => { setAiOn(hasApiKey()); setSettingsOpen(false); flash(msg); }} />}
      {bookOpen && <QuestionBook myQuestions={myQuestions} attempts={attempts} onClose={() => setBookOpen(false)} onPractice={(q, c) => { setBookOpen(false); study(q, c); }} />}
      <Toast text={toast} />
      {intro && <Intro onSkip={() => setIntro(false)} />}
    </div>
  );
}
