import { useState } from 'react';
import { GOAL_DEFS, TIERS, badges, days, loadGoals, saveGoals, structOf, tierOf, weekFull, STEPS } from '../lib/progress.js';

const WD = ['일', '월', '화', '수', '목', '금', '토'];

// 나의 연습 현황: goals I set, the days I met them, badges, and the member tier they add up to.
export default function Progress({ attempts, viewed, onRecords, onLibrary, onStudy }) {
  const [goals, setGoals] = useState(loadGoals);
  const [edit, setEdit] = useState(false);
  const set = (k, v) => { const g = { ...goals, [k]: v }; setGoals(g); saveGoals(g); };
  const week = days(attempts, goals, 7), today = week[week.length - 1];
  const full = weekFull(attempts);
  const bs = badges(attempts, viewed, goals), got = bs.filter(b => b.got).length;
  const tier = tierOf(got), next = TIERS.find(t => t.min > got);
  const answered = attempts.filter(a => (a.text || '').trim());
  const rates = STEPS.map((_, i) => (answered.length ? Math.round(answered.slice(0, 20).filter(a => structOf(a)[i]).length / Math.min(20, answered.length) * 100) : 0));
  const now = { read: today.read, answer: today.answer, full };
  return (
    <section className="pg-page">
      <div className="pg-head">
        <div>
          <h1>나의 연습 현황</h1>
          <p>목표를 정하고 채우면 배지가 빛나요. 배지가 쌓이면 등급이 올라가요.</p>
        </div>
        <div className="pg-tabs"><button className="on">연습 현황</button><button onClick={onRecords}>답변 기록</button></div>
      </div>
      <div className="pg-grid">
        <div className="pg-card pg-goals">
          <div className="pg-card-head"><b>오늘의 목표</b><button className="pg-link" onClick={() => setEdit(e => !e)}>{edit ? '완료' : '목표 바꾸기'}</button></div>
          {GOAL_DEFS.map(g => {
            const v = goals[g.k], n = now[g.k], ok = n >= v;
            return (
              <div key={g.k} className={'pg-goal' + (ok ? ' ok' : '')}>
                <div className="pg-goal-top">
                  <span>{g.per} {g.label} <b>{v}{g.unit}</b></span>
                  {edit
                    ? <span className="pg-step"><button onClick={() => set(g.k, Math.max(g.min, v - 1))} aria-label="줄이기">−</button>{v}<button onClick={() => set(g.k, Math.min(g.max, v + 1))} aria-label="늘리기">+</button></span>
                    : <span className="pg-n">{Math.min(n, v)} / {v}{ok ? ' ✓' : ''}</span>}
                </div>
                <i><b style={{ width: Math.min(100, Math.round(n / v * 100)) + '%' }} /></i>
              </div>
            );
          })}
          <div className="pg-go"><button className="pg-btn" onClick={onLibrary}>주제 읽으러 가기</button><button className="pg-btn dark" onClick={onStudy}>예상질문 답하기</button></div>
        </div>

        <div className="pg-card pg-week">
          <div className="pg-card-head"><b>이번 주</b><span>하루 목표를 채운 날에 배지가 빛나요</span></div>
          <div className="pg-days">
            {week.map(d => (
              <div key={d.k} className={'pg-day' + (d.done ? ' done' : '') + (d === today ? ' today' : '')}>
                <span className="pg-medal" aria-label={d.done ? '목표 달성' : '아직'}>{d.done ? '★' : ''}</span>
                <b>{WD[d.d.getDay()]}</b>
                <small>읽기 {d.read} · 답변 {d.answer}</small>
              </div>
            ))}
          </div>
          <div className="pg-rates">
            <span className="pg-sub">최근 답변의 네 단계</span>
            {STEPS.map(([k], i) => <div key={k}><span>{k}</span><i><b style={{ width: rates[i] + '%' }} /></i><em>{rates[i]}%</em></div>)}
          </div>
        </div>

        <div className="pg-card pg-tier">
          <span className="pg-sub">지금 등급</span>
          <b className="pg-tier-name">{tier.name}</b>
          <span className="pg-sub">배지 {got}개{next ? ` · ${next.name}까지 ${next.min - got}개` : ' · 가장 높은 등급'}</span>
          <i className="pg-bar"><b style={{ width: next ? Math.round((got - tier.min) / (next.min - tier.min) * 100) + '%' : '100%' }} /></i>
          <ul>
            {TIERS.map(t => <li key={t.name} className={got >= t.min ? 'on' : ''}><b>{t.name}</b><span>배지 {t.min}개 · {t.perk}</span></li>)}
          </ul>
          <span className="pg-fine">등급별 혜택은 로그인 기능이 열리면 적용돼요. 지금은 모든 기능이 열려 있어요.</span>
        </div>

        <div className="pg-card pg-badges">
          <div className="pg-card-head"><b>배지</b><span>{got} / {bs.length}</span></div>
          <div className="pg-badge-grid">
            {bs.map(b => (
              <div key={b.k} className={'pg-badge' + (b.got ? ' got' : '')} title={b.note}>
                <span className="pg-badge-ic" aria-hidden="true">{b.got ? '★' : '☆'}</span>
                <b>{b.name}</b>
                <small>{b.note}</small>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
