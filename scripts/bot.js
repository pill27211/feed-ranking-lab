#!/usr/bin/env node
/*
 * 무작위 활동 봇 — N명의 가상 유저가 조회·좋아요·댓글·신고·게시글 작성을 무작위로 뿌린다.
 * 데모를 살아있게 만들고, 동시에 가벼운 부하 생성기 역할도 한다. (유료 API·키 불필요)
 *
 * 사용법:
 *   node scripts/bot.js                         # 기본값으로 실행
 *   node scripts/bot.js --users 20 --rate 400   # 20명, 400ms 간격
 *   node scripts/bot.js --url http://localhost:3000
 *
 * 옵션: --url(기본 http://localhost:3000) --users(15) --rate(ms, 700) --seed(초기 게시글 수, 6)
 * 종료: Ctrl + C
 */

process.stdout.on('error', () => {}); // 파이프(head 등)로 출력이 잘려도 안전하게

const args = process.argv.slice(2);
function opt(name, def) {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
}
const BASE = opt('url', 'http://localhost:3000').replace(/\/$/, '');
const USERS = parseInt(opt('users', '15'), 10);
const RATE = parseInt(opt('rate', '700'), 10);
const SEED = parseInt(opt('seed', '6'), 10);

// 가상 유저 풀 (안정적인 id 집합)
const userPool = Array.from({ length: USERS }, (_, i) => 100000 + i);
const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];

const POST_TEXTS = [
  '제주 게스트하우스 동행 구해요! 이번 주말 성산일출봉 같이 가실 분',
  '부산 2박3일 코스 추천 좀 해주세요 🙏',
  '강릉 서핑 처음인데 강습 어디가 좋나요?',
  '경주 벚꽃 야경 명소 정리해봤어요',
  '전주 한옥마을 현지인 맛집 공유합니다',
  '여수 밤바다 버스킹 후기 (낭만포차 웨이팅 팁)',
  '속초 당일치기 가능할까요? 렌트카 없이',
  '남해 독일마을 다녀왔어요, 사진 투척',
  '통영 케이블카 vs 스카이라인 뭐가 나아요?',
  '양양 서피비치 숙소 추천 받아요',
];
const COMMENT_TEXTS = ['저요 저요!', '완전 공감해요 ㅎㅎ', '정보 감사합니다 🙏', '저도 가고 싶네요', '동행 신청합니다 :)', '꿀팁 감사해요', '오 여기 좋아보여요', '다음 주에 가려구요!'];
const LABELS = [1, 2, 3];

let postIds = [];

async function call(path, method, body) {
  try {
    const res = await fetch(BASE + path, {
      method: method || 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return await res.json();
  } catch (e) {
    return null;
  }
}

async function refreshPosts() {
  const res = await call('/ranking?limit=100');
  if (res && res.posts) postIds = res.posts.map((p) => p.post_id);
}

async function createPost() {
  const uid = rand(userPool);
  const res = await call('/posts', 'POST', { user_id: uid, content: rand(POST_TEXTS), label_index: rand(LABELS) });
  if (res && res.post_id) { postIds.push(res.post_id); log('📝', 'create', res.post_id, uid); }
}

async function tick() {
  if (postIds.length === 0) { await createPost(); return; }
  const uid = rand(userPool);
  const pid = rand(postIds);
  const r = Math.random();
  if (r < 0.45) { await call(`/posts/${pid}?user_id=${uid}`); log('👁', 'view', pid, uid); }
  else if (r < 0.73) { await call(`/posts/${pid}/like`, 'POST', { user_id: uid, like_flag: 1 }); log('❤️', 'like', pid, uid); }
  else if (r < 0.86) { await call(`/posts/${pid}/comments`, 'POST', { user_id: uid, content: rand(COMMENT_TEXTS) }); log('💬', 'comment', pid, uid); }
  else if (r < 0.94) { await createPost(); }
  else { await call(`/posts/${pid}/report`, 'POST', { user_id: uid, reason: 'spam' }); log('🚨', 'report', pid, uid); }
}

function log(icon, action, pid, uid) {
  console.log(`${icon} ${action.padEnd(8)} post=${pid} user=${uid}`);
}

(async () => {
  console.log(`[bot] target=${BASE} users=${USERS} rate=${RATE}ms`);
  await refreshPosts();
  // 초기 시드: 게시글이 부족하면 채운다
  while (postIds.length < SEED) { await createPost(); }
  setInterval(tick, RATE);
  setInterval(refreshPosts, 5000); // 새로 생긴 글 반영
  console.log('[bot] running… (Ctrl+C 로 종료)');
})();
