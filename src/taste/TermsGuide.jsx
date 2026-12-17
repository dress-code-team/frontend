/**
 * 고른 용어의 설명 상자. 03(취향 확인)과 08(피팅 기록)이 같이 쓴다.
 * 고른 것이 없으면 사전을 기다리지 않고 고르라고 안내한다.
 */
export default function TermsGuide({ descriptions, hasSelection, loading = false, failed = false }) {
  let message = '고른 용어의 설명을 준비하고 있어요.';
  if (!hasSelection) message = '용어를 고르면 설명을 보여 드려요.';
  else if (failed) message = '용어 설명을 불러오지 못했어요.';
  else if (loading) message = '용어 설명을 불러오는 중이에요.';
  return (
    <div className="guide">
      {hasSelection && descriptions.length > 0
        ? descriptions.map(tag => <p key={tag.tagId}><strong>{tag.label}</strong> {tag.description}</p>)
        : <p>{message}</p>}
    </div>
  );
}
