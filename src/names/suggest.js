const INITIALS = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
const VOWELS = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'];
const FINALS = ['', 'ㄱ', 'ㄲ', 'ㄱㅅ', 'ㄴ', 'ㄴㅈ', 'ㄴㅎ', 'ㄷ', 'ㄹ', 'ㄹㄱ', 'ㄹㅁ', 'ㄹㅂ', 'ㄹㅅ', 'ㄹㅌ', 'ㄹㅍ', 'ㄹㅎ',
  'ㅁ', 'ㅂ', 'ㅂㅅ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const LIMIT = 5;

// 한글을 낱자로 푼다. "모니카"를 치는 중간의 "모닠"도 이어서 찾고, 띄어쓰기와 대소문자는 가리지 않는다.
function letters(text) {
  return [...text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')].map(char => {
    const index = char.charCodeAt(0) - 0xac00;
    if (index < 0 || index >= 11172) return char;
    return INITIALS[Math.floor(index / 588)] + VOWELS[Math.floor(index / 28) % 21] + FINALS[index % 28];
  }).join('');
}

/** 적은 글자가 들어간 이름. 앞부분이 맞는 이름을 먼저 보여 주고, 이미 다 적은 이름은 뺀다. */
export function suggestNames(names, typed) {
  const query = letters(typed);
  if (!query) return [];
  const found = names.filter(name => letters(name) !== query).map(name => [name, letters(name).indexOf(query)])
    // 낱자 하나는 거의 모든 이름에 들어 있어 앞부분만 본다.
    .filter(([, at]) => at === 0 || (at > 0 && query.length > 1));
  return [...found.filter(([, at]) => at === 0), ...found.filter(([, at]) => at > 0)]
    .slice(0, LIMIT).map(([name]) => name);
}
