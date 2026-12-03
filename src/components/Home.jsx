import { useEffect, useState } from 'react';
import { loadBank } from '../lib/bank.js';
import { READY } from '../data/schools/list.js';

// Background: a dark field with two lit shapes meeting along an S-curve; the light sits in the far corners.
function HomeLight() {
  return (
    <svg className="lg-light" viewBox="0 0 1200 760" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <filter id="lgB1" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="48" /></filter>
        <filter id="lgB2" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9" /></filter>
        <linearGradient id="lgW1" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#2A241F" /><stop offset="0.5" stopColor="#4A4036" /><stop offset="0.8" stopColor="#7A6B5A" /><stop offset="1" stopColor="#B8A88F" /></linearGradient>
        <linearGradient id="lgW2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1E1A17" /><stop offset="0.5" stopColor="#433A31" /><stop offset="0.8" stopColor="#706252" /><stop offset="1" stopColor="#AA9A80" /></linearGradient>
      </defs>
      <path d="M-40 -40 H820 C 760 210 650 320 520 360 C 380 400 160 400 -40 470 Z" fill="url(#lgW1)" filter="url(#lgB1)" opacity="0.85" />
      <path d="M1240 800 H300 C 400 560 560 450 700 410 C 860 365 1040 330 1240 250 Z" fill="url(#lgW2)" filter="url(#lgB1)" opacity="0.8" />
      <path d="M150 395 C 330 385 430 380 540 358 C 640 338 700 300 820 300" fill="none" stroke="#F2DDB6" strokeWidth="3" filter="url(#lgB2)" opacity="0.3" />
    </svg>
  );
}

// First screen: the title, a search box, the three steps, and the three rooms.
// Timely topics for '오늘의 주제' (issues in the news this year); the first draw of the day is fixed by date.
const TIMELY = ['s3', 't95', 's8', 's2', 't2', 's5', 's1', 's13', 't94', 's4', 't129', 's6'];

export default function Home({ entries, onLibrary, onMock, onSchools, onSearch, onOpenTopic }) {
  const [counts, setCounts] = useState(null);
  const [q, setQ] = useState('');
  const pool = TIMELY.map(id => entries.find(e => e.id === id)).filter(Boolean);
  const d = new Date();
  const [pick, setPick] = useState(() => (d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate()) % Math.max(1, pool.length));
  const topic = pool[pick % Math.max(1, pool.length)];
  const draw = () => setPick(i => (pool.length > 1 ? (i + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length : i));
  useEffect(() => {
    let on = true;
    loadBank().then(b => {
      if (!on) return;
      const qs = new Set(entries.flatMap(e => e.questions || []).map(x => x.replace(/\s+/g, '')));
      b.qs.forEach(x => qs.add(x.q.replace(/\s+/g, '')));
      setCounts({ q: qs.size, p: b.ps.length });
    }, () => {});
    return () => { on = false; };
  }, [entries]);
  const fmt = n => n.toLocaleString('ko-KR');
  const schools = Object.keys(READY).length;
  const submit = e => { e.preventDefault(); onSearch(q.trim()); };
  const rooms = [
    { k: 'LIBRARY', name: '지식서가', lines: [`${fmt(entries.length)}개 주제`, '쟁점 · 배경 · 예상질문'], link: '서가 둘러보기', go: onLibrary },
    { k: 'STUDY LOUNGE', name: '스터디 라운지', lines: [counts ? `예상질문 ${fmt(counts.q)} · 제시문 ${fmt(counts.p)}세트` : '예상질문 · 제시문', '답변을 구조화하는 1인 면접 스터디'], link: '연습 시작하기', go: () => onMock('questions') },
    { k: 'INTERVIEW', name: '면접 시뮬레이션', lines: [`학교별 면접실 ${schools}곳`, '실제 면접 형식 그대로'], link: '면접실 입장하기', go: onSchools },
  ];
  const steps = [['01', '배경지식 · 쟁점 파악', onLibrary], ['02', '입장 정리 · 답변하기', () => onMock('questions')], ['03', '모의면접', onSchools]];
  return (
    <section className="lg-home">
      <HomeLight />
      <div className="lg-grain" aria-hidden="true" />
      <div className="lg-inner">
        <div className="lg-title">
          <span className="lg-kicker">로스쿨 면접 시뮬레이션</span>
          <h1>면접의 로직</h1>
          <p>모든 답변에는 설계도가 있다</p>
        </div>

        <form className="lg-search lg-glass" onSubmit={submit} role="search">
          <label className="lg-field">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="오늘은 무엇을 연습할까요? 주제·키워드 검색" aria-label="주제·키워드 검색" />
            <button type="submit" className="lg-go">검색</button>
          </label>
        </form>

        <div className="lg-steps lg-glass">
          <div className="lg-track">
            {steps.map(([n, l, go], i) => (
              <button key={n} className={'lg-pill p' + i} onClick={go}><span>{n}</span>{l}</button>
            ))}
          </div>
        </div>

        <div className="lg-rooms">
          {rooms.map((r, i) => (
            <button key={r.k} className={'lg-room lg-glass r' + i} onClick={r.go}>
              <span className="lg-room-k">{r.k}</span>
              <span className="lg-room-name">{r.name}</span>
              <span className="lg-room-lines">{r.lines.map(l => <span key={l}>{l}</span>)}</span>
              <span className="lg-room-link">{r.link} →</span>
            </button>
          ))}
        </div>

        <div className="lg-cta">
          <button className="lg-secondary" onClick={draw}>오늘의 주제 뽑기</button>
        </div>
        {topic && (
          <button className="lg-today" onClick={() => onOpenTopic(topic.id)}>
            <b>오늘의 주제</b> {topic.title} <span>· {topic.category}</span> <em>읽어 보기 →</em>
          </button>
        )}
      </div>
    </section>
  );
}
