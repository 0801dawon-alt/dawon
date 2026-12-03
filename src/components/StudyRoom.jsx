import { useEffect, useMemo, useRef, useState } from 'react';
import { bankModel } from '../lib/bank.js';
import { evaluate, FALLBACK_FOLLOWUPS } from './Record.jsx';
import { STEPS, putAudio, stepsOf, structOf } from '../lib/progress.js';

const DRAFT_KEY = 'lawgic:study-draft';
const LIMITS = [60, 120, 180];
const mmss = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const hash = s => [...(s || '')].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

// 스터디 라운지 연습 화면: one question, the microphone opens on arrival, the answer saves itself.
export default function StudyRoom({ active, question, context, entry, attempts, saveAttempts, onBack, onRecords, flash }) {
  const [mode, setMode] = useState('ask'); // ask → rec | text → done
  const [limit, setLimit] = useState(120);
  const [elapsed, setElapsed] = useState(0);
  const [text, setText] = useState('');
  const [levels, setLevels] = useState(() => Array(18).fill(0.15));
  const [srOk, setSrOk] = useState(true);
  const [audioUrl, setAudioUrl] = useState('');
  const [attId, setAttId] = useState('');
  const [saved, setSaved] = useState(false);
  const [fbBusy, setFbBusy] = useState(false);
  const [model, setModel] = useState(null);
  const [showModel, setShowModel] = useState(false);
  const r = useRef({});
  const saveRef = useRef(null);
  const live = useRef({}); live.current = { text, elapsed, limit, question, context };

  const att = attempts.find(a => a.id === attId);
  const steps = stepsOf(text);
  const follow = FALLBACK_FOLLOWUPS[hash(question) % FALLBACK_FOLLOWUPS.length];
  const recent = attempts.filter(a => (a.text || '').trim()).slice(0, 10);
  const rates = STEPS.map((_, i) => (recent.length ? Math.round(recent.filter(a => structOf(a)[i]).length / recent.length * 100) : 0));
  const weakest = recent.length ? STEPS[rates.indexOf(Math.min(...rates))][0] : '';

  const cleanup = () => {
    const x = r.current; x.on = false;
    cancelAnimationFrame(x.raf); clearInterval(x.tick); clearInterval(x.auto);
    try { x.sr && x.sr.stop(); } catch { /* not running */ }
    try { x.mr && x.mr.state !== 'inactive' && x.mr.stop(); } catch { /* not running */ }
    try { x.ac && x.ac.close(); } catch { /* closed */ }
  };

  const start = async () => {
    cleanup(); r.current = {};
    setText(''); setElapsed(0); setAudioUrl(''); setAttId(''); setSaved(false); setMode('ask');
    const x = r.current;
    try {
      x.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch { setMode('text'); x.t0 = Date.now(); x.tick = setInterval(() => setElapsed((Date.now() - x.t0) / 1000), 250); return; }
    x.on = true; x.t0 = Date.now(); x.final = ''; x.chunks = [];
    x.mr = new MediaRecorder(x.stream);
    x.mr.ondataavailable = e => e.data.size && x.chunks.push(e.data);
    x.mr.onstop = () => { x.blob = new Blob(x.chunks, { type: x.mr.mimeType || 'audio/webm' }); setAudioUrl(URL.createObjectURL(x.blob)); x.stream.getTracks().forEach(t => t.stop()); if (x.saveId) putAudio(x.saveId, x.blob); };
    x.mr.start(1000);
    // Sound level bars.
    try {
      x.ac = new (window.AudioContext || window.webkitAudioContext)();
      const an = x.ac.createAnalyser(); an.fftSize = 64; x.ac.createMediaStreamSource(x.stream).connect(an);
      const buf = new Uint8Array(an.frequencyBinCount); let last = 0;
      const frame = t => { x.raf = requestAnimationFrame(frame); if (t - last < 90) return; last = t; an.getByteFrequencyData(buf); setLevels(Array.from({ length: 18 }, (_, i) => Math.max(0.12, buf[i + 2] / 255))); };
      x.raf = requestAnimationFrame(frame);
    } catch { /* no level meter */ }
    // Live transcript where the browser offers it (Chrome, Edge).
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    setSrOk(!!SR);
    if (SR) {
      const sr = x.sr = new SR(); sr.lang = 'ko-KR'; sr.continuous = true; sr.interimResults = true;
      sr.onresult = ev => { let interim = ''; for (let i = ev.resultIndex; i < ev.results.length; i++) { const t = ev.results[i][0].transcript; if (ev.results[i].isFinal) x.final += t.trim() + ' '; else interim += t; } setText(x.final + interim); };
      sr.onend = () => { if (x.on) { try { sr.start(); } catch { /* already started */ } } };
      try { sr.start(); } catch { /* already started */ }
    }
    x.tick = setInterval(() => setElapsed((Date.now() - x.t0) / 1000), 250);
    // Draft saved every few seconds, so a closed tab loses nothing.
    x.auto = setInterval(() => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ q: live.current.question, text: live.current.text, at: Date.now() })); } catch { /* storage full */ } }, 3000);
    setMode('rec');
  };

  const finish = () => {
    const x = r.current, dur = Math.round((Date.now() - (x.t0 || Date.now())) / 1000);
    x.on = false; clearInterval(x.tick); clearInterval(x.auto); cancelAnimationFrame(x.raf);
    try { x.sr && x.sr.stop(); } catch { /* not running */ }
    setTimeout(() => {
      const { text: t, limit: lim, question: q, context: c } = live.current;
      const at = { id: 'a' + Date.now(), date: new Date().toISOString(), q: q || '(질문 없음)', text: (t || '').trim(), dur, limit: lim, context: c || '', fb: null, struct: stepsOf(t), source: 'study' };
      x.saveId = at.id;
      try { x.mr && x.mr.state !== 'inactive' ? x.mr.stop() : x.blob && putAudio(at.id, x.blob); } catch { /* not running */ }
      try { x.ac && x.ac.close(); } catch { /* closed */ }
      saveAttempts(list => [at, ...list]); setAttId(at.id); setMode('done');
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* storage unavailable */ }
      setTimeout(() => saveRef.current && saveRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250);
    }, 600);
  };

  // A new question (or arriving on the page) asks for the microphone and starts at once.
  useEffect(() => { if (active && question) start(); return () => { if (!active) cleanup(); }; }, [active, question]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => cleanup(), []);
  // Time is up: the answer ends as it would in the room.
  useEffect(() => { if ((mode === 'rec' || mode === 'text') && elapsed >= limit) finish(); }, [elapsed, limit, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setModel(null); setShowModel(false); }, [question]);

  const openModel = async () => { setShowModel(v => !v); if (model === null) setModel((await bankModel(question).catch(() => '')) || ''); };

  const saveAnswer = async () => {
    if (!att) return;
    const t = text.trim();
    if (!t) { flash('답변 내용을 적어 주세요'); return; }
    const upd = { ...att, text: t, struct: stepsOf(t), saved: true };
    saveAttempts(list => list.map(a => (a.id === att.id ? upd : a)));
    setSaved(true); setFbBusy(true);
    try {
      const fb = await evaluate(upd, t, entry, attempts.filter(a => a.id !== att.id));
      saveAttempts(list => list.map(a => (a.id === att.id ? { ...a, fb } : a)));
    } catch { /* feedback can be asked again from 내 기록 */ }
    setFbBusy(false);
  };

  const rem = Math.max(0, limit - elapsed);
  const fb = att && att.fb;
  const stepChips = list => STEPS.map(([k], i) => <span key={k} className={'st-step' + (list[i] ? ' on' : '')}>{k}{list[i] ? ' ✓' : ''}</span>);
  const from = useMemo(() => (entry ? `지식서가에서 가져온 질문 · ${entry.title}` : '스터디 라운지 연습'), [entry]);

  if (!question) return (
    <section className="st-page"><div className="st-empty"><h2>연습할 질문을 먼저 골라 주세요</h2><p>지식서가의 주제나 스터디 라운지의 예상질문에서 ‘연습’을 누르면 이 화면으로 와요.</p><button className="st-btn dark" onClick={onBack}>질문 고르러 가기</button></div></section>
  );

  return (
    <div className="st-wrap">
      <section className="st-page">
        <div className="st-top">
          <button className="st-back" onClick={onBack}>← 돌아가기</button>
          <span>{from}</span>
          <span className="st-limits">{LIMITS.map(s => <button key={s} className={limit === s ? 'on' : ''} disabled={mode === 'rec'} onClick={() => setLimit(s)}>{s / 60}분</button>)}</span>
        </div>
        <div className="st-grid">
          <div className="st-main">
            <div className="st-card st-q">
              <span className="st-k">{context ? '제시문 문항' : '예상질문'} · 답변 {limit / 60}분</span>
              <p>{question}</p>
              {context && <details className="st-ctx"><summary>제시문 보기</summary><div>{context}</div></details>}
            </div>
            <div className="st-card st-rec">
              <div className="st-rec-head">
                <span className={'st-state ' + mode}>{mode === 'ask' ? '마이크 허용을 기다리는 중' : mode === 'rec' ? '답변 중 · 녹음 중' : mode === 'text' ? '글로 답하는 중' : '답변 끝 · 자동 저장됨'}</span>
                <span className="st-time">{mmss(mode === 'done' ? (att ? att.dur : elapsed) : elapsed)}<small> / {mmss(limit)}</small></span>
              </div>
              <div className="st-wave" aria-hidden="true">{levels.map((v, i) => <span key={i} style={{ height: `${Math.round((mode === 'rec' ? v : 0.12) * 100)}%` }} />)}</div>
              <div className="st-rec-foot">
                {mode === 'ask' && <span>브라우저 위쪽에 뜬 창에서 마이크를 허용하면 바로 녹음이 시작돼요</span>}
                {mode === 'rec' && <span>{srOk ? '말하는 내용이 아래에 바로 글로 적혀요' : '이 브라우저는 실시간 글 변환을 지원하지 않아요(크롬 권장). 녹음은 저장되고, 아래에 직접 적을 수 있어요'} · 남은 시간 {mmss(rem)}</span>}
                {mode === 'text' && <span>마이크를 쓸 수 없어 글로 답해요 · 남은 시간 {mmss(rem)}</span>}
                {mode === 'done' && <span>답변이 내 기록에 자동 저장됐어요. 아래로 내려 확인하고 저장해 주세요</span>}
                <span className="st-actions">
                  {(mode === 'rec' || mode === 'text') && <button className="st-btn dark" onClick={finish}>답변 끝내기</button>}
                  {mode === 'done' && <button className="st-btn" onClick={start}>다시 답하기</button>}
                  {mode === 'ask' && <button className="st-btn" onClick={() => { cleanup(); setMode('text'); r.current = { t0: Date.now() }; r.current.tick = setInterval(() => setElapsed((Date.now() - r.current.t0) / 1000), 250); }}>녹음 없이 글로 답하기</button>}
                </span>
              </div>
            </div>
            <div className="st-card st-said">
              <span className="st-k">말한 내용</span>
              {mode === 'text'
                ? <textarea value={text} onChange={e => setText(e.target.value)} placeholder="입장 → 근거 → 반론 인정 → 대안 순서로 적어 보세요" />
                : <div className="st-said-text">{text || <em>답변을 시작하면 여기에 적혀요</em>}</div>}
            </div>
            <div className="st-structure"><span className="st-k">구조 점검</span>{stepChips(steps)}</div>
          </div>
          <aside className="st-side">
            <div className="st-card">
              <span className="st-k">다음 꼬리질문</span>
              <p className="st-follow">{follow}</p>
            </div>
            <div className="st-card st-model">
              <button className="st-model-head" onClick={openModel}><span>모범답안과 비교하기</span><span>{showModel ? '접기 ▴' : '펼치기 ▾'}</span></button>
              {showModel && <div className="st-model-body">{model === null ? '불러오는 중…' : model || '이 질문에는 아직 모범답안이 없어요'}</div>}
            </div>
            <div className="st-card">
              <span className="st-k">내 연습 기록 · 최근 {recent.length}개 답변</span>
              <div className="st-rates">{STEPS.map(([k], i) => <div key={k}><span>{k}</span><i><b style={{ width: rates[i] + '%' }} /></i><em>{rates[i]}%</em></div>)}</div>
              {weakest && <span className="st-weak">자주 빠지는 단계 · <b>{weakest}</b></span>}
              <button className="st-link" onClick={onRecords}>나의 연습 현황 보기 →</button>
            </div>
            <div className="st-card st-soon"><span className="st-k">함께 연습하기</span><span>스터디원과 묻고 답하는 온라인 스터디 · 곧 열려요</span></div>
          </aside>
        </div>
      </section>

      <section className="st-page st-save" ref={saveRef}>
        <div className="st-save-in">
          <h2>내 답변 저장하기</h2>
          <p className="st-note">
            답변은 말하는 동안 자동으로 저장되고 있어요. 확인하고 ‘내 답변 저장하기’를 누르면 점수와 피드백이 붙어 <b>나의 연습 현황</b>에 쌓여요.
            <br />곧 답변 공유가 열리면, 저장한 답변은 공개에 동의한 경우 <b>다른 면접자에게도 보이고</b>, 나도 <b>다른 면접자의 답변</b>을 볼 수 있게 돼요. 같은 질문에 서로 다른 설계도를 비교해 보세요.
          </p>
          {mode !== 'done' && !att
            ? <div className="st-card st-wait">답변을 마치면 여기에서 확인하고 저장할 수 있어요</div>
            : (
              <div className="st-save-grid">
                <div className="st-card">
                  <span className="st-k">{question}</span>
                  <textarea className="st-final" value={text} onChange={e => setText(e.target.value)} />
                  {audioUrl && <audio controls src={audioUrl} className="st-audio" />}
                </div>
                <div className="st-card st-result">
                  <span className="st-k">구조 점검</span>
                  <div className="st-structure">{stepChips(stepsOf(text))}</div>
                  <span className="st-k">답변 시간 {att ? mmss(att.dur) : ''} / {mmss(limit)}</span>
                  {fb && fb.total != null && <div className="st-score"><b>{fb.total}</b>점 <span>{fb.summary}</span></div>}
                  {fbBusy && <span className="st-k">피드백을 만드는 중…</span>}
                  <div className="st-actions">
                    <button className="st-btn dark" onClick={saveAnswer} disabled={saved && !fbBusy && !!fb}>{saved ? '저장했어요' : '내 답변 저장하기'}</button>
                    <button className="st-btn" onClick={() => { window.scrollTo({ top: 0, behavior: 'smooth' }); start(); }}>다시 답하기</button>
                  </div>
                </div>
              </div>
            )}
        </div>
      </section>
    </div>
  );
}
