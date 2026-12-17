import { useId } from 'react';
import { FREE_TEXT_LIMIT, limitText, textLength } from './confirm.js';

/** 선택지로 표현하기 어려운 내용을 적는 칸. 글자 수는 서버처럼 이모지도 한 글자로 센다. */
export default function FreeText({ label, hint, placeholder, value, onChange, disabled }) {
  const id = useId();
  return (
    <div className="free-text">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} rows={3} placeholder={placeholder} aria-describedby={`${id}-help`} disabled={disabled}
        value={value} onChange={event => onChange(limitText(event.target.value))} />
      <small id={`${id}-help`}>
        <span>{hint}</span>
        <span>{textLength(value)}/{FREE_TEXT_LIMIT}자</span>
      </small>
    </div>
  );
}
