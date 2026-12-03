import { useEffect, useRef, useState } from 'react';
import { CHAT_URL } from '../lib/constants.js';
import { inArtifact } from '../lib/ai.js';

import { SCHOOLS, READY } from '../data/schools/list.js';
import { BOARDS } from './Community.jsx';

// Logo: three upright bars, light to dark — read, practise, interview.
const BARS = ['#F2E2C4', '#C9B08A', '#8E7556'];
export function Logo({ size = 34 }) {
  const h = size * 0.53, w = size * 0.29, gap = size * 0.06;
  return (
    <span style={{ display: 'inline-flex', gap, flexShrink: 0 }} aria-hidden="true">
      {BARS.map(c => <span key={c} style={{ width: w, height: h, borderRadius: w * 0.25, background: c }} />)}
    </span>
  );
}

export const NAV = [['home', '홈'], ['library', '지식서가'], ['mock', '스터디 라운지'], ['schools', '면접실']];
export const MOCK_TABS = [['questions', '예상 질문'], ['passage', '제시문'], ['practice', '실전 연습'], ['records', '내 기록']];
const STUDY = [['questions', '예상 질문 연습', '주제별 예상질문에 답하고 모범답안과 비교해요'], ['passage', '제시문 연습', '제시문 세트를 읽고 시간 안에 답해요'], ['practice', '실전 연습', '타이머와 녹음으로 시간 재고 말해 봐요']];
const READY_SCHOOLS = SCHOOLS.flatMap(([, list]) => list).filter(([id]) => READY[id]);

// The mock-interview pages, shown under '스터디 라운지' in the phone tab bar.
function MockMenu({ tab, onPick, className }) {
  return (
    <div className={className} role="menu">
      {MOCK_TABS.map(([k, l]) => (
        <button key={k} role="menuitem" className={tab === k ? 'on' : ''} onClick={e => { e.stopPropagation(); onPick(k); }}>{l}</button>
      ))}
    </div>
  );
}

function useOutsideClose(open, setOpen) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const close = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = e => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [open, setOpen]);
  return ref;
}

const Caret = () => <svg className="nav-caret" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>;

// Top menu: 지식서가 · 스터디 라운지 · 면접실, each opening a glass panel of its pages.
export function Header({ section, tab, onNav, onSettings, categories = [], onCategory }) {
  const [open, setOpen] = useState('');
  const ref = useOutsideClose(!!open, () => setOpen(''));
  const go = (k, t) => { setOpen(''); onNav(k, t); };
  const item = (key, label, cur) => (
    <span className={'nav-item' + (cur ? ' on' : '') + (open === key ? ' open' : '')}>
      <button className="nav-btn" aria-haspopup="menu" aria-expanded={open === key} onClick={() => setOpen(o => (o === key ? '' : key))}>{label}<Caret /></button>
      {open === key && (
        <div className="nav-panel" role="menu">
          {key === 'library' && <>
            <button role="menuitem" className="nav-row" onClick={() => go('library')}><b>전체 주제</b><small>쟁점과 배경, 예상질문과 모범답안</small></button>
            <div className="nav-cats">{categories.map(c => <button key={c} role="menuitem" onClick={() => { setOpen(''); onCategory ? onCategory(c) : onNav('library'); }}>{c}</button>)}</div>
          </>}
          {key === 'mock' && STUDY.map(([k, l, d]) => (
            <button key={k} role="menuitem" className={'nav-row' + (section === 'mock' && tab === k ? ' on' : '')} onClick={() => go('mock', k)}><b>{l}</b><small>{d}</small></button>
          ))}
          {key === 'community' && <>
            {BOARDS.map(([k, l, d]) => <button key={k} role="menuitem" className={'nav-row' + (section === 'community' && tab === k ? ' on' : '')} onClick={() => go('community', k)}><b>{l}</b><small>{d}</small></button>)}
            <button role="menuitem" className="nav-row" onClick={() => go('community', 'guide')}><b>이용 안내 · 포인트</b><small>등급별로 열리는 기능과 포인트 쓰는 법</small></button>
          </>}
          {key === 'schools' && <>
            <button role="menuitem" className="nav-row" onClick={() => go('schools')}><b>로스쿨별 모의면접</b><small>전국 25개 로스쿨 중 {READY_SCHOOLS.length}곳 열림</small></button>
            <div className="nav-cats">{READY_SCHOOLS.map(([id, name]) => <button key={id} role="menuitem" onClick={() => go('schools', id)}>{name}</button>)}</div>
          </>}
        </div>
      )}
    </span>
  );
  return (
    <header className="site-header">
      <div className="brand" role="button" tabIndex={0} onClick={() => onNav('home')} onKeyDown={e => e.key === 'Enter' && onNav('home')}>
        <Logo />
        <div className="brand-name">면접의 로직</div>
      </div>
      <nav className="site-nav" ref={ref}>
        {item('library', '지식서가', section === 'library')}
        {item('mock', '스터디 라운지', section === 'mock' && tab !== 'records')}
        {item('schools', '면접실', section === 'schools')}
        {item('community', '커뮤니티', section === 'community')}
      </nav>
      <div className="header-right">
        {inArtifact() && <a className="nav-chat" href={CHAT_URL} target="_blank" rel="noopener noreferrer">Chat ↗</a>}
        <button className={'header-link' + (section === 'progress' || (section === 'mock' && tab === 'records') ? ' on' : '')} onClick={() => onNav('progress')}>내 기록</button>
        <button className="header-settings" onClick={onSettings}>설정</button>
      </div>
    </header>
  );
}

