window.startSky = () => {
  const canvas = $("#sky"),
    c = canvas.getContext("2d"),
    pi = Math.PI * 2,
    images = new Map(),
    flights = new Map(),
    dots = [],
    confetti = [];
  let w,
    h,
    t = 0,
    last = performance.now(),
    angle = 0.4,
    speed = 0.19,
    timer;
  function resize() {
    w = innerWidth;
    h = innerHeight;
    let d = Math.min(2, devicePixelRatio);
    canvas.width = w * d;
    canvas.height = h * d;
    c.setTransform(d, 0, 0, d, 0, 0);
  }
  resize();
  addEventListener("resize", resize);
  for (let i = 0; i < 240; i++)
    dots.push([
      Math.random(),
      Math.random(),
      Math.random() * 5,
      Math.random() * 2,
    ]);
  window.enterGroup = (people) => {
    if (!people.length) return;
    const n = people.length;
    people.forEach((p, i) =>
      flights.set(p.id, {
        start: t + Math.min(0.16, 2 / n) * i,
        count: n,
        order: i,
      }),
    );
    chord([659, 988, 1318]);
    let el = $("#welcome");
    el.textContent =
      n === 1
        ? "欢迎  " + people[0].name + "  入场"
        : n < 4
          ? "欢迎 " + people.map((p) => p.name).join("、")
          : "欢迎 " + n + " 位同事入场";
    el.classList.add("show");
    clearTimeout(timer);
    timer = setTimeout(() => el.classList.remove("show"), 2900);
  };
  window.celebrate = () => {
    for (let i = 0; i < 310; i++)
      confetti.push({
        x: i % 2 ? w : 0,
        y: h * 0.88,
        vx: (i % 2 ? -1 : 1) * (0.13 + Math.random() * 0.85) * w,
        vy: -(0.7 + Math.random() * 1.25) * h,
        a: Math.random() * 6,
        k: Math.random() * 8 + 3,
        col: ["#fca73c", "#fff2b9", "#f8423c", "#ffcf65", "#ff9786"][i % 5],
      });
  };
  function circle(x, y, r, color, stroke) {
    c.beginPath();
    c.arc(x, y, r, 0, pi);
    if (color) {
      c.fillStyle = color;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.stroke();
    }
  }
  function glow(x, y, r, col) {
    let g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, "transparent");
    circle(x, y, r, g);
  }
  function sparkle(x, y, r) {
    c.save();
    c.translate(x, y);
    c.fillStyle = "#fff6bd";
    c.beginPath();
    for (let j = 0; j < 8; j++) {
      let a = (j * pi) / 8,
        d = j % 2 ? r * 0.14 : r;
      c.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    c.fill();
    c.restore();
  }
  function head(p, x, y, r, opacity) {
    const src = face(p);
    if (src && !images.has(src)) {
      let img = new Image();
      img.src = src;
      images.set(src, img);
    }
    const img = images.get(src);
    c.save();
    c.globalAlpha = opacity;
    let g = c.createLinearGradient(x, y - r, x, y + r);
    g.addColorStop(0, "#ffffd9");
    g.addColorStop(0.48, "#f7b446");
    g.addColorStop(1, "#fff4a9");
    c.lineWidth = Math.max(1, r * 0.065);
    circle(x, y, r, "#9b2019", g);
    c.beginPath();
    c.arc(x, y, r * 0.94, 0, pi);
    c.clip();
    if (img?.naturalWidth) c.drawImage(img, x - r, y - r, r * 2, r * 2);
    else {
      c.fillStyle = "#ffedbb";
      c.font = "bold " + r + "px system-ui";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(p.name[0], x, y);
    }
    c.restore();
  }
  function render(now) {
    requestAnimationFrame(render);
    let dt = Math.min(0.06, (now - last) / 1000);
    last = now;
    t += dt;
    speed += ((phase === "spin" ? 4.2 : 0.21) - speed) * dt * 3;
    angle += speed * dt;
    c.clearRect(0, 0, w, h);
    const narrow = w < h * 0.97,
      cx = narrow ? w * 0.5 : w * 0.37,
      cy = narrow ? h * 0.325 : h * 0.552,
      R = narrow
        ? Math.min(w * 0.29, h * 0.139)
        : Math.min(h * 0.248, w * 0.177);
    c.globalCompositeOperation = "lighter";
    for (let [a, b, j, k] of dots) {
      let x = a * w + Math.sin(t * 0.48 + j) * 14,
        y = ((((b + 2 - t * (0.012 + 0.004 * k)) % 1) + 1) % 1) * h;
      c.globalAlpha = 0.42 + 0.33 * Math.sin(j + t * 1.8 + a * 5);
      circle(x, y, k * 0.82, "#ffc45c");
      if (k > 1.88) {
        glow(x, y, 8, "#ea700c88");
        sparkle(x, y, 3.8);
      }
    }
    c.globalAlpha = 1;
    if (phase !== "won") {
      glow(cx, cy, R * 1.57, "#ef500459");
      let aura = c.createRadialGradient(cx, cy, 0, cx, cy, R * 1.12);
      [
        [0, "#ffa00517"],
        [0.71, "#ff600e15"],
        [0.88, "#ff90293d"],
        [0.905, "#ffc05668"],
        [0.94, "#ff811524"],
        [1, "#fc830000"],
      ].forEach(([n, v]) => aura.addColorStop(n, v));
      circle(cx, cy, 1.12 * R, aura);
      c.save();
      c.translate(cx, cy);
      for (let j = 0; j < 3; j++) {
        c.save();
        c.rotate([-0.28, 0.37, -0.26][j] + Math.sin(t * 0.26 + j) * 0.08);
        let rx = R * [1.49, 1.34, 1.55][j],
          ry = R * [0.46, 0.57, 0.5][j];
        c.beginPath();
        c.ellipse(0, 0, rx, ry, 0, 0, pi);
        c.strokeStyle = j === 0 ? "#ffd47d9c" : "#ffbb5b65";
        c.lineWidth = j === 0 ? 1.5 : 0.8;
        c.stroke();
        let a = t * (j === 1 ? -0.56 : 0.66) + j * 2;
        for (let f = 0; f < 70; f++) {
          let q = a - f * 0.009;
          c.globalAlpha = 1 - f / 70;
          circle(rx * Math.cos(q), ry * Math.sin(q), 1.45 - f / 65, "#ffd579");
        }
        c.globalAlpha = 1;
        glow(rx * Math.cos(a), ry * Math.sin(a), R * 0.11, "#ff9e27");
        sparkle(rx * Math.cos(a), ry * Math.sin(a), R * 0.052);
        c.restore();
      }
      for (let j = 0; j < 420; j++) {
        let a = j * 13.78 + t * 0.14,
          r = R * (0.95 + 0.18 * Math.sin(j * 97.45));
        c.globalAlpha = 0.43 + 0.4 * Math.sin(j + t * 2);
        circle(
          Math.sin(a) * r,
          Math.cos(a) * r,
          j % 11 === 0 ? 1.6 : 0.74,
          "#ffc764",
        );
      }
      c.restore();
      c.globalCompositeOperation = "source-over";
      if (S) {
        let people = draw ? pool() : signed(),
          n = people.length;
        const sprites = people
          .map((p, i) => {
            let v = 1 - (2 * (i + 0.5)) / n,
              rr = Math.sqrt(1 - v * v),
              a = i * 2.399963 + angle,
              x = rr * Math.sin(a),
              z = rr * Math.cos(a),
              u = v * 0.96 - z * 0.28;
            z = v * 0.28 + z * 0.96;
            let perspective = 1 / (1 - 0.19 * z),
              r = R * Math.min(0.235, 0.96 / Math.sqrt(n)) * (0.83 + 0.37 * z),
              opacity = 0.72 + 0.28 * z;
            x = cx + R * x * perspective;
            let y = cy + R * u * perspective;
            if (flights.has(p.id)) {
              const flight = flights.get(p.id),
                time = t - flight.start;
              if (time < 0) return { p, x, y, r, z, opacity: 0 };
              const fly = 1 - Math.pow(1 - Math.min(1, time / 0.95), 3),
                land = Math.min(1, Math.max(0, (time - 1.65) / 0.96)),
                k = land * land * (3 - 2 * land);
              if (time > 2.65) flights.delete(p.id);
              else {
                if (flight.count > 1) {
                  // Distribute simultaneous arrivals around the sphere rather than stacking portraits.
                  const a = flight.order * 2.399963;
                  const distance = Math.max(w, h) * 1.3 * (1 - fly);
                  const target = 1 - Math.min(1, time / 1.4);
                  x += distance * Math.cos(a) + R * target * Math.sin(3 * a);
                  y += distance * Math.sin(a) + R * target * Math.cos(3 * a);
                  r *= 1 + target * 0.6;
                  opacity = Math.max(opacity, target);
                  z += target;
                } else {
                  x = x * k + (1 - k) * (-R + (cx + R) * fly);
                  y = y * k + (1 - k) * (cy - R * Math.sin(pi * 0.5 * fly));
                  r = r * k + (1 - k) * R * 0.39;
                  opacity = 1;
                  z = 4;
                  glow(x, y, r * 1.6, "#ffbc3c");
                }
              }
            }
            return { p, x, y, r, z, opacity };
          })
          .sort((a, b) => a.z - b.z);
        for (let a of sprites) head(a.p, a.x, a.y, a.r, a.opacity);
        if (!n) {
          c.fillStyle = "#ffdfa3";
          c.textAlign = "center";
          c.font = "bold " + R * 0.136 + "px system-ui";
          c.fillText(draw ? "本场抽奖已完成" : "期待你的加入", cx, cy);
        }
      }
    }
    c.globalCompositeOperation = "source-over";
    c.globalAlpha = 1;
    for (let p of confetti) {
      p.x += p.vx * dt;
      p.vx *= 1 - dt * 0.5;
      p.y += p.vy * dt;
      p.vy += h * 1.34 * dt;
      p.a += dt * p.k;
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.a);
      c.fillStyle = p.col;
      c.fillRect(0, 0, p.k * 1.6, Math.sin(p.a) * p.k);
      c.restore();
    }
    if (confetti.length && confetti.every((p) => p.y > h)) confetti.length = 0;
  }
  requestAnimationFrame(render);
};
