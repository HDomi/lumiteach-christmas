# 루미의 소원 트리 (Lumi Wish Tree)

루미티치 연말 크리스마스 이벤트 사이트. 구성원이 받고 싶은 선물을 등록하면 트리에 오너먼트로 걸리고, 행사 당일 TV 화면에서 선물을 추첨한다.

- 프론트: Vite + Vue 3 + TypeScript, 배경은 three.js (눈 내리는 동화 마을 골목 + 멀리 에펠탑), 트리는 SVG 플랫 일러스트
- 백엔드: Firebase Realtime Database + Authentication (무료 Spark 플랜)
- 배포: GitHub Pages (`https://hdomi.github.io/lumiteach-christmas/`)

## 화면

| 경로 | 누가 | 내용 |
|---|---|---|
| `/` | 참여자 · TV · 어드민 | 트리, 등록 개수, D-day, 소원 걸기 (그 외에는 초대 안내) |
| `/join/{초대코드}` | 누구나 | 실명 · 닉네임 · PIN 으로 참여 / 다른 기기에서 닉네임 + PIN 으로 이어하기 |
| `/register` | 참여자 | 선물 등록 (상품명 · 가격 · 링크 · 이미지 · 메시지 · 오너먼트 · 익명) |
| `/gifts`, `/gifts/{id}` | 참여자 · TV · 어드민 | 전체 목록 · 내 소원 · 상세 |
| `/guide` | 누구나 | 행사 안내 · 모금액 표 |
| `/tv/{TV코드}` | TV | 큰 트리, 새 소원 알림, 초대 QR, 추첨 연출 (오너먼트가 떨어지며 선물 카드가 비싼 순으로 세워짐) |
| `/admin` | 어드민 | 상단 **관리자** 메뉴 → 비밀번호 화면. 선물 · 참여자 · 초대/TV 링크 · 설정 · 예산 · 추첨 |

## 처음 한 번: Firebase 준비

로그인 화면은 없다. 페이지가 열리면 Firebase 가 기기마다 익명 ID 를 몰래 발급하고, 보안 규칙이 그 ID 로 참여자 · TV · 어드민을 구분한다.

1. [Firebase 콘솔](https://console.firebase.google.com)에서 프로젝트를 만든다 (Google Analytics 꺼도 됨).
2. **Authentication → 로그인 방법**에서 **익명**만 켠다.
3. **Realtime Database** 를 만든다 (잠금 모드로 시작).
4. **프로젝트 설정 → 웹 앱 추가**로 구성값을 받는다.
5. **프로젝트 설정 → 서비스 계정 → 새 비공개 키 생성**으로 키 JSON 을 받는다 (Actions 가 규칙 · 비밀번호를 배포할 때 씀).

## 배포 (GitHub Pages + Actions)

1. 저장소 **Settings → Pages → Source** 를 `GitHub Actions` 로.
2. **Settings → Secrets and variables → Actions**
   - **Secrets** (Variables 에 넣어도 됨): `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_DATABASE_URL`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`
   - **Secrets**: `ADMIN_PASSWORD` (어드민 비밀번호, 6자 이상), `FIREBASE_SERVICE_ACCOUNT` (5번 키 JSON 전체)
   - 웹 구성값은 시크릿에 넣어도 빌드 결과물(공개 JS)에는 들어간다. 원래 공개돼도 되는 값이라 괜찮다.
3. `main` 에 머지되면 `.github/workflows/deploy.yml` 이
   - 보안 규칙을 배포하고, `ADMIN_PASSWORD` 를 DB 의 `config/adminPassword` 에 써 넣는다 (이 경로는 규칙상 아무도 못 읽음)
   - 사이트를 빌드해 Pages 에 올린다. 비밀번호는 빌드 결과물에 들어가지 않는다.
4. 사이트에서 **관리자 메뉴 → 비밀번호** 로 들어가 **설정** 탭에서 마감일 · 가격 상한 · 1인당 개수를 저장하고, **초대 · TV 링크** 탭에서 초대 링크를 만들어 공유한다.

> 설정을 한 번은 저장해야 1인당 개수 제한에 쓰는 슬롯 목록(`settings/allowedSlots`)이 만들어진다.
> 비밀번호를 바꾸려면 시크릿을 바꾸고 Actions 를 다시 돌리면 된다 (또는 콘솔에서 `config/adminPassword` 를 직접 수정). 바뀌는 즉시 기존 어드민 기기도 권한을 잃는다.

## 로컬 개발

```bash
npm install
npm run dev              # http://localhost:5173
```

개발 서버도 **실제 Firebase(운영 DB)** 에 붙는다. 목업 · 에뮬레이터 데이터는 없다.
`.env.example` 을 `.env.local` 로 복사해 Firebase 웹 앱 구성값을 채운다 (콘솔 > 프로젝트 설정, 또는 배포 사이트와 같은 값).
개발 중에 바꾼 데이터는 운영 사이트에 그대로 보이니 조심한다.

## 검사

```bash
npm run typecheck
npm run test:rules       # 보안 규칙 테스트 (테스트 전용 에뮬레이터를 잠깐 띄워 실행, 실 DB 는 건드리지 않음)
npm run build
```

## 데이터 · 권한 요약

보안 규칙은 `scripts/build-rules.mjs` 에서 만든다 (`npm run rules` → `database.rules.json`).

- 어드민 = 이 기기가 `adminSessions/{기기ID}` 에 적은 값이 `config/adminPassword` 와 같을 때. 틀린 비밀번호는 저장 자체가 거부된다.
- 초대 링크로 참여한 사람 · 켜진 TV 링크로 연 기기 · 어드민만 선물을 볼 수 있다.
- 선물 등록: 등록 열림 · 마감 전 · 가격 상한 이하 · http(s) 링크 · 1인당 개수 이내 · 본인 닉네임(또는 익명)일 때만.
- 실명 · PIN 은 어드민만 읽는다. 익명 선물은 등록자 연결(`giftOwners`)도 어드민만 본다.
- 수정 · 삭제 · 구매 확정 · 설정 · 추첨 시작은 어드민만. 추첨 무대(`draw/stage`)는 어드민이 열고 TV 가 따라 연출한다.
- 트리의 오너먼트는 사람 것이다 (선물과 1:1). 참여할 때 고른 오너먼트가 `members/{id}/ornament` 에 저장되고, 소원을 걸면 선물에 그대로 복사된다.
- 이미지는 Cloud Storage 대신 브라우저에서 360px WebP 로 줄여 DB 에 저장한다 (Spark 플랜은 Storage 불가).
