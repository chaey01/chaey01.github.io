// ========================================
// Week 8: Networked Systems — Shared Sky
//
// 이 페이지를 동시에 연 모든 사람이 하나의 밤하늘을 함께 써요.
// - 내 커서는 별 하나가 돼요. 다른 사람의 커서도 별로 보여요. (이름 없이)
// - 누군가와 가까워지면 둘 사이에 가는 빛의 선이 생겨요.
// - 클릭하면 별이 하늘에 남아요. 꾹 누를수록 큰 별이 돼요.
// - 남겨진 별끼리 가까우면 이어져서, 다 같이 별자리를 만들어요.
// - 하늘은 별을 MAX_STARS개까지만 기억해요. 넘으면 가장 오래된 별부터 사라져요.
//
// 참고: p5.party (강의 가이드 "Networked Systems")
// ========================================

// ---- 조절하기 좋은 값들 ----
const ROOM = "chaeyoung-shared-sky";   // 방 이름 (다른 작업과 섞이지 않게)
const MAX_STARS = 300;                 // 하늘이 기억하는 별 개수
const LINK_DIST = 90;                  // 남겨진 별끼리 이어지는 거리(px)
const TOUCH_DIST = 160;                // 사람(커서)끼리 이어지는 거리(px)
const GROW_TIME = 1500;                // 이만큼(ms) 꾹 누르면 가장 큰 별
const DRIFT = 20;                       // 별이 흘러가는 속도 (0이면 멈춰요, 2면 두 배)
const FLOAT = 20;                       // 별이 위아래로 일렁이는 폭(px)
const COLORS = ["#a8f4ff", "#5aa8ff", "#ffffff", "#ff9a4a", "#ff5a78", "#ff9ae0", "#4be3c4"];  // 하늘색, 파랑, 흰색, 주황, 빨강, 분홍, 민트

// ---- 공유 데이터 ----
let sky;      // 모두가 함께 쓰는 하늘 (남겨진 별 목록)
let me;       // 나 (내 커서 위치와 색)
let guests;   // 지금 접속한 모든 사람

// ---- 내 화면에서만 쓰는 값 ----
let pressStart = -1;     // 꾹 누르기 시작한 시간
const seen = {};         // 다른 사람 별의 부드러운 위치 { id: {x, y, a} }
let ripples = [];        // 누가 들어왔을 때 퍼지는 물결
let fakes = [];          // 썸네일용 가짜 사람들


function preload() {
  if (window.previewMode) return;   // 썸네일에서는 접속하지 않아요

  partyConnect("wss://demoserver.p5party.org", ROOM);
  sky = partyLoadShared("sky", { stars: [] });
  me = partyLoadMyShared({
    id: Math.random().toString(36).slice(2, 9),
    color: random(COLORS),
    x: -1,       // 화면 밖 (아직 마우스를 안 움직였어요)
    y: -1,
  });
  guests = partyLoadGuestShareds();
}


function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  pixelDensity(min(2, displayDensity()));
  if (!window.previewMode && document.getElementById("sketch")) c.parent("sketch");

  // 썸네일: 가짜 사람 4명이 하늘을 돌아다녀요
  if (window.previewMode) {
    sky = { stars: [] };
    for (let i = 0; i < 4; i++) {
      fakes.push({ id: "f" + i, color: COLORS[i], seed: random(1000), x: 0.5, y: 0.5 });
    }
  }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}


function draw() {
  clear();   // 배경은 페이지의 밤하늘이 보이게 투명하게

  if (window.previewMode) updateFakes();
  else {
    // 내 커서 위치를 모두에게 알려요 (화면 크기가 달라도 같은 자리에 보이게 비율로)
    if (mouseX >= 0 && mouseY >= 0 && mouseX <= width && mouseY <= height) {
      me.x = mouseX / width;
      me.y = mouseY / height;
    }
    // 하늘이 기억하는 별 수 지키기 (한 사람(host)만 지워요)
    if (partyIsHost() && sky.stars.length > MAX_STARS) {
      sky.stars.splice(0, sky.stars.length - MAX_STARS);
    }
  }

  const people = window.previewMode ? fakes : guests;

  drawConstellations();
  drawPlacedStars();
  drawPeople(people);
  drawRipples();
  drawPressingStar();
  updateCount(people);
}


// ---- 1) 남겨진 별끼리 잇는 선 (함께 만든 별자리) ----
function drawConstellations() {
  const now = Date.now();
  const p = sky.stars.map((st) => starPos(st, now));
  strokeWeight(0.6);
  for (let i = 0; i < p.length; i++) {
    for (let j = i + 1; j < p.length; j++) {
      const ax = p[i].x, ay = p[i].y;
      const bx = p[j].x, by = p[j].y;
      const d = dist(ax, ay, bx, by);
      const link = linkDist();
      if (d < link) {
        stroke(200, 215, 255, map(d, 0, link, 70, 0));
        line(ax, ay, bx, by);
      }
    }
  }
}


