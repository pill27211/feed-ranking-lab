# 기여 가이드 (Contributing)

feed-ranking-lab에 관심 가져주셔서 감사합니다. 이 프로젝트는 여행하게(Align)의 실시간 랭킹 시스템을 출발점으로, **NestJS · TypeScript · TypeORM**을 함께 익히며 발전시키는 **학습·기여형** 저장소입니다. 큰 기능부터 오타 수정까지 환영합니다.

## 기여 흐름

1. **Issue 먼저** — 새 기능이나 큰 변경은 코드보다 [Issue](../../issues)를 먼저 열어 방향을 맞춥니다. **폴더 구조·인터페이스·의존성은 이 단계에서 합의**합니다. (오타·문서 수정 같은 사소한 건 바로 PR도 괜찮습니다.)
2. **브랜치** — `feat/...`, `fix/...`, `docs/...` 형태로 작업 브랜치를 만듭니다.
3. **PR(Pull Request)** — 브랜치를 `main`으로 PR합니다. 무엇을·왜 바꿨는지 설명과 관련 Issue 번호(`Closes #12`)를 적어주세요.
4. **리뷰 → 머지** — 리뷰 코멘트를 반영하면 메인테이너가 머지합니다.

> 저장소에 쓰기 권한이 없으면 **Fork**해서 본인 저장소에 push한 뒤 PR을 엽니다. 협업자로 초대받았다면 바로 브랜치를 push하면 됩니다.

의견 수렴 창구:
- **Issues** — 기능 제안·버그. 👍 리액션으로 찬반을 표현할 수 있습니다.
- **Discussions** — 정답 없는 큰 설계 논의(예: 랭킹 산식 개편).
- **PR 리뷰** — 누구나 남의 PR에 코멘트할 수 있습니다.

최종 머지 결정은 메인테이너가 합니다 — 토론은 열되 방향은 한 명이 정리하는 구조입니다.

## 개발 환경

```bash
cp .env.example .env
docker compose up --build     # mysql · redis · api(:3000) · worker
bash scripts/demo.sh          # 전체 흐름 시연
```

코드만 검증하려면:

```bash
npm install
npm run typecheck && npm run build
```

## 코드 컨벤션

- **언어**: TypeScript. `any` 남발 금지, `strictNullChecks` 준수.
- **네이밍**: 함수·변수·클래스는 **카멜/파스칼케이스**, **DB 컬럼·SQL 식별자는 스네이크케이스**(엔티티 필드도 DB에 맞춰 스네이크).
- **프로세스 경계**: API 전용 코드는 기능 모듈(`*.module.ts`, 컨트롤러/서비스), 워커 전용은 `*-worker.module.ts`(프로세서/스케줄러)로 분리합니다. 새 기능도 이 경계를 지켜주세요.
- **점수 산식은 SSOT** — `src/ranking/ranking.service.ts` 한 곳에만 둡니다. 복제 금지.

## PR 체크리스트

- [ ] `npm run typecheck && npm run build` 통과
- [ ] (해당 시) `docker compose up` + `bash scripts/demo.sh`로 동작 확인
- [ ] 관련 Issue 링크(`Closes #N`)

## 외부 유료 API를 쓰는 기여 (중요)

LLM(시드 생성기·모더레이션 등)처럼 **유료 API 키가 필요한 기능**은 아래 원칙을 반드시 지켜주세요.

1. **필수 의존으로 만들지 않는다** — 키가 없어도 프로젝트 본체(데모·랭킹·검색)는 그대로 돌아가야 합니다.
2. **BYO 키 (Bring Your Own Key)** — 키는 `.env`로 각자 주입하고 사용 요금은 각자 부담합니다. **키를 저장소에 커밋하지 않습니다**(`.env`는 이미 무시됨).
3. **무료 폴백 제공** — 유료 경로에는 반드시 무료 대안을 함께 둡니다.

예) 시드 생성기:

```bash
npm run seed          # 템플릿 기반, 키 불필요 — 기본
npm run seed -- --ai  # LLM 사용, 본인 API 키 필요 — 선택
```

## 행동 규약

서로 존중해주세요. 리뷰는 코드에 대한 것이지 사람에 대한 것이 아닙니다. 🙂
