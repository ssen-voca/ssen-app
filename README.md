# ssen-app

쎈슬기 단어장 — 영단어 학습 앱 (React Native + Expo, 지금은 웹 우선)

수능 영어 어휘를 **차시별 단어장과 문맥 예문**으로 익히는 영단어 학습 앱입니다. Expo/React Native로 만들었고 지금은 웹을 우선으로 개발합니다.

## 기술 스택

| 영역 | 선택 |
| --- | --- |
| 프레임워크 | React Native + Expo SDK 57 (TypeScript) |
| 네비게이션 | Expo Router |
| 제스처 | react-native-gesture-handler |
| 로컬 저장 | AsyncStorage |
| 테스트 | Jest (jest-expo) |

## 개발 환경 준비

```bash
npm install
npm run web        # 브라우저에서 확인 (웹 우선)
npm test           # 단위 테스트
npm run typecheck  # 타입 검사
npm run build:web  # dist/ 에 정적 웹 결과물 생성
```

지금은 웹을 우선합니다. 네이티브 빌드(iOS/Android)는 이후 단계에서 다룹니다.

## 수업 참여

학생은 내 정보 → `수업 참여하기`에서 선생님께 받은 6자리 참여코드를 입력해 수업에 들어가고, 그 수업의 교사 단어장을 함께 봅니다 (#35). 코드를 5번 틀리면 5분간 잠깁니다. 자세한 내용은 [스펙](docs/superpowers/specs/2026-11-22-join-classroom.md).

수업에서 나가려면 내 정보 → `수업 나가기`를 누르고 확인 화면에서 한 번 더 확인합니다 (#46). 내가 만든 단어와 북마크는 그대로이고, 같은 참여코드로 다시 들어오면 선생님 단어가 돌아옵니다. [스펙](docs/superpowers/specs/2026-11-25-leave-classroom.md)

## 회원 탈퇴

학생은 내 정보 → `회원 탈퇴`에서 휴대폰 번호 뒤 4자리를 입력해 계정을 지웁니다. 계정·북마크·내가 만든 단어가 삭제되고 되돌릴 수 없습니다 (#47). 자세한 내용은 [스펙](docs/superpowers/specs/2026-11-25-account-withdrawal.md).
## 올린 단어 관리

교사는 내 정보 → `올린 단어 관리`에서 수업을 고르고, 올린 단어를 차시별로 보며 고치거나 지울 수 있습니다. 엑셀 올리기에서는 `이 파일에 없는 단어는 지우기`로 차시 단위 교체도 됩니다 (#44). 자세한 내용은 [스펙](docs/superpowers/specs/2026-11-25-teacher-word-management.md).

## 수업 관리

교사는 내 정보 → `수업 관리`에서 수업 이름을 바꾸고, 참여를 닫거나 열고, 참여 코드를 다시 만들고, 학생을 내보내고, 수업을 지울 수 있습니다 (#45). 자세한 내용은 [스펙](docs/superpowers/specs/2026-11-25-teacher-classroom-management.md).

## 홈 화면에 추가 (웹 앱)

앱(iOS·Android)이 나오기 전까지는 웹을 홈 화면에 추가해 앱처럼 쓸 수 있습니다. 아이폰은 Safari의 공유 → **홈 화면에 추가**, 갤럭시는 Chrome 메뉴 → **홈 화면에 추가**입니다. 주소창 없이 열리고 이름은 "독해 VOCA"로 보입니다.

- 설정 파일: `public/manifest.webmanifest`(이름·색·아이콘), `public/index.html`(웹 `<head>` 템플릿: 매니페스트 연결, 아이폰용 아이콘·이름). `expo export -p web`이 `public/` 폴더를 그대로 `dist/`에 복사하고 `public/index.html`을 템플릿으로 씁니다.
- 아이콘(`public/apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`)은 상단 바의 "V" 로고를 키운 **임시 아이콘**입니다. 정식 앱 아이콘(#61)이 나오면 같은 이름으로 바꿉니다.

## 서버

API 서버는 별도 저장소에 있습니다 → [ssen-server](https://github.com/ssen-voca/ssen-server)

## 배포

웹 화면 운영 배포(호스팅 설정, 서버 주소·CORS 맞추기)는 [docs/deploy.md](./docs/deploy.md)를 보세요.

## 기여 방법

브랜치·커밋·PR 규칙은 [CONTRIBUTING.md](./CONTRIBUTING.md)를 반드시 읽고 따라주세요.
`main`, `develop`에는 직접 push할 수 없으며 모든 작업은 이슈 → 브랜치 → PR 순서로 진행합니다.
