/** 탐색 결과로 미리 고른 값. 선택지에 없는 태그는 버리고 그 분류는 모르겠음(null)으로 둔다. */
export function initialSelections(categories, suggested) {
  const selections = {};
  for (const category of categories) {
    const tagId = suggested[category.categoryCode];
    selections[category.categoryCode] = category.tags.some(tag => tag.tagId === tagId) ? tagId : null;
  }
  return selections;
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

/** 지금 고른 태그 중 설명이 있는 것. */
export function selectedDescriptions(categories, selections) {
  return categories
    .map(category => category.tags.find(tag => tag.tagId === selections[category.categoryCode]))
    .filter(tag => tag?.description)
    .map(tag => ({ tagId: tag.tagId, label: tag.label, description: tag.description }));
}

/** 저장 실패 안내. 선택이 문제인 경우와 그 밖의 경우를 구분한다. */
export function saveFailureMessage(error) {
  if (error.code === 'DESIGN4001') return '지금은 고를 수 없는 선택지가 있어요. 화면을 새로 고친 뒤 다시 골라 주세요.';
  if (error.code === 'DESIGN4002') return '분류마다 하나만 고를 수 있어요. 선택을 확인해 주세요.';
  if (error.code === 'COMMON400') return '저장할 수 없는 선택이에요. 선택을 확인해 주세요.';
  return '저장하지 못했어요. 다시 시도해 주세요.';
}
