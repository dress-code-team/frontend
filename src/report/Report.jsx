import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useResource } from '../home/Home.jsx';
import { loadRankings } from '../home/api.js';
import Problem from '../taste/Problem.jsx';
import Analyzing from './Analyzing.jsx';
import { acceptedEvent, forgetReport, loadLatest, pendingReport, reportKey, startReport, watchReport } from './api.js';
import './report.css';

function Tags({ title, items }) {
  return (
    <section>
      <h2>{title}</h2>
      {items.length ? <ul>{items.map((tag, i) => <li key={i}>{tag}</li>)}</ul> : <p>아직 뚜렷하지 않아요.</p>}
    </section>
  );
}

function Sentence({ text }) {
  const field = useRef(null);
  const [notice, setNotice] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setNotice('요청 문장을 복사했어요.');
    } catch {
      if (!field.current) return;
      const range = document.createRange();
      range.selectNodeContents(field.current);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      setNotice('자동 복사가 안 돼요. 문장을 선택해 직접 복사해 주세요.');
    }
  }
  return (
    <section className="report-sentence">
      <h2>다음 샵에서 이렇게 말해 보세요</h2>
      <p ref={field}>{text}</p>
      <button onClick={copy}>복사하기</button>
      <span role="status">{notice}</span>
    </section>
  );
}

function Analysis({ report }) {
  const { likedTags, dislikedTags, translations, requestSentence } = report.result;
  return (
    <>
      <div className="report-tags">
        <Tags title="좋아요" items={likedTags} />
        <Tags title="별로예요" items={dislikedTags} />
      </div>
      {translations.length > 0 && <section className="report-words">
        <h2>내가 쓴 말과 드레스 용어</h2>
        {translations.map(({ original, term }, i) => (
          <dl key={i}>
            <dt>내가 쓴 말</dt><dd>“{original}”</dd>
            <dt>드레스 용어로는</dt><dd><strong>{term}</strong></dd>
          </dl>
        ))}
      </section>}
      <Sentence key={report.reportId} text={requestSentence} />
    </>
  );
}

function useAnalysis() {
  const [key] = useState(reportKey);
  const [id, setId] = useState(() => pendingReport(key));
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [posting, setPosting] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // 피팅 저장 직후 분석 탭으로 이동하면 접수 응답이 화면 진입보다 늦을 수 있다.
  useEffect(() => {
    function accept(event) {
      if (event.detail.key === key) {
        setError(null);
        setId(event.detail.id);
      }
    }
    window.addEventListener(acceptedEvent, accept);
    setId(pendingReport(key));
    return () => window.removeEventListener(acceptedEvent, accept);
  }, [key]);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    const { signal } = controller;
    watchReport(id, signal).then(job => {
      if (signal.aborted || !job) return;
      if (job.timeout) {
        setError({ message: '분석이 길어지고 있어요. 잠시 후 상태를 확인해 주세요.' });
        return;
      }
      forgetReport(key, id);
      setId(null);
      if (job.status === 'SUCCEEDED') setResult(job);
      else setError({ message: '분석에 실패했어요. 다시 분석해 주세요.' });
    }).catch(failure => {
      if (signal.aborted) return;
      if (failure.status === 404) {
        forgetReport(key, id);
        setId(null);
      }
      setError({ status: failure.status, message: '분석 상태를 확인하지 못했어요.' });
    });
    return () => controller.abort();
  }, [key, id, attempt]);

  async function start() {
    setError(null);
    setPosting(true);
    try {
      setId(await startReport());
    } catch (failure) {
      if (failure.status === 409) {
        const active = pendingReport(key);
        if (active) setId(active);
        else setError({ status: 409, message: '이미 분석 중이에요. 잠시 후 최신 결과를 확인해 주세요.' });
      } else {
        setError({ status: failure.status, message: failure.code === 'TASTE4002'
          ? '분석할 기록이 없어요. 기록 목록을 다시 확인해 주세요.' : '분석 요청을 확인하지 못했어요.' });
      }
    } finally {
      setPosting(false);
    }
  }
  return { id, result, error, busy: posting || (!!id && !error), start,
    resume() { setError(null); setAttempt(n => n + 1); },
    clearError() { setError(null); },
  };
}

export default function Report() {
  const rankings = useResource(loadRankings);
  const latest = useResource(loadLatest);
  const job = useAnalysis();
  return <ReportView rankings={rankings} latest={latest} job={job} />;
}

function Actions({ job, report, refresh }) {
  if (job.busy) return <Analyzing reportId={job.id} previous={!!report} />;
  const checkLatest = job.error?.status === 409 || job.error?.status === 400;
  return (
    <>
      {job.error && <p role="alert">{job.error.message}</p>}
      {report === null && !job.error && <p>아직 완료된 분석이 없어요.</p>}
      {job.id && <button onClick={job.resume}>분석 상태 다시 확인</button>}
      {!job.id && checkLatest && <button onClick={refresh}>최신 결과 확인</button>}
      {!job.id && !checkLatest && <button onClick={job.start}>
        {job.error ? '다시 시도' : report ? '다시 분석하기' : '취향 분석하기'}
      </button>}
    </>
  );
}

export function ReportView({ rankings, latest, job }) {
  const count = rankings.data?.length;
  const report = job.result?.reportId > (latest.data?.reportId ?? 0) ? job.result : latest.data;
  const login = [rankings.error, latest.error, job.error].find(e => e?.status === 401);
  const refresh = () => { job.clearError(); rankings.retry(); latest.retry(); };
  const loading = count === undefined || (report === undefined && !latest.error);

  return (
    <div className="taste-report">
      <header><Link to="/home" aria-label="홈으로">‹</Link><h1>내 취향 리포트</h1></header>
      {login ? <Problem error={login} /> : rankings.error ? (
        <Problem error={rankings.error} onRetry={rankings.retry}>기록 수를 확인하지 못했어요.</Problem>
      ) : count === 0 ? (
        <section className="report-count"><h2>아직 기록한 드레스가 없어요</h2><p>한 벌만 기록해도 취향을 분석할 수 있어요.</p></section>
      ) : loading ? <p role="status">취향 리포트를 불러오는 중이에요.</p> : (
        <>
          <section className="report-count">
            <h2>기록한 드레스 <strong>{count}벌</strong></h2>
            {count < 3 && <p>아직 기록이 적어요. 몇 벌 더 기록하면 취향이 더 뚜렷해져요.</p>}
            {report && <p>최근 분석에 사용한 기록은 {report.recordCount}벌이에요.</p>}
          </section>
          {latest.error && !job.result && <Problem error={latest.error} onRetry={latest.retry}>최근 리포트를 불러오지 못했어요.</Problem>}
          <Actions job={job} report={report} refresh={refresh} />
          {report && <Analysis report={report} />}
        </>
      )}
      {!login && <Link className="report-record" to="/fittings/new">
        {count === 0 ? '첫 드레스 기록하기' : count ? '다른 드레스 기록하기' : '드레스 기록하기'}
      </Link>}
    </div>
  );
}
