/* ========================================
   STARS — 배경 별빛 반짝이

   화면 뒤에 작은 별들을 뿌려요.
   - 별마다 크기·색·깜빡이는 박자가 달라요. (하늘색, 파랑, 흰색, 가끔 분홍·보라)
   - 밝은 별 몇 개는 십자 모양으로 반짝여요.
   - '동작 줄이기' 설정이면 깜빡이지 않고 가만히 있어요.
   index.html, about.html에서 </body> 바로 위에
   <script src="stars.js?v=1"></script> 로 불러와요.
======================================== */

(function () {
  // ---- 조절하기 좋은 값들 ----
  const DENSITY = 0.0003;    // 별 개수 (화면 넓이 대비). 늘리면 더 촘촘해요
  const BRIGHTNESS = 0.6;   // 전체 밝기 (0~1). 낮추면 더 은은해요
  const SPARKLE_RATIO = 0.06; // 십자로 반짝이는 별의 비율
  const SPEED = 1.5;           // 깜빡이는 속도 (2면 두 배 빨리)

  // 별 색 (많이 나오는 순서대로 여러 번 적었어요)
  const COLORS = [
    [150, 230, 255], [150, 230, 255], [150, 230, 255],   // 하늘색
    [110, 160, 255], [110, 160, 255],                    // 파랑
    [235, 240, 255], [235, 240, 255],                    // 흰색
    [190, 140, 255],                                     // 보라
    [255, 130, 210],                                     // 분홍 (가끔)
  ];

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const cv = document.createElement("canvas");
  cv.className = "stars";
  cv.setAttribute("aria-hidden", "true");
  document.body.prepend(cv);
  const ctx = cv.getContext("2d");

  let W = 0, H = 0, dpr = 1, stars = [];

  function rand(a, b) { return a + Math.random() * (b - a); }

  function build() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth;
    H = window.innerHeight;
    cv.width = W * dpr;
    cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const n = Math.round(W * H * DENSITY);
    stars = [];
    for (let i = 0; i < n; i++) {
      // 작은 별이 훨씬 많고, 큰 별은 드물게
      const r = Math.pow(Math.random(), 3) * 1.4 + 0.35;
      stars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: r,
        c: COLORS[(Math.random() * COLORS.length) | 0],
        base: rand(0.25, 0.8),             // 평소 밝기
        amp: rand(0.2, 0.6),               // 깜빡이는 폭
        speed: rand(0.4, 1.6) * SPEED,     // 깜빡이는 박자
        phase: Math.random() * Math.PI * 2,
        sparkle: r > 1.1 && Math.random() < SPARKLE_RATIO * 6,
      });
    }
  }

  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    for (const s of stars) {
      const tw = reduce ? 0 : Math.sin(t * 0.001 * s.speed + s.phase);
      const a = Math.max(0, Math.min(1, (s.base + s.amp * tw) * BRIGHTNESS));
      const [r, g, b] = s.c;

      // 은은한 빛 번짐
      if (s.r > 0.9) {
        const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 4);
        glow.addColorStop(0, `rgba(${r},${g},${b},${a * 0.35})`);
        glow.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // 별 알맹이
      ctx.fillStyle = `rgba(${r},${g},${b},${a})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();

      // 밝을 때만 십자 반짝임
      if (s.sparkle && a > 0.45) {
        const len = s.r * 5 * a;
        const grad = (x1, y1, x2, y2) => {
          const gr = ctx.createLinearGradient(x1, y1, x2, y2);
          gr.addColorStop(0, `rgba(${r},${g},${b},0)`);
          gr.addColorStop(0.5, `rgba(${r},${g},${b},${a * 0.8})`);
          gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
          return gr;
        };
        ctx.lineWidth = 0.6;
        ctx.strokeStyle = grad(s.x - len, s.y, s.x + len, s.y);
        ctx.beginPath(); ctx.moveTo(s.x - len, s.y); ctx.lineTo(s.x + len, s.y); ctx.stroke();
        ctx.strokeStyle = grad(s.x, s.y - len, s.x, s.y + len);
        ctx.beginPath(); ctx.moveTo(s.x, s.y - len); ctx.lineTo(s.x, s.y + len); ctx.stroke();
      }
    }
  }

  // 1초에 30번만 그려서 컴퓨터가 덜 힘들게
  let last = 0;
  function loop(t) {
    if (t - last > 33) { draw(t); last = t; }
    if (!reduce) requestAnimationFrame(loop);
  }

  build();
  draw(0);
  if (!reduce) requestAnimationFrame(loop);

  let timer;
  window.addEventListener("resize", () => {
    clearTimeout(timer);
    timer = setTimeout(() => { build(); draw(performance.now()); }, 150);
  });
})();
