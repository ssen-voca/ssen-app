# 웹 화면 운영 배포

앱 웹 화면은 `npm run build:web`(Expo 정적 내보내기)이 만드는 **정적 파일(`dist/`)** 입니다. 서버가 아니라 정적 호스팅에 올립니다. 서버·DB 배포는 [ssen-server의 배포 가이드](https://github.com/ssen-voca/ssen-server/blob/develop/docs/deploy.md)를 보세요. 이슈 #38.

## 먼저 알아둘 것

- **서버 주소는 빌드할 때 번들에 박힙니다.** `EXPO_PUBLIC_API_BASE_URL`은 실행할 때 읽는 값이 아니라 빌드 결과(`dist`의 JS)에 들어가는 값이라서, 서버 주소가 바뀌면 **다시 빌드해서 올려야** 합니다. 호스팅 화면에서 변수만 바꿔 저장하는 것으로는 반영되지 않습니다.
- 변수를 안 넣고 빌드하면 `http://localhost:8080`이 박혀서, 배포된 화면이 학생 컴퓨터의 localhost로 요청을 보내 모든 API가 실패합니다. 배포 전에 변수가 들어갔는지 꼭 확인하세요.
- 유료 강의에 쓰는 화면이라 **Vercel Hobby 플랜(비상업용)은 쓰지 않습니다.** Vercel Pro 또는 Cloudflare Pages를 쓰세요. Cloudflare 무료 플랜의 상업적 이용 가능 여부는 약관으로 직접 확인하세요.

## 설정값

| 항목 | 값 |
|---|---|
| 빌드 명령 | `npm run build:web` |
| 출력 폴더 | `dist` |
| 환경변수(빌드용) | `EXPO_PUBLIC_API_BASE_URL` = 운영 서버 주소(예: `https://….up.railway.app`, 슬래시로 끝내지 않습니다) |
| 배포 브랜치 | `develop` (머지될 때마다 자동 빌드·배포) |
| Node | 20 이상 |

### Vercel Pro

저장소에 `vercel.json`이 있어서 빌드 명령·출력 폴더·새로고침 대체 경로(`/index.html`)가 이미 설정돼 있습니다. 프로젝트의 Production Branch를 `develop`으로 두고 **Environment Variables**에 `EXPO_PUBLIC_API_BASE_URL`(Production)만 넣으면 됩니다.

### Cloudflare Pages

**Workers & Pages → Create → Pages → Connect to Git**으로 저장소를 연결하고, 위 표의 빌드 명령·출력 폴더를 넣고 **Variables**에 `EXPO_PUBLIC_API_BASE_URL`을 추가합니다. 이 프로젝트는 `404.html`이 없는 단일 페이지 앱이라 알 수 없는 경로가 `index.html`로 연결돼야 하는데, 배포 뒤 아래 "배포 후 확인"의 새로고침 항목으로 실제로 되는지 확인하세요.

## 서버와 맞추기

1. 서버를 먼저 배포하고 공개 주소를 얻습니다(서버 가이드 참고).
2. 위 주소를 `EXPO_PUBLIC_API_BASE_URL`에 넣고 웹을 배포합니다.
3. 웹의 최종 주소(예: `https://내앱.example.com`)를 서버의 `CORS_ALLOWED_ORIGINS`에 넣고 서버를 다시 배포합니다. 슬래시로 끝내지 않고, 주소가 여러 개면 쉼표로 구분합니다.

서버 주소나 웹 주소가 바뀌면 2~3번을 다시 합니다.

## 로컬에서 운영과 같게 빌드해 보기

```bash
EXPO_PUBLIC_API_BASE_URL=https://서버주소 npx expo export -p web --clear
grep -rl '서버주소' dist   # 파일이 나와야 합니다
```

`--clear`를 빼면 이전 빌드 캐시 때문에 새 주소가 반영되지 않을 수 있습니다(실제로 확인한 현상). 호스팅의 새 빌드는 캐시 없이 시작하므로 보통 문제가 없습니다.

## 배포 후 확인

- [ ] 웹 주소를 열어 홈 화면이 보인다
- [ ] 브라우저 개발자 도구 Network 탭에서 API 요청이 `localhost`가 아니라 운영 서버 주소로 나간다
- [ ] 교사 계정으로 로그인된다(CORS 오류가 없다)
- [ ] `/study` 같은 하위 경로를 주소창에 직접 입력하거나 새로고침해도 화면이 열린다
- [ ] 학생 계정으로 가입 → 참여 코드로 수업 참여 → 교사가 올린 단어가 보인다

## iPhone 홈 화면 앱 설치·재설치

`public/index.html`에 iOS 설치 메타 태그와 manifest 연결을 두고, `public/manifest.webmanifest`에 `display: "standalone"`, 시작 주소(`/`), 앱 범위(`/`)를 설정합니다. Expo의 `web.output: "single"` 설정과 기존 SPA 라우팅은 유지합니다. 홈 화면 아이콘은 기존 `assets/icon.png`를 바탕으로 만든 180px Apple Touch 아이콘과 192px/512px manifest 아이콘을 사용합니다.

1. 변경 사항을 배포 브랜치(`develop`)에 반영하고 Vercel 배포가 **Ready**인지 확인합니다. 운영 API 환경변수는 기존 값을 유지합니다.
2. 배포 주소의 `/manifest.webmanifest`가 HTML 대신 JSON으로 열리고, `/apple-touch-icon.png`, `/icons/icon-192.png`, `/icons/icon-512.png`가 이미지로 열리는지 확인합니다.
3. iPhone에 이전 홈 화면 아이콘이 있다면 아이콘을 길게 눌러 삭제합니다. 삭제 전에 서버에 저장하지 않은 단어 등 로컬 데이터가 있는지 확인하세요. 재설치 후 다시 로그인해야 할 수 있습니다.
4. iPhone **Safari**에서 최종 HTTPS 운영 주소의 루트(`/`)를 열고 새로고침합니다. 메신저 내부 브라우저나 매번 바뀌는 Preview 주소 대신 계속 사용할 운영 도메인을 사용합니다.
5. Safari의 **공유 → 홈 화면에 추가**를 누릅니다. **웹 앱으로 열기(Open as Web App)** 옵션이 표시되면 켜고, 앱 이름과 아이콘을 확인한 뒤 추가합니다.
6. Safari 탭 대신 **홈 화면의 SSEN VOCA 아이콘**을 눌러 실행합니다. 주소창과 Safari 하단 툴바가 없어야 합니다. iPhone 상태 표시줄과 홈 인디케이터는 정상적으로 표시됩니다.

설치 정보를 이전 것으로 계속 표시한다면 Safari 탭과 홈 화면 앱을 완전히 닫고 위 절차를 다시 진행합니다. Safari 웹사이트 데이터 전체 삭제는 로그인과 로컬 단어를 지울 수 있으므로 기본 재설치 과정에는 포함하지 않습니다.

### iPhone 실기기 확인

- [ ] 홈 화면 아이콘에서 실행할 때 주소창·Safari 하단 툴바가 없다
- [ ] 노치·Dynamic Island와 상단 제목이 겹치지 않고, 하단 메뉴가 홈 인디케이터 위에 표시된다
- [ ] 402px보다 넓은 iPhone에서도 고정 높이 프레임 없이 화면 높이를 채운다
- [ ] 가로 방향에서도 좌우 safe-area 바깥으로 버튼·텍스트가 잘리지 않는다
- [ ] 홈 → 학습 → MY VOCA → 내 정보 이동, 로그인·로그아웃, 단어 추가·수정이 동작한다
- [ ] 앱을 닫고 다시 열어 로그인 상태와 서버에 저장한 단어를 확인한다
- [ ] 핀치·더블탭 및 검색·로그인 입력칸을 터치해도 페이지가 확대되지 않는다
- [ ] 마스킹된 단어·뜻을 길게 누를 때 iOS 돋보기·텍스트 선택·메뉴 없이 해당 내용만 보이고, 손을 떼면 다시 가려진다
- [ ] 앱을 새로 열면 단어·뜻·전체 토글이 모두 켜지고, 이전에 가림 설정을 사용했어도 전체 표시로 시작한다
- [ ] 가려진 항목은 짧게 누르거나 길게 누른 후 손을 떼도 학습 화면으로 이동하지 않는다. 보이는 항목은 짧게 눌러 학습으로 이동한다
- [ ] 마스킹 영역에서 스크롤을 시작해도 화면이 이동하며, 학습 화면의 좌우 밀기와 누르는 동안 뜻·동의어 보기가 동작한다
- [ ] 학습 뜻 카드의 숫자·뜻 글자·오른쪽 빈 공간을 각각 누른 뒤 떼면, 동의어가 고정되지 않고 바로 뜻으로 돌아온다(Chrome 터치 포함)

페이지 확대는 viewport와 `touch-action`으로 제한합니다. 마스킹·학습 누르기 영역은 `data-hold-to-reveal`을 통해 내부 텍스트의 선택과 iOS callout을 막습니다. `touchstart` 전체 취소는 사용하지 않아 스크롤과 기존 탭·길게 누르기를 유지합니다. 입력칸의 편집·복사·붙여넣기는 그대로 사용할 수 있습니다.

같은 누르기 영역의 자식 요소는 `pointer-events: none`으로 두어 터치 대상이 카드의 `Pressable`에 고정되도록 합니다. 뜻을 동의어 칩으로 교체할 때 터치 시작 대상이 사라져 Chrome의 `touchend`가 전달되지 않는 현상을 방지합니다.

별도 서비스 워커나 API 응답 캐시는 추가하지 않았습니다. 학습 데이터와 로그인 API는 기존처럼 네트워크가 필요합니다. iPhone의 standalone 실행·safe-area 최종 검증은 실제 기기에서 진행합니다.

참고: [Expo 단일 페이지 PWA 설정](https://docs.expo.dev/guides/progressive-web-apps/), [Apple 홈 화면 웹앱 설정](https://developer.apple.com/library/archive/documentation/AppleApplications/Reference/SafariWebContent/ConfiguringWebApplications/ConfiguringWebApplications.html).
