#!/usr/bin/env bash
# 랭킹 시스템 전체 흐름을 한 번에 시연하는 스크립트.
# 사전 조건: `docker compose up` 으로 app/mysql/redis 가 떠 있어야 한다.
#
# 참고: 요청 바디는 인라인 -d 대신 stdin(heredoc)으로 전달한다.
#       Windows Git Bash에선 인라인 -d '한글'이 native curl.exe argv로 넘어가며
#       인코딩이 깨지는데, stdin으로 주면 UTF-8이 그대로 보존된다.
BASE="${BASE:-http://localhost:3000}"

echo "== 1) 게시글 3개 생성 =="
P1=$(curl -s -X POST "$BASE/posts" -H 'Content-Type: application/json' --data-binary @- <<'JSON' | grep -o '"post_id":[0-9]*' | cut -d: -f2
{"user_id":1,"content":"제주 게스트하우스 동행 구해요","label_index":1}
JSON
)
P2=$(curl -s -X POST "$BASE/posts" -H 'Content-Type: application/json' --data-binary @- <<'JSON' | grep -o '"post_id":[0-9]*' | cut -d: -f2
{"user_id":2,"content":"부산 여행 코스 추천","label_index":2}
JSON
)
P3=$(curl -s -X POST "$BASE/posts" -H 'Content-Type: application/json' --data-binary @- <<'JSON' | grep -o '"post_id":[0-9]*' | cut -d: -f2
{"user_id":3,"content":"제주 렌트카 꿀팁 공유","label_index":1}
JSON
)
echo "생성된 post_id: $P1 $P2 $P3"

echo "== 2) 조회(터치) — 서로 다른 유저 10명이 P1 조회 =="
for u in $(seq 10 20); do curl -s "$BASE/posts/$P1?user_id=$u" > /dev/null; done

echo "== 3) 좋아요 5명 / 댓글 3명 (P1) =="
for u in 1 2 3 4 5; do
curl -s -X POST "$BASE/posts/$P1/like" -H 'Content-Type: application/json' --data-binary @- > /dev/null <<JSON
{"user_id":$u,"like_flag":1}
JSON
done
for u in 1 2 3; do
curl -s -X POST "$BASE/posts/$P1/comments" -H 'Content-Type: application/json' --data-binary @- > /dev/null <<JSON
{"user_id":$u,"content":"저요 저요!"}
JSON
done

echo "== 4) 신고 — P2에 악성 신고 4명 =="
for u in 30 31 32 33; do
curl -s -X POST "$BASE/posts/$P2/report" -H 'Content-Type: application/json' --data-binary @- > /dev/null <<JSON
{"user_id":$u,"reason":"spam"}
JSON
done

echo "== 5) 마이크로배치가 점수를 반영할 때까지 13초 대기 =="
sleep 13

echo "== 6) 인기 피드(ZSET Top-1000) =="
curl -s "$BASE/search?sort=popular" | sed 's/},{/}\n{/g'

echo; echo "== 7) 역색인 검색: '제주' (q는 URL-encoded 제주) =="
curl -s "$BASE/search?q=%EC%A0%9C%EC%A3%BC" | sed 's/},{/}\n{/g'

echo; echo "== 8) 심야 동기화 수동 트리거 → DB trending_score 영구화 =="
curl -s -X POST "$BASE/admin/sync"; echo
echo "(app 로그에서 'nightly sync done' 확인)"
