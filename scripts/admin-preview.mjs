// Local sample API only. Never included in the app bundle or used for production.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const classes = [{ id: 1, name: '샘플 월수반', code: 'ABC234', joinable: true, createdAt: '' }, { id: 2, name: '샘플 화목반', code: 'XYZ234', joinable: true, createdAt: '' }];
const catalog = new Map([[1, [
  ['insight', '통찰력', 'perception, understanding'], ['approach', '접근하다', 'reach'], ['context', '문맥', 'setting'],
  ['reflect', '반영하다', 'express'], ['develop', '발전시키다', 'grow'], ['essential', '필수적인', 'necessary'],
  ['support', '지지하다', 'help'], ['clarity', '명확함', 'precision'], ['adapt', '적응하다', 'adjust'],
  ['observe', '관찰하다', 'watch'], ['explore', '탐구하다', 'examine'], ['improve', '개선하다', 'enhance'],
].map(([word, meaning, synonym], index) => ({ id: `sample-${index + 1}`, number: index + 1, word, chapter: index < 6 ? 'Week 1' : 'Week 2', day: 'Day 1', meanings: [meaning], synonyms: [synonym], partsOfSpeech: [''], details: index === 0 ? { example: 'Reading gives us insight into other lives.', exampleKo: '독서는 우리에게 다른 삶에 대한 통찰력을 준다.', exampleMeaning: '통찰력', exampleForm: 'insight' } : { example: '', exampleKo: '', exampleMeaning: '' } }))], [2, []]]);
const students = new Map([[1, [{ id: 10, name: '샘플 하늘', school: '샘플고등학교' }, { id: 11, name: '샘플 봄', school: '샘플고등학교' }]], [2, []]]);
const token = 'local-admin-demo-access';
const user = { id: 1, name: '미리보기', role: 'TEACHER', position: 'TEACHER', email: null, school: '샘플학원', classroom: null };
let child;
const api = createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (origin === 'http://localhost:8091' || origin === 'http://127.0.0.1:8091') res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Cache-Control', 'no-store');
  const reply = (data, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(status === 204 ? undefined : JSON.stringify(data)); };
  if (req.method === 'OPTIONS') return reply(null, 204);
  try {
    let body = '';
    for await (const chunk of req) { body += chunk; if (body.length > 5_000_000) return reply({ message: '샘플 요청이 너무 커요.' }, 413); }
    body = body ? JSON.parse(body) : {};
    const path = new URL(req.url, 'http://localhost').pathname;
    if (path === '/api/auth/admin-login' && req.method === 'POST') {
      if (body.name !== '미리보기' || body.phoneLast4 !== '1234' || body.adminPassword !== 'demo') return reply({ message: '샘플 로그인: 미리보기 / 1234 / demo' }, 401);
      return reply({ accessToken: token, refreshToken: 'local-admin-demo-refresh' });
    }
    if (path === '/api/auth/refresh') return body.refreshToken === 'local-admin-demo-refresh' ? reply({ accessToken: token }) : reply({ message: '샘플 로그인이 필요해요.' }, 401);
    if (req.headers.authorization !== `Bearer ${token}`) return reply({ message: '샘플 관리자 로그인이 필요해요.' }, 401);
    if (path === '/api/users/me') return reply(user);
    if (path === '/api/me/words') return reply(catalog.get(1));
    if (path === '/api/me/bookmarks') return reply([]);
    if (path === '/api/teacher/workspace/classrooms' || path === '/api/teacher/classrooms') {
      if (req.method === 'POST') { const id = Math.max(...classes.map(c => c.id)) + 1; classes.push({ id, name: body.name, code: 'NEW234', joinable: true, createdAt: '' }); catalog.set(id, []); students.set(id, []); return reply({ ...classes.at(-1), studentCount: 0 }, 201); }
      return reply(classes.map(c => ({ ...c, studentCount: students.get(c.id).length })));
    }
    const match = /^\/api\/teacher\/(?:workspace\/)?classrooms\/(\d+)(.*)$/.exec(path);
    if (!match) return reply({ message: '샘플 API에서 지원하지 않는 요청이에요.' }, 404);
    const id = Number(match[1]), rest = match[2], c = classes.find(c => c.id === id);
    if (!c) return reply({ message: '샘플 수업이 없어요.' }, 404);
    if (rest === '/words') {
      if (req.method === 'PUT') { if (JSON.stringify(body.baseWords) !== JSON.stringify(catalog.get(id))) return reply({ message: '다른 탭에서 샘플을 수정했어요. 다시 불러와 주세요.' }, 409); catalog.set(id, body.words); }
      return reply(catalog.get(id));
    }
    if (rest === '/students') return reply(students.get(id));
    const student = /^\/students\/(\d+)(\/classroom)?$/.exec(rest);
    if (student) { const list = students.get(id), index = list.findIndex(s => s.id === Number(student[1])); if (index < 0) return reply({ message: '학생 목록을 다시 불러와 주세요.' }, 409); if (student[2] && !students.has(body.classroomId)) return reply({ message: '수업을 선택해 주세요.' }, 404); const [person] = list.splice(index, 1); if (student[2]) students.get(body.classroomId).push(person); return reply(null, 204); }
    if (rest === '/code' && req.method === 'POST') c.code = 'NEW789';
    else if (!rest && req.method === 'PATCH') { if (typeof body.name === 'string') c.name = body.name; if (typeof body.joinable === 'boolean') c.joinable = body.joinable; }
    else if (!rest && req.method === 'DELETE') { classes.splice(classes.indexOf(c), 1); catalog.delete(id); students.delete(id); return reply(null, 204); }
    else return reply({ message: '샘플 API에서 지원하지 않는 요청이에요.' }, 404);
    reply({ ...c, studentCount: students.get(id).length });
  } catch { reply({ message: '샘플 요청을 처리하지 못했어요.' }, 400); }
});
api.on('error', error => { console.error('샘플 API를 시작하지 못했습니다:', error.message); process.exitCode = 1; });
api.listen(18091, '127.0.0.1', () => {
  console.log('\n샘플 관리자: http://localhost:8091/admin-login\n로그인: 미리보기 / 1234 / demo\n실제 서버·학생 데이터는 사용하지 않습니다. 종료: Ctrl+C\n');
  if (process.argv.includes('--api-only')) return;
  child = spawn(process.execPath, [resolve(dirname(require.resolve('expo/package.json')), 'bin/cli'), 'start', '--web', '--localhost', '--port', '8091', '--clear'], {
    cwd: root, stdio: 'inherit', env: { ...process.env, BROWSER: 'none', EXPO_PUBLIC_API_BASE_URL: 'http://localhost:18091', EXPO_PUBLIC_ADMIN_DEMO: 'true' },
  });
  child.on('exit', code => { api.close(); process.exitCode = code ?? 0; });
  child.on('error', error => { console.error(error.message); api.close(); process.exitCode = 1; });
});
function close() { child?.kill(); api.close(); setTimeout(() => process.exit(), 1500).unref(); }
process.on('SIGINT', close); process.on('SIGTERM', close);
