# ⚡ feed-ranking-lab

**여행하게(Align) 커뮤니티의 실시간 랭킹 시스템**을 출발점으로, **NestJS · TypeScript · TypeORM**을 익히며 계속 발전시켜 나가는 학습·기여형 프로젝트입니다. `docker compose up` 한 줄이면 누구나 전체 파이프라인(HTTP 요청 → Redis → BullMQ 워커 → 랭킹 반영)을 직접 돌려볼 수 있습니다.

<!-- 데모 GIF: 봇으로 트래픽을 뿌리는 동안 피드가 실시간 재정렬되는 장면(440px·10fps·~22초). 파일은 docs/demo.gif 에 둔다. -->
<p align="center">
  <img src="docs/demo.gif" alt="실시간 랭킹 데모 — 봇 트래픽 아래 피드가 실시간으로 재정렬된다" width="440">
  <br/>
  <em>봇이 조회·좋아요·댓글·신고를 뿌리는 동안 순위가 실시간으로 재정렬되는 모습.<br/>
  이 데모 대시보드는 랭킹 변화를 <b>눈으로 보이게</b> 하려고 1.5초마다 자동 갱신합니다 — 실제 서비스 피드는 눈앞에서 재정렬되지 않고 새로고침 시점에 반영되므로, 이 GIF는 <b>랭킹이 어떻게 움직이는지 시각화한 자료</b>입니다.</em>
</p>

