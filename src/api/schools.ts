// 교육부 나이스(NEIS) 공개 학교기본정보로 학교 이름을 검색한다. 인증키가 없으면 결과가 5개까지만 온다.
// ponytail: 클라이언트에서 바로 부른다. 키를 숨겨야 하거나 호출 제한에 걸리면 서버 프록시로 옮긴다.
const NEIS_URL = 'https://open.neis.go.kr/hub/schoolInfo';
const NEIS_KEY = process.env.EXPO_PUBLIC_NEIS_API_KEY;

export type School = { code: string; name: string; kind: string; region: string };

export function toSchools(data: unknown): School[] {
  const rows = (data as { schoolInfo?: { row?: unknown }[] } | null)?.schoolInfo?.[1]?.row;
  if (!Array.isArray(rows)) return []; // 결과가 없으면 RESULT(INFO-200)만 온다.
  return rows
    .filter((r) => r && typeof r.SCHUL_NM === 'string')
    .map((r) => ({ code: String(r.SD_SCHUL_CODE ?? r.SCHUL_NM), name: r.SCHUL_NM, kind: r.SCHUL_KND_SC_NM ?? '', region: r.LCTN_SC_NM ?? '' }));
}

export async function searchSchools(query: string, signal?: AbortSignal): Promise<School[]> {
  const params = new URLSearchParams({ Type: 'json', pIndex: '1', pSize: '30', SCHUL_NM: query.trim() });
  if (NEIS_KEY) params.set('KEY', NEIS_KEY);
  const response = await fetch(`${NEIS_URL}?${params}`, { signal });
  if (!response.ok) throw new Error(`school search failed: ${response.status}`);
  return toSchools(await response.json());
}
