import { useId, useState } from 'react';
import { suggestNames } from './suggest.js';
import './names.css';

/**
 * 적는 동안 맞는 이름을 보여 주는 입력란. 고르지 않고 적은 이름도 그대로 쓴다.
 * React 19부터 ref는 일반 prop이라 forwardRef 없이 받아 입력란에 연결한다.
 */
export default function NameInput({ ref, names, value, onChange, ...input }) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const found = open ? suggestNames(names, value) : [];

  function type(event) {
    onChange(event.target.value);
    setOpen(true);
    setActive(-1);
  }

  function pick(name) {
    onChange(name);
    setOpen(false);
    setActive(-1);
  }

  function move(event) {
    // 한글을 조합하는 중의 Enter와 화살표는 글자를 확정하는 키다.
    if (!found.length || event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown') setActive((active + 1) % found.length);
    else if (event.key === 'ArrowUp') setActive(active <= 0 ? found.length - 1 : active - 1);
    else if (event.key === 'Enter' && active >= 0) pick(found[active]);
    else if (event.key === 'Escape') setOpen(false);
    else return;
    event.preventDefault();
  }

  return (
    <div className="name-input">
      <input {...input} ref={ref} type="text" value={value} autoComplete="off" role="combobox" aria-autocomplete="list"
        aria-expanded={found.length > 0} aria-controls={found.length ? listId : undefined}
        aria-activedescendant={found[active] ? `${listId}-${active}` : undefined}
        onChange={type} onKeyDown={move} onBlur={() => setOpen(false)} />
      {found.length > 0 && (
        // 누르는 순간 입력란의 초점이 빠져 목록이 닫히지 않게 한다.
        <ul id={listId} role="listbox" aria-label="이름 후보" onMouseDown={event => event.preventDefault()}>
          {found.map((name, index) => (
            <li key={name} id={`${listId}-${index}`} role="option" aria-selected={index === active}
              onClick={() => pick(name)}>{name}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
