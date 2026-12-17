import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import NameInput from '../names/NameInput.jsx';
import { HALLS } from '../names/names.js';
import { singleFlight } from '../taste/api.js';
import Problem from '../taste/Problem.jsx';
import Steps from '../taste/Steps.jsx';
import { EMPTY_HALL, fetchHall, invalidHall, MOODS, saveHall, SIZES } from './api.js';
import '../taste/taste.css';
import './hall.css';

/** 시작 흐름에서 홀 다음에 가는 기본 시안 화면. */
export const NEXT_PATH = '/base';
/** 마이페이지에서 들어오는 수정 화면. */
export const EDIT_PATH = '/my/hall';
const CONFIRM_PATH = '/taste/confirm';
const MY_PATH = '/my';

// context/design/screens/04-hall.png 배치. editing이면 마이페이지에서 고치는 화면이다.
export default function WeddingHall({ editing = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [load, setLoad] = useState({ attempt: 0, ready: false, error: null });
  const [hall, setHall] = useState(EMPTY_HALL);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // 등록한 값을 먼저 불러온다. 모르고 저장하면 이미 적은 홀 이름이 지워진다.
  useEffect(() => {
    let ignored = false;
    fetchHall().then(
      saved => {
        if (ignored) return;
        setHall(saved);
        setLoad(previous => ({ ...previous, ready: true, error: null }));
      },
      error => { if (!ignored) setLoad(previous => ({ ...previous, error })); },
    );
    return () => { ignored = true; };
  }, [load.attempt]);

  // 취향 확인이 넘긴 designId와 requestKey를 그대로 넘겨야 기본 시안을 만든다.
  const proceed = () => (editing ? navigate(MY_PATH) : navigate(NEXT_PATH, { state: location.state }));

  // 취향 확인으로 돌아갈 때는 직전에 낸 선택을 넘겨 다시 채우게 한다.
  const back = () => (editing ? navigate(MY_PATH)
    : navigate(CONFIRM_PATH, { state: { selections: location.state?.selections, freeText: location.state?.freeText } }));

  const save = useRef(null);
  save.current ??= singleFlight(async input => {
    setSaving(true);
    setNotice(null);
    try {
      await saveHall(input);
    } catch (error) {
      setNotice({ error });
      return;
    } finally {
      setSaving(false);
    }
    if (mounted.current) proceed();
  });

  function update(patch) {
    setHall(previous => ({ ...previous, ...patch }));
    setNotice(null);
  }

  function submit(event) {
    event.preventDefault();
    const invalid = invalidHall(hall);
    if (invalid) {
      setNotice({ invalid });
      return;
    }
    save.current(hall);
  }

  const choices = (field, legend, options) => (
    <fieldset disabled={saving}>
      <legend>{legend}</legend>
      <div className="choices">
        {options.map(([code, label]) => (
          <label key={code}>
            <input type="radio" name={field} value={code} checked={hall[field] === code}
              onChange={() => update({ [field]: code })} />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );

  return (
    <section className="taste hall">
      <header>
        <button type="button" onClick={back} disabled={saving}
          aria-label={editing ? '마이페이지로' : '내 취향 확인으로'}>‹</button>
        <span>웨딩홀</span>
      </header>
      {!editing && <Steps step="hall" />}
      <form onSubmit={submit} noValidate>
        <h1>예식 장소는 정하셨나요?</h1>
        <p>홀 분위기와 크기는 다음 샵에 전할 요청 문장에 활용해요</p>
        {load.error && (
          <Problem error={load.error}
            onRetry={() => setLoad(previous => ({ attempt: previous.attempt + 1, ready: false, error: null }))}>
            홀 정보를 불러오지 못했어요.
          </Problem>
        )}
        {!load.error && !load.ready && <p role="status">홀 정보를 불러오는 중이에요.</p>}
        {load.ready && (
          <>
            {choices('mood', '분위기', MOODS)}
            {choices('size', '크기', SIZES)}
            <label htmlFor="hall-name">홀 이름 (선택)</label>
            <NameInput id="hall-name" names={HALLS} placeholder="이름을 입력해 보세요" value={hall.name}
              disabled={saving} onChange={name => update({ name })} />
          </>
        )}
        <div className="hall-actions">
          {notice?.invalid && <div className="problem" role="alert"><p>{notice.invalid}</p></div>}
          {notice?.error && (
            <Problem error={notice.error}>
              {notice.error.code === 'COMMON400' ? '입력한 내용을 확인해 주세요.' : '저장하지 못했어요. 다시 시도해 주세요.'}
            </Problem>
          )}
          {saving && <p role="status">저장하는 중이에요.</p>}
          {/* 불러오지 못해도 시작 흐름은 막지 않는다. */}
          {!editing && <button type="button" className="skip" onClick={proceed} disabled={saving}>아직 못 정했어요</button>}
          {load.ready && <button type="submit" disabled={saving}>{editing ? '저장하기' : '홀 등록하기'}</button>}
        </div>
      </form>
    </section>
  );
}
