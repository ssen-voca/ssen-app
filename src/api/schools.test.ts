import { toSchools } from './schools';

test('reads school rows and treats a no-result response as empty', () => {
  const rows = [{ SD_SCHUL_CODE: '7010000', SCHUL_NM: '가람고등학교', SCHUL_KND_SC_NM: '고등학교', LCTN_SC_NM: '서울특별시' }];
  expect(toSchools({ schoolInfo: [{ head: [] }, { row: rows }] })).toEqual([{ code: '7010000', name: '가람고등학교', kind: '고등학교', region: '서울특별시' }]);
  expect(toSchools({ RESULT: { CODE: 'INFO-200' } })).toEqual([]);
  expect(toSchools(null)).toEqual([]);
});
