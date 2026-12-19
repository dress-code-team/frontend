/** 직접 적는 글의 최대 글자 수. 백엔드와 같은 값이다. */
export const FREE_TEXT_LIMIT = 100;
export const textLength = text => [...text].length;
export const limitText = text => [...text].slice(0, FREE_TEXT_LIMIT).join('');

/** 탐색 결과로 미리 고른 값. 선택지에 없는 태그는 버리고 그 분류는 모르겠음(null)으로 둔다. */
export function initialSelections(categories, suggested) {
  const selections = {};
  for (const category of categories) {
    const tagId = suggested[category.categoryCode];
    selections[category.categoryCode] = category.tags.some(tag => tag.tagId === tagId) ? tagId : null;
  }
  return selections;
}

/** 화면 위쪽 안내. 평가는 했지만 미리 고른 분류가 하나도 없으면 미리 골랐다고 하지 않는다. */
export function guideMessage(feedbackCount, categories, suggested) {
  if (feedbackCount <= 0) return '아직 탐색한 결과가 없어요. 마음에 드는 것을 직접 골라 주세요';
  const prefilled = Object.values(initialSelections(categories, suggested)).some(tagId => tagId !== null);
  return prefilled
    ? '탐색 결과로 미리 골랐어요. 피팅 기록과 같은 선택지예요'
    : '탐색 결과로는 아직 고르기 어려웠어요. 마음에 드는 것을 직접 골라 주세요';
}

/**
 * 기본 시안 화면에서 돌아왔을 때 직전에 낸 선택. 지금 선택지에 없는 값은 모르겠음으로 두고,
 * 되살릴 것이 하나도 없으면 null을 돌려줘 탐색 결과로 채우게 한다.
 */
export function restoredSelections(categories, previous) {
  if (previous === null || typeof previous !== 'object') return null;
  const selections = initialSelections(categories, previous);
  return Object.values(selections).some(tagId => tagId != null) ? selections : null;
}

/** 저장할 태그 ID. 모르겠음으로 둔 분류는 빼고 분류 순서대로 보낸다. */
export function selectedTagIds(categories, selections) {
  return categories
    .map(category => selections[category.categoryCode])
    .filter(tagId => tagId != null);
}

/**
 * 08은 선택을 분류 이름별 태그 이름으로 들고 있어, 사전의 태그 ID로 바꾼다.
 * 사전에 없는 이름은 모르겠음(null)으로 둔다.
 */
export function selectionsByLabel(categories, tags) {
  return Object.fromEntries(categories.map(category => [
    category.categoryCode,
    category.tags.find(tag => tag.label === tags[category.label])?.tagId ?? null,
  ]));
}

/** 지금 고른 태그 중 설명이 있는 것. */
export function selectedDescriptions(categories, selections) {
  return categories
    .map(category => category.tags.find(tag => tag.tagId === selections[category.categoryCode]))
    .filter(tag => tag?.description)
    .map(tag => ({ tagId: tag.tagId, label: tag.label, description: tag.description }));
}

export const UNKNOWN_TERM_MESSAGE = '괜찮아요. 샵에서 입어 보며 정해도 돼요.';

/**
 * 분류 줄 아래에 보일 설명. 모르겠음(null)이면 안내 문구, 설명이 있는 칩이면 라벨과 설명,
 * 그 밖에(아직 고르지 않았거나 설명이 없는 칩)는 null이다.
 */
export function inlineTerm(category, tagId) {
  if (tagId === null) return { unknown: true, message: UNKNOWN_TERM_MESSAGE };
  const tag = category.tags.find(candidate => candidate.tagId === tagId);
  return tag?.description ? { unknown: false, label: tag.label, description: tag.description } : null;
}

/** 저장 실패 안내. 선택이 문제인 경우와 그 밖의 경우를 구분한다. */
export function saveFailureMessage(error) {
  if (error.code === 'DESIGN4001') return '지금은 고를 수 없는 선택지가 있어요. 화면을 새로 고친 뒤 다시 골라 주세요.';
  if (error.code === 'DESIGN4002') return '분류마다 하나만 고를 수 있어요. 선택을 확인해 주세요.';
  if (error.code === 'COMMON400') return '저장할 수 없는 선택이에요. 선택을 확인해 주세요.';
  return '저장하지 못했어요. 다시 시도해 주세요.';
}
