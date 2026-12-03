import { TIERS } from '../lib/progress.js';

// 커뮤니티: boards in the manner of a campus community (free board, Q&A, study recruiting, interview reviews, materials).
// Posting opens with accounts; until then the boards show sample posts, marked as such.
export const BOARDS = [
  ['free', '자유게시판', '면접 준비하며 나누는 이야기'],
  ['qna', '질문 Q&A', '모르는 것을 묻고 답해요'],
  ['study', '스터디 모집', '학교·시간이 맞는 스터디 찾기'],
  ['review', '면접 후기', '먼저 본 사람의 경험'],
  ['data', '자료 공유', '정리 노트와 참고 자료'],
];
const SAMPLE = {
  free: [
    ['면접 일주일 전, 다들 하루에 몇 문제씩 답하세요?', '저는 지식서가 주제 2개 읽고 예상질문 3개 녹음하는 게 목표인데 생각보다 빡빡하네요.', '방금', 12, 8],
    ['반론 인정을 하면 입장이 약해 보이지 않을까요', '모의면접에서 반론을 먼저 인정했더니 위원님이 그럼 반대 입장이냐고 물어봐서 당황했어요.', '18분 전', 31, 14],
    ['녹음 다시 들어보니 "어" 소리가 너무 많아요', '군말 줄이는 팁 있으면 공유 부탁드려요.', '1시간 전', 9, 6],
    ['오늘의 주제 생성형 AI, 생각보다 어렵네요', '일자리 문제에서 국가 책임까지 가면 범위가 너무 넓어지는 것 같아요.', '3시간 전', 5, 3],
  ],
  qna: [
    ['제시문 면접에서 제시문 표현을 그대로 인용해도 되나요?', '인용하면 성의 없어 보인다는 말도 있어서요.', '25분 전', 14, 4, true],
    ['집단면접에서 앞사람 의견에 반대해도 괜찮을까요', '충남대처럼 5명이 같이 보는 방식이요.', '2시간 전', 22, 7, true],
    ['구조 4/4인데 점수가 낮게 나와요', '네 단계는 다 들어갔는데 논증 타당성이 낮대요.', '어제', 8, 2, false],
  ],
  study: [
    ['강원대 서면+대면 실전 스터디 (4/5명)', '온라인 · 화·목 21시 · 12월 한 달', '1시간 전', 6, 5],
    ['매일 아침 한 문제, 2분 말하기 (7/10명)', '온라인 · 매일 7시 30분 · 녹음 인증', '어제', 18, 11],
    ['서강대·서울시립대 개별면접 스터디 (3/4명)', '서울 신촌 · 토 14시', '2일 전', 4, 3],
  ],
  review: [
    ['강원대 로스쿨 · 서면 40분 + 대면 10분', '서면은 시간이 빠듯했고, 대면에서는 서면 답의 근거를 한 단계 더 물었어요.', '3일 전', 41, 12],
    ['충남대 로스쿨 · 집단면접 5명', '앞사람 말을 요약하고 시작한 사람이 인상적이었어요.', '4일 전', 27, 9],
  ],
  data: [
    ['반론 인정 → 대안으로 넘어가는 연결 문장 모음', '"그 우려는 타당합니다. 그래서 저는 …를 제안합니다" 같은 표현 정리', '어제', 35, 6],
    ['헌법 기본권 충돌 판단 기준 한 장 정리', '비례 원칙, 과잉금지 원칙을 면접 답변에 쓰는 법', '3일 전', 52, 10],
  ],
};
const HOT = [['반론 인정을 하면 입장이 약해 보이지 않을까요', 31], ['헌법 기본권 충돌 판단 기준 한 장 정리', 52], ['강원대 로스쿨 · 서면 40분 + 대면 10분', 41]];
const RULES = [['후기 쓰기', '+100'], ['내 답변이 추천받음', '+5'], ['Q&A 답변이 채택됨', '+30'], ['후기 열람', '−30']];

function Post({ p, board }) {
  const [t, prev, time, like, cm, solved] = p;
  return (
    <li className="cm-post">
      <div className="cm-post-t">{board === 'qna' && <span className={'cm-tag' + (solved ? ' ok' : '')}>{solved ? '해결' : '질문'}</span>}<b>{t}</b></div>
      <p>{prev}</p>
      <div className="cm-meta"><span>익명</span><span>{time}</span><span className="cm-like">공감 {like}</span><span className="cm-cmt">{board === 'qna' ? '답변' : '댓글'} {cm}</span></div>
    </li>
  );
}

