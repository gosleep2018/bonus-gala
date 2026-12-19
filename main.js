"use strict";
const $ = (s) => document.querySelector(s),
  app = $("#app"),
  I = (n) => window.icons[n] || "",
  safe = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const pad = location.pathname.startsWith("/pad"),
  phone = location.pathname.startsWith("/join") || pad,
  params = new URLSearchParams(location.search);
if (location.hash.startsWith("#host=")) {
  sessionStorage.host = location.hash.slice(6);
  history.replaceState(null, "", location.pathname);
}
let key = phone ? "" : sessionStorage.host || "",
  mode = phone
    ? params.get("mode") || "demo"
    : (key && sessionStorage.mode) || "demo",
  S,
  draw = false,
  idx = 0,
  phase = "",
  muted = localStorage.mute === "true",
  pause = false,
  localWins = [],
  sound,
  toastTimer,
  conn = true;
const icon =
  '<svg viewBox="0 0 48 48" fill="currentColor"><path d="M22 0 27 16 46 7 31 23 48 28 28 29 24 48 19 31 1 41 16 25 0 19 19 18Z"/><circle cx="39" cy="8" r="4"/></svg>';
const logo = (s) =>
  ([s.logo, s.logo2]
    .filter(Boolean)
    .map((v) => '<img src="' + v + '">')
    .join("") || icon) + safe(s.brand);