// 별끼리 이어지는 거리: 작은 화면(썸네일)에서는 화면 크기에 맞춰 짧게
function linkDist() {
  return window.previewMode ? width * 0.07 : LINK_DIST;
}


// ---- 2) 남겨진 별 ----
function drawPlacedStars() {
  const now = Date.now();
  const s = sky.stars;
  for (let i = 0; i < s.length; i++) {
    const st = s[i];
    const { x, y } = starPos(st, now);
    // 별마다 다른 박자로 반짝
    const tw = 0.75 + 0.25 * sin(frameCount * 0.05 + st.t * 0.001);
    // 막 생긴 별은 톡 하고 커지며 나타나요
    const born = constrain((now - st.t) / 600, 0, 1);
    // 곧 사라질 오래된 별(앞쪽 20개)은 점점 흐려져요
    const fade = s.length >= MAX_STARS * 0.93 ? constrain(i / 20, 0.15, 1) : 1;
    drawStar(x, y, st.r * (0.4 + 0.6 * born) * (1 + (1 - born) * 0.8), st.c, tw * fade);
  }
}


// ---- 별이 지금 있어야 할 자리 ----
// 남겨진 별은 오른쪽으로 천천히 흘러가고(큰 별일수록 조금 빨리), 위아래로 살짝 일렁여요.
// 시간으로만 계산해서, 모든 사람 화면에서 같은 자리에 보여요.
function starPos(st, now) {
  const sec = (now - st.t) / 1000;
  const speed = (0.0012 + st.r * 0.0006) * DRIFT;          // 1초에 화면 너비의 몇 %만큼
  let x = (st.x + sec * speed) % 1;
  if (x < 0) x += 1;
  const y = st.y * height + sin(now / 2600 + st.t % 1000) * FLOAT;
  return { x: x * width, y: y };
}


// ---- 3) 사람들 (나와 다른 사람의 커서 별) ----
function drawPeople(people) {
  const alive = {};
  const pts = [];

  for (const g of people) {
    if (!g || g.x < 0) continue;
    alive[g.id] = true;
    const tx = g.x * width, ty = g.y * height;
    const isMe = !window.previewMode && g.id === me.id;

    // 처음 보는 사람: 물결 + 부드러운 위치 만들기
    if (!seen[g.id]) {
      seen[g.id] = { x: tx, y: ty, a: 0 };
      if (!isMe && frameCount > 30) ripples.push({ x: tx, y: ty, r: 0, c: g.color });
    }
    const p = seen[g.id];
    // 내 별은 바로, 다른 사람 별은 부드럽게 따라가요
    const k = isMe ? 1 : 0.15;
    p.x += (tx - p.x) * k;
    p.y += (ty - p.y) * k;
    p.a = min(1, p.a + 0.03);
    p.c = g.color;
    p.me = isMe;
    pts.push(p);
  }

  // 나간 사람의 별은 천천히 꺼져요
  for (const id in seen) {
    const p = seen[id];
    if (!alive[id]) {
      p.a -= 0.015;
      if (p.a <= 0) { delete seen[id]; continue; }
      pts.push(p);
    }
  }

  // 사람끼리 가까우면 빛의 선
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const d = dist(pts[i].x, pts[i].y, pts[j].x, pts[j].y);
      const touch = window.previewMode ? width * 0.12 : TOUCH_DIST;
      if (d < touch) {
        const a = map(d, 0, touch, 160, 0) * min(pts[i].a, pts[j].a);
        stroke(230, 238, 255, a);
        strokeWeight(map(d, 0, touch, 1.4, 0.3));
        line(pts[i].x, pts[i].y, pts[j].x, pts[j].y);
      }
    }
  }

  // 별 그리기 (사람 별은 조금 크고 은은한 빛이 있어요)
  for (const p of pts) {
    const pulse = 1 + 0.12 * sin(frameCount * 0.08 + p.x);
    drawStar(p.x, p.y, (p.me ? 4.2 : 4.6) * pulse * (window.previewMode ? 0.6 : 1), p.c, p.a, true);
  }
}


// ---- 4) 누가 들어오면 퍼지는 물결 ----
function drawRipples() {
  noFill();
  for (const r of ripples) {
    r.r += 3;
    const col = color(r.c);
    col.setAlpha(map(r.r, 0, 220, 120, 0));
    stroke(col);
    strokeWeight(1);
    circle(r.x, r.y, r.r * 2);
  }
  ripples = ripples.filter((r) => r.r < 220);
}


