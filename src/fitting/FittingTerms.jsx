import { useEffect, useState } from 'react';
import { fetchStyleTags } from '../taste/api.js';
import { selectedDescriptions, selectionsByLabel } from '../taste/confirm.js';
import TermsGuide from '../taste/TermsGuide.jsx';

/** 08의 선택(분류 이름별 태그 이름)에 맞는 설명. categories가 null이면 사전을 읽기 전이다. */
export function FittingTermsGuide({ tags, categories, failed }) {
  return (
    <TermsGuide hasSelection={Object.values(tags).some(Boolean)} failed={failed} loading={!categories}
      descriptions={categories ? selectedDescriptions(categories, selectionsByLabel(categories, tags)) : []} />
  );
}

// 용어 설명 보기를 켰을 때만 그려지므로, 사전도 그때 읽는다. 읽지 못해도 입력은 막지 않는다.
export default function FittingTerms({ tags }) {
  const [load, setLoad] = useState({ categories: null, failed: false });

  useEffect(() => {
    let ignored = false;
    fetchStyleTags().then(
      categories => { if (!ignored) setLoad({ categories, failed: false }); },
      () => { if (!ignored) setLoad({ categories: null, failed: true }); },
    );
    return () => { ignored = true; };
  }, []);

  return <FittingTermsGuide tags={tags} categories={load.categories} failed={load.failed} />;
}