const face = (p) => p.avatar || (mode === "demo" ? faces[(p.id - 1) % 48] : "");
function portrait(p) {
  return face(p)
    ? '<img class="face" src="' + face(p) + '">'
    : '<span class="face fallback">' + safe(p.name[0]) + "</span>";
}
async function api(op, data = {}) {
  const res = await fetch("https://bonus-op2020.deepdate4.chatgpt.site/api/event", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      op,
      mode,
      key,
      ticket: params.get("t"),
      version: S?.version,
      admin: S?.admin,
      ...data,
    }),
    signal: window.AbortSignal?.timeout?.(11000),
  });
  const r = await res.json();
  if (r.error) throw Error(r.error);
  return r;
}
function toast(t) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = t;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3500);
}
function soundOn() {
  if (!muted) {
    try {
      sound ??= new (window.AudioContext || window.webkitAudioContext)();
      sound.resume();
    } catch {}
  }
}
function note(f = 600, t = 0, length = 0.32, gain = 0.056) {
  if (!sound || muted) return;
  const o = sound.createOscillator(),
    a = sound.createGain(),
    start = sound.currentTime + t;
  o.frequency.value = f;
  a.gain.setValueAtTime(0.0001, start);
  a.gain.exponentialRampToValueAtTime(gain, start + 0.013);
  a.gain.exponentialRampToValueAtTime(0.0001, start + length);
  o.connect(a).connect(sound.destination);
  o.start(start);
  o.stop(start + length);
}
function chord(arr) {
  arr.forEach((v, i) => note(v, i * 0.095, 0.8));
}
async function photoFile(file, isLogo = false) {
  if (!file) return "";
  if (file.size > 16000000) throw Error("请选择小于 16 MB 的图片");
  let img = new Image(),
    url = URL.createObjectURL(file);
  img.src = url;
  try {
    await img.decode();
  } finally {
    URL.revokeObjectURL(url);
  }
  let c = document.createElement("canvas"),
    a = Math.min(img.width, img.height);
  if (isLogo) {
    for (let max of [420, 280, 180, 130]) {
      let scale = Math.min(1, max / Math.max(img.width, img.height));
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const v = c.toDataURL("image/png");
      if (v.length < 95000) return v;
    }
    throw Error("请压缩 Logo 后再试");
  }
  c.width = c.height = 156;
  c.getContext("2d").drawImage(
    img,
    (img.width - a) / 2,
    (img.height - a) / 2,
    a,
    a,
    0,
    0,
    156,
    156,
  );
  for (let q of [0.85, 0.68, 0.48, 0.3]) {
    let v = c.toDataURL("image/jpeg", q);
    if (v.length < 21000) return v;
  }
  throw Error("请换一张较小的图片");
}
async function mobile() {
  document.body.className = "phone";
  app.innerHTML =
    '<main><div class="brand" id="mobBrand"></div><div class="brush" id="mobTitle"></div><div class="sub">年 会 签 到</div><section id="form">正在连接签到台…</section></main><div id="toast"></div>';
  let info = await api("info");
  $("#mobBrand").innerHTML = logo(info);
  $("#mobTitle").textContent = info.theme;
  let data,
    avatar = "",
    f = $("#form");
  function login() {
    f.innerHTML =
      "<h2>欢迎入场</h2>" +
      (info.email
        ? '<p class="hint">虚拟彩排 · 已填好体验资料<br>请勿提交真实个人信息</p>'
        : "<p>请用名单中的工作邮箱和生日月日核对身份</p>") +
      '<form><label>工作邮箱<input type="email" name="email" placeholder="name@company.com" autocomplete="email" required value="' +
      safe(info.email) +
      '"></label><label>生日月日<input name="bday" type="password" autocomplete="off" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" placeholder="例：3 月 8 日输入 0308" required value="' +
      (info.email ? "0308" : "") +
      '"></label><button class="gold">核对身份</button></form>';
    $("form").onsubmit = async (e) => {
      e.preventDefault();
      soundOn();
      data = Object.fromEntries(new FormData(e.target));
      await run("match");
    };
  }
  async function run(op) {
    const btn = f.querySelector(".gold");
    if (btn) btn.disabled = true;
    try {
      let p = await api(op, { ...data, avatar, agree: op === "join" });
      if (p.signed) {
        f.innerHTML =
          '<div class="tick">' +
          I("circle-check-big") +
          "</div><h2>" +
          (op === "join" ? "签到成功" : "你已签到") +
          "</h2>" +
          portrait(avatar ? { ...p, avatar } : p) +
          "<h3>" +
          safe(p.name) +
          " · " +
          safe(p.nick) +
          "</h3><p>" +
          (p.win ? (p.wins || [p.win]).map((w) =>
            safe((w.extra ? "加奖获得" : "恭喜获得") + w.prize + " · " + w.gift)
          ).join("<br>") : "已加入抽奖名单，祝你好运！") +
          '</p><button id="refresh">查看中奖结果</button><button id="back">返回</button>';
        $("#refresh").onclick = () => run("match");
        $("#back").onclick = () => location.reload();
        if (op === "join") chord([523, 659, 784, 1047]);
        return;
      }
      f.innerHTML =
        '<h2>确认是我</h2><label id="pick">' +
        portrait(p) +
        '<input hidden type="file" accept="image/*"><span>从相册选择头像</span></label><h3>' +
        safe(p.name) +
        "</h3><p>微信昵称 · " +
        safe(p.nick) +
        "<br>" +
        safe(p.dept) +
        '</p><label class="agree"><input type="checkbox"> 同意在本次年会大屏展示姓名、昵称和头像，并参与抽奖</label><button class="gold" id="go">确认签到</button><button id="back">返回修改</button>';
      $("#pick input").onchange = async (e) => {
        try {
          $("#go").disabled = true;
          avatar = await photoFile(e.target.files[0]);
          if (avatar) $("#pick .face").outerHTML = portrait({ avatar });
        } catch (e) {
          toast(e.message);
        } finally {
          $("#go").disabled = false;
        }
      };
      $("#back").onclick = () => {
        avatar = "";
        login();
      };
      $("#go").onclick = () => {
        soundOn();
        if (!$("input[type=checkbox]").checked)
          return toast("请先确认展示信息");
        run("join");
      };
    } catch (e) {
      toast(e.message);
    } finally {
      if (btn) btn.disabled = false;
    }
  }
  login();
}
function stage() {
  app.innerHTML =
    '<canvas id="sky"></canvas><header><div class="brand" id="brand"></div><span id="badge"></span><nav><button id="quickPrize" hidden title="临时加奖 (A)" aria-label="临时加奖" aria-keyshortcuts="A"><svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-linecap="round"><path d="M5 12h14M12 5v14"/></svg>临时加奖</button><button id="remoteBtn" hidden></button><button id="records">' +
    I("trophy") +
    '中奖名单</button><button id="manage">' +
    I("settings-2") +
    '控制台</button><i></i><button id="audio" aria-label="音效"></button><button id="full" title="全屏">' +
    I("maximize") +
    "</button></nav></header>" +
    '<div id="headline"><div class="brush" id="theme"></div><div class="sub" id="subtitle"></div></div>' +
    '<section id="board"><div class="orn">✦</div><div id="checkin"><h2>' +
    I("scan-line") +
    '扫码签到</h2><button id="qbox" title="放大二维码"><canvas id="qr"></canvas></button><p>微信扫一扫，加入年会</p><div class="divider"></div><div class="stat">已签到 <b id="num"></b><span id="total"></span></div><div class="bar"><div></div></div></div><div id="lottery" hidden></div></section>' +
    '<footer><button id="sim">' +
    I("user-plus") +
    '模拟签到</button><button id="next" class="gold">' +
    I("gift") +
    '进入抽奖</button></footer><div id="welcome"></div><div id="win" hidden></div><div id="count"></div><dialog><div id="inside"></div><button id="close" title="关闭">' +
    I("x") +
    '</button></dialog><div id="toast"></div>';
  $("#audio").onclick = () => {
    muted = !muted;
    localStorage.mute = muted;
    soundOn();
    audioIcon();
    note();
  };
  audioIcon();
  $("#full").onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      toast("请使用浏览器全屏");
    }
  };
  document.onfullscreenchange = () =>
    ($("#full").innerHTML = I(
      document.fullscreenElement ? "minimize" : "maximize",
    ));
  $("#next").onclick = () => {
    if (!S || phase) return;
    soundOn();
    if (draw && boundPad() && remaining(idx)) pair();
    else if (draw) startDraw();
    else toggle(true);
  };
  $("#sim").onclick = async () => {
    if (!S || phase) return;
    soundOn();
    if (draw) return toggle(false);
    if (!S.admin) return showQr();
    let p = S.people.find((p) => !p.signed);
    if (!p) return toast("全员已签到");
    await command("sign", { id: p.id });
  };
  $("#quickPrize").onclick = () => quickPrize();
  $("#remoteBtn").onclick = pair;
  $("#qbox").onclick = showQr;
  $("#manage").onclick = () => panel("settings");
  $("#records").onclick = () => panel("wins");
  $("#close").onclick = () => $("dialog").close();
  document.addEventListener("pointerdown", soundOn, { once: true });
  document.onkeydown = (e) => {
    if ($("dialog").open || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === "KeyA" && S?.admin && !phase) {
      e.preventDefault();
      quickPrize();
      return;
    }
    if (!draw) return;
    if (["Space", "ArrowRight", "PageDown"].includes(e.code)) {
      e.preventDefault();
      if (!phase) startDraw();
    }
  };
  window.startSky();
  poll();
}
function audioIcon() {
  $("#audio").innerHTML = I(muted ? "volume-x" : "volume-2");
  $("#audio").title = muted ? "开启音效" : "关闭音效";
}
function link() {
  return (
    location.origin +
    "/join.html?mode=" +
    mode +
    (mode === "live" ? "&t=" + S.ticket : "")
  );
}
function qr(canvas) {
  QRCode.toCanvas(canvas, link(), {
    width: 660,
    margin: 4,
    errorCorrectionLevel: "M",
    color: { dark: "#240308", light: "#fffaf0" },
  });
}
function showQr() {
  if (!S) return;
  popup(
    '<div class="center"><h2>微信扫码签到</h2><canvas id="big"></canvas><p>工作邮箱 ＋ 生日月日</p><a href="' +
      link() +
      '" target="_blank">打开手机签到页</a></div>',
  );
  qr($("#big"));
}
async function toggle(on) {
  if (!on && S.pad && !(await command("lock"))) return;
  $("#welcome").classList.remove("show");
  draw = on;
  document.body.classList.toggle("drawing", on);
  $("#checkin").hidden = on;
  $("#lottery").hidden = !on;
  refresh();
}
function signed() {
  return S.people.filter((p) => p.signed);
}
function remaining(i) {
  return S.prizes[i].total - S.wins.filter((w) => w.index === i).length;
}
function pool(index = idx) {
  const prize = S.prizes[index];
  return signed().filter((p) => !S.wins.some((w) => w.id === p.id &&
    (!prize?.extra ? !S.prizes[w.index]?.extra : prize.scope === "unwon" || w.index === index)
  ));
}
function prizeScope(prize) {
  return prize.extra ? (prize.scope === "all" ? "全员加抽" : "仅未中奖") : "常规奖";
}
function boundPad() {
  return !!S?.pad?.owner && S.pad.expires > Date.now();
}
function refresh() {
  $("#brand").innerHTML = logo(S);
  $("#badge").textContent = S.demo ? "彩排模式" : "正式场次";
  $("#theme").textContent = S.theme;
  $("#theme").style.fontSize = S.theme.length > 6 ? "8vh" : "";
  $("#subtitle").textContent = S.year + " 年 度 盛 典";
  $("#num").textContent = signed().length;
  $("#total").textContent = "/ " + S.people.length + " 人";
  $(".bar div").style.width =
    (100 * signed().length) / (S.people.length || 1) + "%";
  $("#sim").innerHTML = draw
    ? I("scan-line") + "返回签到"
    : S.admin
      ? I("user-plus") + "模拟签到"
      : I("expand") + "放大签到码";
  $("#sim").hidden = !draw && !S.demo;
  $("#next").innerHTML = draw ? I("play") + "开始抽奖" : I("gift") + "进入抽奖";
  const linked = boundPad();
  $("#quickPrize").hidden = !S.admin;
  $("#remoteBtn").hidden = !S.admin;
  $("#remoteBtn").innerHTML =
    I("scan-line") +
    (!linked
      ? "配对 iPad"
      : !draw
        ? "iPad 已绑定"
        : S.pad.status === "ready" && S.pad.index === idx
          ? "撤销授权"
          : "授权本轮");
  $("#remoteBtn").title = $("#remoteBtn").textContent;
  $("#next").disabled = false;
  if (draw && linked) {
    const ready = S.pad.status === "ready" && S.pad.index === idx;
    $("#next").disabled = ready || S.pad.status === "requested";
    $("#next").innerHTML =
      I("scan-line") + (ready ? "等待嘉宾点击" : "授权本轮");
  }
  if (!draw) {
    qr($("#qr"));
    return;
  }
  idx = Math.min(idx, S.prizes.length - 1);
  let p = S.prizes[idx],
    left = remaining(idx);
  $("#lottery").innerHTML =
    '<img id="gift" src="/gift.png"><div class="prize"><button id="prev" aria-label="上一奖项">' +
    I("chevron-left") +
    "</button><strong>" +
    safe(p.name) +
    '</strong><button id="after" aria-label="下一奖项">' +
    I("chevron-right") +
    "</button></div><h3>" +
    safe(p.gift) +
    '</h3><div class="divider"></div><p>本轮抽取 <b>' +
    Math.min(left, p.batch, pool().length) +
    "</b> 人 · 剩余 " +
    left +
    " 份</p><p>" + (p.extra ? prizeScope(p) + " · " : "") + "可参与 " +
    pool().length +
    " 人</p>";
  $("#prev").onclick = () => choose(-1);
  $("#after").onclick = () => choose(1);
  if (!left) {
    $("#next").textContent = "本奖已抽完";
    $("#next").disabled = false;
  }
}
async function choose(n) {
  if (S.pad && !(await command("lock"))) return;
  idx = (idx + n + S.prizes.length) % S.prizes.length;
  refresh();
}
function apply(r) {
  if (!r || r.same || r.version < S?.version) return;
  const added = S
    ? r.people.filter(
        (p) => p.signed && !S.people.find((o) => o.id === p.id)?.signed,
      )
    : [];
  const wasBound = boundPad();
  S = r;
  if (!wasBound && boundPad() && $("#padLink")) {
    $("dialog").close();
    toast("已绑定本场唯一 iPad");
  }
  if (!r.admin)
    S.wins = [
      ...r.wins,
      ...localWins.filter((w) => !r.wins.some((x) => x.id === w.id &&
        (x.index === w.index || (!r.prizes[x.index]?.extra && !r.prizes[w.index]?.extra)))) ,
    ];
  refresh();
  if ($("dialog").open && $("#addPrize")) $("#addPrize").oninput();
  if (!phase && !draw) window.enterGroup(added);
}
async function poll() {
  try {
    if (!pause && !phase) {
      let r = await api("state");
      if (!pause && !phase) {
        apply(r);
        if (
          boundPad() &&
          S.pad.status === "requested" &&
          draw &&
          S.pad.index === idx
        ) {
          $("dialog").close();
          startDraw();
        }
      }
      if (!conn) {
        toast("连接已恢复");
        conn = true;
      }
    }
  } catch (e) {
    if (conn) toast("正在重新连接签到台");
    conn = false;
  }
  setTimeout(poll, document.hidden ? 4500 : 1500);
}
async function command(op, b = {}) {
  if (pause) return;
  pause = true;
  try {
    let r = await api(op, b);
    apply(r);
    return r;
  } catch (e) {
    if ($("dialog").open) $("#alert").textContent = e.message;
    else toast(e.message);
  } finally {
    pause = false;
  }
}
const delay = (t) => new Promise((resolve) => setTimeout(resolve, t));
async function startDraw() {
  if (!S || phase || pause || !draw) return;
  if (!remaining(idx)) return choose(1);
  if (boundPad() && (S.pad.status !== "requested" || S.pad.index !== idx))
    return toast("已绑定 iPad，请由嘉宾点击开始抽奖");
  if (!pool().length) return toast("暂无可抽奖人员");
  soundOn();
  phase = "spin";
  document.body.classList.add("spinning");
  let beat = setInterval(
    () => note(220 + Math.random() * 480, 0, 0.12, 0.03),
    105,
  );
  for (let i of [3, 2, 1]) {
    $("#count").textContent = i;
    $("#count").animate(
      [
        { transform: "scale(.45)", opacity: 0 },
        { transform: "scale(1)", opacity: 1, offset: 0.28 },
        { transform: "scale(1.3)", opacity: 0 },
      ],
      { duration: 880, fill: "forwards" },
    );
    note(523, 0, 0.45);
    await delay(920);
  }
  clearInterval(beat);
  $("#count").textContent = "";
  let winners;
  if (S.admin) {
    const r = await command("draw", {
      index: idx,
      round: boundPad() ? S.pad.round : undefined,
    });
    if (!r) {
      phase = "";
      document.body.classList.remove("spinning");
      if (S.pad) await command("lock");
      return;
    }
    winners = r.wins.filter((w) => w.round === r.wins.at(-1).round);
  } else {
    let p = S.prizes[idx],
      a = pool(),
      n = Math.min(p.batch, remaining(idx), a.length);
    winners = Array.from({ length: n }, () => ({
      id: a.splice(Math.floor(Math.random() * a.length), 1)[0].id,
      index: idx,
      ...(p.extra ? { extra: true, scope: p.scope } : {}),
      prize: p.name,
      gift: p.gift,
      time: Date.now(),
    }));
    localWins.push(...winners);
    S.wins.push(...winners);
    refresh();
  }
  phase = "won";
  chord([523, 659, 784, 1046, 1318, 1568]);
  window.celebrate();
  showResults(winners);
}
function showResults(winners) {
  const w = $("#win"), size = 15;
  const pages = Math.ceil(winners.length / size);
  w.hidden = false;
  w.innerHTML =
    '<div class="brush">恭喜中奖</div><h2>' +
    safe(S.prizes[idx].name) + " · " + safe(S.prizes[idx].gift) +
    '</h2><div class="winners"></div><div class="winActions">' +
    (pages > 1 ? '<button id="prevWinners">上一页</button><span id="winPage"></span><button id="moreWinners">下一页</button>' : "") +
    '<button class="gold" id="again">完成本轮</button></div>';
  const group = w.querySelector(".winners");
  function renderPage(page) {
    const shown = winners.slice(page * size, (page + 1) * size);
    const cols = Math.ceil(shown.length / (shown.length > 10 ? 3 : shown.length > 5 ? 2 : 1));
    group.classList.toggle("many", shown.length > 5);
    group.style.setProperty("--cols", cols);
    group.innerHTML = shown.map((v, i) => {
      const p = S.people.find((p) => p.id === v.id);
      return '<article style="animation-delay:' + i * 0.08 + 's">' +
        portrait(p) + "<strong>" + safe(p.name) +
        "</strong><span>" + safe(p.nick) + "</span></article>";
    }).join("");
    group.scrollTop = 0;
    if (pages > 1) {
      $("#winPage").textContent = (page + 1) + " / " + pages;
      $("#prevWinners").disabled = page === 0;
      $("#moreWinners").disabled = page === pages - 1;
      $("#prevWinners").onclick = () => renderPage(page - 1);
      $("#moreWinners").onclick = () => renderPage(page + 1);
    }
  }
  renderPage(0);
  $("#again").onclick = finishRound;
}
function finishRound() {
  phase = "";
  $("#win").hidden = true;
  document.body.classList.remove("spinning");
  if (!remaining(idx)) {
    let j = S.prizes.findIndex((_, i) => remaining(i) && pool(i).length);
    if (j >= 0) idx = j;
  }
  refresh();
}
window.addEventListener("load", () => {
  if (pad) ipad();
  else if (phone)
    mobile().catch((e) => {
      $("#form").textContent = e.message;
    });
  else stage();
});