// ---- 5) 꾹 누르는 동안 자라는 별 미리보기 ----
function drawPressingStar() {
  if (pressStart < 0 || window.previewMode) return;
  drawStar(mouseX, mouseY, pressSize(), me.color, 0.6);
}

function pressSize() {
  const t = constrain((millis() - pressStart) / GROW_TIME, 0, 1);
  return lerp(1.4, 4.6, t * t);
}


// ---- 6) 아래쪽 문구 ----
function updateCount(people) {
  if (frameCount % 15 !== 0) return;
  const el = document.getElementById("sky-count");
  if (!el) return;
  const others = max(0, people.filter((g) => g && g.x >= 0).length - 1);
  const n = sky.stars.length;
  if (others === 0) {
    el.textContent = "no one else is here yet · share this link · " + n + " stars remembered";
  } else {
    el.textContent = others + (others === 1 ? " other" : " others") + " under this sky · " + n + " stars remembered";
  }
}


// ---- 별 하나 그리기 (또렷한 알맹이 + 아주 작은 빛 + 큰 별은 가는 십자 반짝임) ----
function drawStar(x, y, r, hex, a, isPerson) {
  const c = color(hex);
  const R = red(c), G = green(c), B = blue(c);
  const ctx = drawingContext;
  noStroke();

  // 1) 아주 작은 빛 번짐 (뿌옇지 않게, 알맹이 바로 주변만)
  const halo = r * 2.2;
  const g = ctx.createRadialGradient(x, y, 0, x, y, halo);
  g.addColorStop(0, "rgba(" + R + "," + G + "," + B + "," + (0.45 * a) + ")");
  g.addColorStop(1, "rgba(" + R + "," + G + "," + B + ",0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, halo, 0, TWO_PI);
  ctx.fill();

  // 2) 또렷한 알맹이 (가운데는 하얗게)
  ctx.fillStyle = "rgba(" + R + "," + G + "," + B + "," + a + ")";
  ctx.beginPath();
  ctx.arc(x, y, r * 0.75, 0, TWO_PI);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255," + (0.85 * a) + ")";
  ctx.beginPath();
  ctx.arc(x, y, r * 0.38, 0, TWO_PI);
  ctx.fill();

  // 3) 큰 별은 가늘고 긴 십자 반짝임 (끝으로 갈수록 사라져요)
  if (r > 2.4) {
    const L = r * (isPerson ? 4.5 : 3.8);
    spike(x, y, L, 0, R, G, B, a);          // 가로
    spike(x, y, 0, L, R, G, B, a);          // 세로
    // 가장 밝은 별은 대각선 반짝임도 살짝
    if (r > 3.6) {
      const D = L * 0.4;
      spike(x, y, D, D, R, G, B, a * 0.5);
      spike(x, y, D, -D, R, G, B, a * 0.5);
    }
  }
}

// 가운데에서 양쪽으로 가늘어지는 빛줄기
function spike(x, y, dx, dy, R, G, B, a) {
  const ctx = drawingContext;
  const gr = ctx.createLinearGradient(x - dx, y - dy, x + dx, y + dy);
  gr.addColorStop(0, "rgba(" + R + "," + G + "," + B + ",0)");
  gr.addColorStop(0.5, "rgba(255,255,255," + (0.9 * a) + ")");
  gr.addColorStop(1, "rgba(" + R + "," + G + "," + B + ",0)");
  ctx.strokeStyle = gr;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - dx, y - dy);
  ctx.lineTo(x + dx, y + dy);
  ctx.stroke();
}


// ---- 클릭: 꾹 누른 만큼 큰 별을 하늘에 남기기 ----
function mousePressed() {
  if (window.previewMode) return;
  pressStart = millis();
}

function mouseReleased() {
  if (window.previewMode || pressStart < 0) return;
  const r = pressSize();
  pressStart = -1;
  sky.stars.push({
    x: mouseX / width,
    y: mouseY / height,
    r: r,
    c: me.color,
    t: Date.now(),
  });
}


// ---- 썸네일: 가짜 사람들이 천천히 돌아다니며 가끔 별을 남겨요 ----
function updateFakes() {
  const t = frameCount * 0.004;
  for (const f of fakes) {
    f.x = noise(f.seed, t) * 1.2 - 0.1;
    f.y = noise(f.seed + 50, t) * 1.2 - 0.1;
    // 썸네일은 작으니까 별을 드문드문, 작게, 조금만
    if (random() < 0.004) {
      sky.stars.push({ x: random(), y: random(0.1, 0.9), r: random(0.8, 2.6), c: f.color, t: Date.now() });
      if (sky.stars.length > 18) sky.stars.shift();
    }
  }
}