// Phones get the destinations as a tab bar at the bottom; '스터디 라운지' opens its pages.
export function TabBar({ section, tab, onNav }) {
  const [open, setOpen] = useState(false);
  const ref = useOutsideClose(open, setOpen);
  return (
    <nav className="tab-bar" ref={ref}>
      {open && <MockMenu tab={section === 'mock' ? tab : ''} className="tab-menu" onPick={k => { setOpen(false); onNav('mock', k); }} />}
      <button className={section === 'home' ? 'on' : ''} onClick={() => { setOpen(false); onNav('home'); }}><b>⌂</b>홈</button>
      <button className={section === 'library' ? 'on' : ''} onClick={() => { setOpen(false); onNav('library'); }}><b>▤</b>지식서가</button>
      <button className={section === 'mock' ? 'on' : ''} onClick={() => setOpen(o => !o)}><b>◎</b>스터디 라운지</button>
      <button className={section === 'schools' ? 'on' : ''} onClick={() => { setOpen(false); onNav('schools'); }}><b>◇</b>면접실</button>
    </nav>
  );
}

export function Intro({ onSkip }) {
  const pop = (c, delay) => <div key={c} className="intro-pop" style={{ width: 18, height: 30, borderRadius: 4, background: c, animationDelay: delay + 's' }} />;
  return (
    <div className="intro" onClick={onSkip}>
      <div style={{ display: 'flex', gap: 6, alignItems: 'flex-end' }}>
        {BARS.map((c, i) => pop(c, 0.1 + i * 0.15))}
      </div>
      <div style={{ fontFamily: 'var(--serif)', fontWeight: 700, fontSize: 'clamp(28px,3.8vw,46px)', letterSpacing: '0.06em', color: '#F6EEE2', opacity: 0, animation: 'tlUp 1s cubic-bezier(.2,.7,.2,1) .7s forwards' }}>면접의 로직</div>
      <div style={{ width: 64, height: 2, background: '#E2CBA2', transformOrigin: 'left', transform: 'scaleX(0)', animation: 'tlLine .8s ease 1.1s forwards' }} />
      <div style={{ fontSize: 13, letterSpacing: '0.2em', color: '#CDBFAE', opacity: 0, animation: 'tlUp .9s ease 1.2s forwards' }}>모든 답변에는 설계도가 있다</div>
    </div>
  );
}

// Left column of each numbered section: big number, line, dot, vertical label.
export function Rail({ no, label, numColor, lineColor = '#151515' }) {
  return (
    <div className="rail" style={{ color: lineColor }}>
      <div className="rail-no" style={{ color: numColor }}>{no}</div>
      <div className="rail-line" />
      <div className="rail-dot" />
      <div className="rail-label">{label}</div>
    </div>
  );
}

export function Toast({ text }) {
  return text ? <div className="toast">{text}</div> : null;
}

// Chrome and Android offer to install the homepage as an app (desktop shortcut / home-screen icon).
let installEvent = null;
if (typeof window !== 'undefined') window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; window.dispatchEvent(new Event('tl-installable')); });

export function Footer({ onSettings, aiOn }) {
  const [canInstall, setCanInstall] = useState(!!installEvent);
  useEffect(() => {
    const on = () => setCanInstall(!!installEvent);
    window.addEventListener('tl-installable', on); window.addEventListener('appinstalled', on);
    return () => { window.removeEventListener('tl-installable', on); window.removeEventListener('appinstalled', on); };
  }, []);
  const install = async () => { if (!installEvent) return; installEvent.prompt(); await installEvent.userChoice; installEvent = null; setCanInstall(false); };
  return (
    <footer className="site-footer">
      <span>© 면접의 로직 · LAWGIC</span>
      <span>
        {canInstall && <><span className="link" onClick={install}>앱으로 설치 (바탕화면·홈 화면)</span> · </>}
        {inArtifact()
          ? <>기록은 내 Claude 계정에 저장돼 어느 기기에서나 같아요 · <span className="link" onClick={onSettings}>설정</span></>
          : <>기록은 이 브라우저에 저장됩니다 · <span className="link" onClick={onSettings}>기록 옮기기 · {aiOn ? 'AI 연결됨' : 'AI 설정'}</span></>}
      </span>
    </footer>
  );
}