> 🖥️ **라이브 대시보드** — `docker compose up` → [`localhost:3000`](http://localhost:3000) 에서 직접 돌려봅니다. (아래 [실행](#실행))
> 📖 원 설계·수식 유도 → **[실시간 랭킹 시스템 — ZSET과 마이크로 배치](https://yeohaenghage.kr/backend/post_ranking/)**
> 📊 이 구조를 뒷받침하는 벤치마크 → **[write-path-bench](https://github.com/pill27211/write-path-bench)** (처리량 **4.03×↑**, p99 **−64%**)

---

## 이 프로젝트의 성격

- **시작점** — 제가 프로덕션에서 직접 설계·구축했던 랭킹 시스템의 **핵심 로직·Redis 자료구조·데이터 흐름**을 뼈대로 삼습니다. 그래서 단순 예제가 아니라 **실제로 돌아갔던 구조**에서 출발합니다.
- **발췌 + 축소** — 인증·알림·외부 인프라 등 실서비스 부속은 걷어내고, **돌려볼 수 있는 데모로 축소**했습니다. (무엇을 남기고 뺐는지는 아래 [실서비스에서 발췌 → 데모로 축소](#실서비스에서-발췌--데모로-축소)에 명시.)
- **학습 & 기여** — Express로 짰던 원본을 **NestJS + TypeScript + TypeORM**로 재구성하며 이 도구들을 익히는 중입니다. 계속 발전시킬 예정이고, 기여도 환영합니다. ([로드맵](#로드맵) 참고)

<details>
<summary><b>왜 스택을 바꿨나 (Express → NestJS · TypeScript · TypeORM)</b></summary>

<br/>

원본은 Express(JavaScript)로, 대부분 **직접 짠 수동 DI**와 손으로 설계한 레이어 구조였습니다. 그러다 보니 비즈니스 로직이 한 파일에 수백~천 줄씩 쌓이기도 했고, 정해진 뼈대가 없어 **만드는 사람·상황마다 구조가 제각각**이 되기 쉬웠습니다.

**NestJS**는 모듈·프로바이더·DI·데코레이터로 **구조와 디자인 패턴이 프레임워크 차원에서 통일**돼 있습니다. 그 정형화된 방식을 직접 경험해보고 싶어 옮겼고, 마침 이 프로젝트의 워커(`@Processor`)·스케줄러(`@Cron` / `@Interval`)가 데코레이터와 잘 맞아떨어졌습니다. 겸사겸사 **TypeScript**(타입 안정성)와 **TypeORM**(엔티티를 스키마 SSOT로, 리포지토리 패턴)도 함께 익히는 중입니다 — 단, 원자적 증감·서브쿼리처럼 **정합성이 중요한 쿼리는 raw SQL로** 남겨뒀습니다.

</details>

## 아키텍처

**API 서버**와 **워커 서버**를 별도 프로세스(컨테이너)로 분리했습니다 — 실서비스(Align)의 main/worker 분리를 그대로 재현. API는 큐에 작업만 넣고 즉시 응답하고, 워커가 큐를 소비해 실제 처리·랭킹 갱신·스케줄링을 담당합니다.

```mermaid
flowchart LR
  C["클라이언트"]

  subgraph API["API 프로세스 (main.ts)"]
    CTRL["Controllers<br/>Posts · Search · Sync"]
  end

  subgraph WORKER["워커 프로세스 (worker.ts)"]
    PP["PostProcessor<br/>좋아요 · 댓글 · 신고"]
    SP["SearchProcessor<br/>역색인"]
    YP["SyncProcessor<br/>심야 동기화"]
    MB["MicroBatchService<br/>Interval 10s · 분산 락"]
    RS["RankingService<br/>점수 SSOT"]
  end

  C -->|"조회 / 좋아요 / 댓글 / 신고"| CTRL
  CTRL -->|"HLL 터치 · dirty 표시"| R[("Redis<br/>HLL · ZSET · Set")]
  CTRL -->|"작업 위임"| Q["BullMQ 큐"]

  Q --> PP
  Q --> SP
  Q --> YP

  PP --> RS
  YP -->|"동일 산식 재사용"| RS
  MB --> RS
  RS --> R
  RS --> DB[("MySQL / TypeORM")]
  YP -->|"trending_score 영구화"| DB
  CTRL -.->|"Top-1000 밖 폴백"| DB
```

**핵심 원칙: API는 무거운 일을 하지 않는다.** 조회는 Redis 버퍼 + 마이크로배치로, 좋아요·댓글·신고는 큐를 통해 워커 프로세스로 위임하고 즉시 응답합니다.

## 동작 흐름

| 액션 | 컨트롤러(즉시) | 백그라운드 |
|---|---|---|
| **조회** | `PFADD` 유니크 판정 → 첫 조회면 `INCR` 버퍼 + dirty Set 표시 | `MicroBatchService`가 10초마다 점수 갱신 |
| **좋아요** | 큐잉만 | `PostProcessor`: `post_likes` 반영 + `updateTrendingRank` |
| **댓글** | 본문 INSERT + 고유작성자 Set | `PostProcessor`: `comment_count`↑ + 점수 갱신 |
| **신고** | 큐잉만 | `PostProcessor`: 멱등 `COUNT(*)` 동기화 + 페널티 강등 |
| **검색** | 역색인 `ZINTERSTORE` 교집합 → DB 조회 | `SearchProcessor`가 작성 시 인덱싱 |

### 트렌딩 점수 (`src/ranking/ranking.service.ts`)
```
score = log10(참여도 · (1 − 신고페널티))  +  (경과초 − 기준점) / 43200
        └ 로그 스케일: 메가히트 억제        └ 선형 시간감쇠: 12시간 주기
```
- **참여도** = `좋아요×3 + 고유댓글작성자×5 + 조회×1` (댓글은 `comment_count`가 아니라 **고유 작성자 수** → 도배 방지)
- **신고 페널티** = 베이지안 라플라스 스무딩(α=100), 악성 비율 15% 도달 시 완전 차단
- **Cold-start** = 참여 3점 미만이면 감점(순수 새 글의 무조건 최상단 진입 방지)

`RankingService`는 **실시간(`PostProcessor`)과 심야 배치(`SyncProcessor`)가 함께 주입받는 단일 Provider(SSOT)**입니다 — 두 경로의 점수가 구조적으로 어긋날 수 없습니다.

> 📖 이 산식의 설계 배경·수식 유도 과정은 블로그에 자세히 → **[실시간 랭킹 시스템 — ZSET과 마이크로 배치](https://yeohaenghage.kr/backend/post_ranking/)**

## 실행

```bash
cp .env.example .env
docker compose up --build
```
`mysql` · `redis` · `api`(:3000) · `worker` 4개 컨테이너가 뜹니다. 테이블은 TypeORM `synchronize`로 최초 기동 시 자동 생성됩니다.

> 🖥️ **[`localhost:3000`](http://localhost:3000) → 라이브 대시보드.** 여행하게 커뮤니티 UI를 재현한 데모 클라이언트로, **피드가 실시간으로 재정렬**됩니다. 글 작성(＋)·좋아요·댓글(상세 화면)·신고·역색인 검색·무한 스크롤·심야 동기화(⋮ 메뉴)까지 브라우저에서 다 해볼 수 있습니다.
>
> 🧭 API 명세는 **[`/docs`](http://localhost:3000/docs)** (Swagger · OpenAPI 스펙은 `/docs-json`).

### 한 번에 시연
```bash
bash scripts/demo.sh
```
게시글 생성 → 조회/좋아요/댓글/신고 → (마이크로배치 대기) → 인기 피드·검색 조회 → 심야 동기화 트리거까지 순서대로 보여줍니다. **`worker` 로그**에서 점수 변화(`❤️/💬/🚨`, `micro-batch`, `nightly sync done`)를 확인할 수 있습니다 — API가 넣은 작업을 워커가 소비하는 게 그대로 보입니다.

### 봇으로 트래픽 생성 (선택)
N명의 가상 유저가 조회·좋아요·댓글·신고·작성을 무작위로 뿌려 피드를 살아있게 만듭니다. 유료 API·키 불필요 — 가벼운 부하 생성기도 겸합니다.
```bash
node scripts/bot.js --users 20 --rate 400
```

### curl로 직접 호출
대부분은 대시보드와 `/docs`(Swagger)로 충분합니다. 자동화·스크립트용 핵심 몇 개만:
```bash
# 게시글 생성 (작성 시 검색 인덱싱)
curl -X POST localhost:3000/posts -H 'Content-Type: application/json' \
  -d '{"user_id":1,"content":"제주 게스트하우스 동행 구해요","label_index":1}'

# 인기 랭킹(ZSET 실시간 점수) / 역색인 검색
curl "localhost:3000/ranking"
curl "localhost:3000/search?q=제주"
```
전체 엔드포인트는 **`/docs`** 참고.

## 구조 (NestJS 모듈)

API 프로세스와 워커 프로세스가 **공용 인프라(`InfraModule`)와 기능 모듈을 공유**하되, 컴포지션 루트에서 각자 필요한 것만 조립합니다.

```
src/
├── main.ts                 # ① API 엔트리 → ApiModule
├── worker.ts               # ② 워커 엔트리 → WorkerModule
├── api.module.ts           #   API 조립: 컨트롤러 + 큐 프로듀서
├── worker.module.ts        #   워커 조립: 프로세서 + 스케줄러
├── infra.module.ts         #   공용: Config · TypeORM · BullMQ · Redis
├── entities/               #   TypeORM 엔티티 = 스키마 SSOT
├── posts/                  # [API] 처리 시작점 (컨트롤러 · 서비스 · DTO)
├── search/                 # [API] search.module (조회)  · [워커] search-worker.module (역색인)
├── sync/                   # [API] 수동 트리거  · [워커] sync-worker.module (@Processor + @Cron)
└── ranking/                # ★ 랭킹 코어
    ├── ranking.service.ts       #   점수 SSOT (양 프로세스 공유 가능, 실사용은 워커)
    ├── ranking.module.ts        #   RankingService 제공
    ├── post-worker.module.ts    # [워커] PostProcessor + MicroBatchService
    ├── post.processor.ts        #   @Processor('postQueue') — 좋아요·댓글·신고
    └── micro-batch.service.ts   #   @Interval — 10초 마이크로배치(분산 락)

public/index.html           # 라이브 대시보드 (여행하게 UI 재현 — API가 / 에 정적 서빙)
scripts/demo.sh · bot.js    # 전체 흐름 시연 · 무작위 활동 봇
```

## 실서비스에서 발췌 → 데모로 축소

"무엇이 진짜이고 무엇을 데모용으로 타협했는지"를 분명히 밝혀둡니다.

### ✅ 실서비스 그대로 (랭킹의 본질)
**API 서버 / 워커 서버 프로세스 분리** · HyperLogLog 터치 집계 · 마이크로배치(분산 락) · 트렌딩 점수 수식 · ZSET Top-1000 · 고유 작성자 수(SCARD)+폴백 · 신고 멱등 `COUNT(*)` · 역색인 검색 · 심야 동기화(`trending_score` 영구화)

### 🔧 데모를 위해 타협/제외
| 제외·단순화 | 이유 |
|---|---|
| **인증 미들웨어**(JWT·MFA) | 랭킹 로직과 직교. `user_id`를 직접 받아 흐름에 집중 |
| **알림**(FCM·좋아요/댓글 알림) | 점수 계산과 무관 → 워커에서 생략 |
| **공개범위·차단 필터** | 조회 권한 로직으로 랭킹 산정과 분리 가능 |
| **외부 인프라**(AWS·nginx·ElastiCache/Sentinel·Prometheus/Grafana) | 로컬 `docker compose`로 대체 |
| **message·upload 서버** | 실서비스는 4서버(main/message/upload/worker)였으나 랭킹 경로인 **API·워커 2프로세스만** 재현(분리 구조는 유지) |
| **대댓글·핀·팔로우·MongoDB·S3** | 랭킹과 무관한 도메인 |

### ✍️ 정리하며 개선한 것
실서비스에선 점수 산식이 두 워커에 **중복**돼 신고 페널티가 미세하게 어긋났는데, 여기선 **단일 `RankingService`(SSOT)**로 통합해 실시간/심야 점수를 구조적으로 일치시켰습니다.

## 로드맵

계속 발전시킬 방향입니다. 기여 환영 — 아래에서 골라 이슈/PR 주셔도 좋습니다. 크게 **구조 개선 · 기능 확장 · AI 실험 · 품질/관측성** 네 갈래입니다.

<details>
<summary><b>전체 로드맵 펼쳐보기</b></summary>

<br/>

**구조 개선**
- [ ] **랭킹 구조·산식 개선** — 시간감쇠·페널티 파라미터 튜닝, 카테고리별 점수 정규화 등
- [ ] **검색 역색인 개선** — 형태소 분석기 도입(현재는 공백 토크나이즈), n-gram·동의어 처리 등
- [ ] **활동/시드 봇 고도화** — 기본 템플릿 봇(`scripts/bot.js`, 무료·키 불필요)은 동작. 시나리오 가중치·시간대별 트래픽 패턴·부하 프로파일링 등으로 더 현실적인 트래픽 생성으로 개선 여지

**기능 확장**
- [ ] **개인화 랭킹**(팔로잉·관심 카테고리 가중) 실험
- [ ] TypeORM **마이그레이션** 도입(현재는 `synchronize`)

**AI 실험** 🤖
- [ ] **시드 생성기에 LLM 모드**(`--ai`, BYO 키) 추가 — 더 현실적인 게시글·댓글 생성 (무료 봇은 기본 유지)
- [ ] **시맨틱(유사도) 검색** — 로컬 무료 임베딩(Transformers.js·Ollama 등)으로 벡터를 만들고 **Redis 벡터 검색**으로 의미 기반 검색 추가. 기존 역색인과 **하이브리드**로 결합 (유료 API 불필요)
- [ ] **LLM 모더레이션** — 게시글·신고를 유해성/스팸으로 자동 분류해 랭킹 페널티와 연동

**품질·관측성**
- [ ] 점수 산식 **단위 테스트**(Jest) + 마이크로배치 통합 테스트
- [ ] k6 부하 스크립트로 마이크로배치 효과 재현·시각화
- [ ] 관측성(Prometheus 메트릭) 최소 스택 복원

</details>

## 기여

**Issue로 논의 → 브랜치 → PR → 리뷰 → 머지** 흐름입니다. 개발 환경·코드 컨벤션·PR 체크리스트, 그리고 **유료 API(LLM 등)를 쓰는 기여 원칙**(필수 의존 금지 · BYO 키 · 무료 폴백)은 → **[CONTRIBUTING.md](./CONTRIBUTING.md)** 참고.

## License
[MIT](./LICENSE)
