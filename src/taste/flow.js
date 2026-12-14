/** 지금 보여 주는 드레스 사진의 상태. 다른 장의 기록이면 아직 불러오는 중으로 본다. */
export function imageStatusOf(image, designId) {
  return image.designId === designId ? image.status : 'loading';
}

/** 사진이 보이고 저장 중이 아닐 때만 평가할 수 있다. 보지 못한 드레스의 평가를 저장하지 않는다. */
export function canChoose(imageStatus, saving) {
  return imageStatus === 'ready' && !saving;
}

/** 저장한 뒤 할 일. 화면을 벗어났으면 아무 데도 옮기지 않는다. */
export function afterSave(position, total, mounted) {
  if (!mounted) return 'stay';
  return position + 1 < total ? 'next' : 'done';
}