export default function Community({ board, onBoard }) {
  const cur = BOARDS.find(b => b[0] === board);
  return (
    <section className="cm-page">
      <aside className="cm-left">
        <div className="cm-card cm-me">
          <b>커뮤니티는 로그인 후 열려요</b>
          <span>글쓰기, 댓글, Q&A 답변, 공감과 스크랩은 로그인 기능과 함께 시작돼요.</span>
          <button className="cm-btn" disabled>로그인하고 참여하기 · 준비 중</button>
        </div>
        <nav className="cm-card cm-boards" aria-label="게시판">
          <button className={board === 'home' ? 'on' : ''} onClick={() => onBoard('home')}>커뮤니티 홈</button>
          {BOARDS.map(([k, n]) => <button key={k} className={board === k ? 'on' : ''} onClick={() => onBoard(k)}>{n}</button>)}
          <button className={board === 'guide' ? 'on' : ''} onClick={() => onBoard('guide')}>이용 안내 · 포인트</button>
        </nav>
      </aside>

      <div className="cm-main">
        <div className="cm-notice">지금 보이는 글은 커뮤니티가 열렸을 때의 <b>화면 예시</b>예요.</div>
        {board === 'home' && (
          <div className="cm-home">
            {BOARDS.map(([k, n]) => (
              <div key={k} className="cm-card cm-box">
                <button className="cm-box-head" onClick={() => onBoard(k)}><b>{n}</b><span>더 보기 →</span></button>
                <ul>{SAMPLE[k].slice(0, 3).map(p => <li key={p[0]}><span>{p[0]}</span><small>{p[2]}</small></li>)}</ul>
              </div>
            ))}
          </div>
        )}
        {cur && (
          <div className="cm-card cm-list">
            <div className="cm-list-head"><b>{cur[1]}</b><span>{cur[2]}</span></div>
            <div className="cm-write">{board === 'qna' ? '궁금한 것을 물어보세요. 답변이 채택되면 답한 사람에게 포인트가 가요' : board === 'review' ? '후기 작성 가이드라인에 맞춰 후기를 남기면 +100 포인트' : '새 글을 작성해 주세요'} <span>로그인 후 쓸 수 있어요</span></div>
            <ul>{SAMPLE[board].map(p => <Post key={p[0]} p={p} board={board} />)}</ul>
          </div>
        )}
        {board === 'guide' && (
          <div className="cm-guide">
            <div className="cm-card">
              <b className="cm-h">등급과 열리는 기능</b>
              <ul className="cm-tiers">{TIERS.map(t => <li key={t.name}><b>{t.name}</b><span>배지 {t.min}개 · {t.perk}</span></li>)}</ul>
              <span className="cm-fine">배지는 ‘내 기록 › 연습 현황’에서 목표를 채우면 받아요.</span>
            </div>
            <div className="cm-card">
              <b className="cm-h">포인트</b>
              <ul className="cm-points">{RULES.map(([a, b]) => <li key={a}><span>{a}</span><b>{b}</b></li>)}</ul>
              <b className="cm-h">글쓰기 약속</b>
              <ul className="cm-rules">
                <li>닉네임 없이 익명으로 보여요. 이름·수험번호 등 알아볼 수 있는 정보는 쓰지 않아요.</li>
                <li>면접 문제 원문은 학교 규정을 확인하기 전까지 요약으로만 써요.</li>
                <li>비방·혐오 표현, 광고, 사실과 다른 후기는 신고로 숨겨져요.</li>
              </ul>
            </div>
          </div>
        )}
      </div>

      <aside className="cm-right">
        <div className="cm-card">
          <b className="cm-h">실시간 인기 글</b>
          <ul className="cm-hot">{HOT.map(([t, n]) => <li key={t}><span>{t}</span><small>공감 {n}</small></li>)}</ul>
        </div>
        <div className="cm-card">
          <b className="cm-h">이번 주 많이 물어본 질문</b>
          <ul className="cm-hot">{SAMPLE.qna.slice(0, 2).map(p => <li key={p[0]}><span>{p[0]}</span><small>답변 {p[4]}</small></li>)}</ul>
        </div>
        <button className="cm-card cm-guide-link" onClick={() => onBoard('guide')}><b>등급과 포인트</b><span>답변을 나누고 후기를 쓸수록 열리는 기능 →</span></button>
      </aside>
    </section>
  );
}
