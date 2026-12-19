function popup(html) {
  $("#inside").innerHTML = html + '<div id="alert"></div>';
  if (!$("dialog").open) $("dialog").showModal();
}
async function pair(replace = false) {
  soundOn();
  if (boundPad()) {
    if (!draw) {
      toast("已绑定一台 iPad，进入抽奖后可授权本轮");
      return;
    }
    if (S.pad.status === "requested") return;
    if (S.pad.status === "ready") {
      if (await command("lock")) toast("已撤销本轮授权");
      return;
    }
    if (await command("arm", { index: idx }))
      toast("已授权 iPad 抽取" + S.prizes[idx].name);
    return;
  }
  if (!S.pad || replace === true || S.pad.expires < Date.now()) {
    if (!(await command("pair", { index: idx }))) return;
  }
  const url = location.origin + "/pad.html?mode=" + mode + "#" + S.pad.token;
  popup(
    '<div class="center"><h2>嘉宾 iPad 配对</h2><p>请暂停投屏，用指定 iPad 的相机扫码，点「绑定这台 iPad」。配对码 10 分钟内有效。</p><canvas id="big"></canvas><p><a target="_blank" id="padLink" href="' +
      url +
      '">打开嘉宾抽奖器</a></p><button id="disconnect">断开配对</button> <button id="relink">更换配对码</button></div>',
  );
  QRCode.toCanvas($("#big"), url, { width: 600, margin: 4 });
  $("#disconnect").onclick = unpair;
  $("#relink").onclick = () => pair(true);
}
async function unpair() {
  if (boundPad() && !confirm("断开后，原 iPad 将不能抽奖。确认断开？")) return;
  if (await command("unpair")) {
    $("dialog").close();
    toast("已断开 iPad");
  }
}
async function ipad() {
  document.body.className = "phone ipad";
  app.innerHTML =
    '<main><div class="sub">嘉 宾 抽 奖</div><div class="brush" id="title">正在配对</div><img src="/gift.png"><h2></h2><button class="gold" disabled>请稍候</button><p></p></main>';
  const slot = "galaRemote:" + mode;
  const token = location.hash.slice(1) || localStorage.getItem(slot) || "";
  const device =
    localStorage.getItem("galaDevice") ||
    Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("");
  localStorage.setItem("galaDevice", device);
  history.replaceState(null, "", location.pathname + location.search);
  let round,
    pending = false,
    queued,
    terminal = false,
    status;
  const btn = $("button");
  if (!token) {
    $("#title").textContent = "请先配对";
    btn.hidden = true;
    $("p").textContent = "用指定 iPad 的相机扫描主持人配对码";
    return;
  }
  async function sync(op = "remote") {
    if (terminal) return;
    if (pending) {
      if (op !== "remote") queued = { op, round };
      return;
    }
    pending = true;
    if (op !== "remote") btn.disabled = true;
    try {
      const r = await api(op, { token, round, device });
      round = r.round;
      status = r.status;
      if (status !== "unbound") localStorage.setItem(slot, token);
      $(".sub").innerHTML = logo(r) + " · 嘉宾抽奖";
      $("#title").textContent =
        status === "unbound"
          ? "设备配对"
          : status === "idle"
            ? "已绑定"
            : r.prize;
      $("h2").textContent =
        status === "unbound"
          ? "仅限本场指定设备"
          : status === "idle"
            ? "请等待主持人授权"
            : r.gift;
      btn.disabled = !["unbound", "ready"].includes(status);
      btn.textContent = {
        unbound: "绑定这台 iPad",
        ready: "开始抽奖",
        done: "本轮已揭晓",
        requested: "请看大屏",
        idle: "等待主持人",
      }[status];
      $("p").textContent = {
        unbound: "仅可绑定一台，换机须由主持人断开配对",
        ready: "轻触一次，大屏同步开奖",
        done: "请交给下一位嘉宾，无需重新扫码",
        requested: "已发送开奖指令",
        idle: "请保留此页面，全场共用同一台 iPad",
      }[status];
    } catch (e) {
      if (/已绑定另一台|已失效|重新配对/.test(e.message)) {
        terminal = true;
        if (localStorage.getItem(slot) === token) localStorage.removeItem(slot);
        $("#title").textContent = "未连接";
        $("h2").textContent = "";
        btn.hidden = true;
      }
      $("p").textContent = e.message;
      btn.disabled = true;
      btn.textContent = "等待连接";
    } finally {
      pending = false;
      if (queued) {
        const next = queued;
        queued = null;
        if (!btn.disabled && next.round === round) sync(next.op);
      }
    }
  }
  btn.onclick = () => {
    soundOn();
    note();
    sync(status === "unbound" ? "bind" : "press");
  };
  await sync();
  setInterval(() => {
    if (!document.hidden) sync();
  }, 1300);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) sync();
  });
}
const excel = () =>
  window.ExcelJS
    ? Promise.resolve()
    : new Promise((res, rej) => {
        let a = document.createElement("script");
        a.src = "/excel.js";
        a.onload = res;
        a.onerror = rej;
        document.head.append(a);
      });
const cols = {
  people: ["真实姓名", "微信昵称", "工作邮箱", "生日月日", "部门"],
  prizes: ["奖项", "奖品名称", "数量", "每轮抽取"],
  wins: ["奖项", "奖品名称", "真实姓名", "微信昵称", "部门", "开奖时间"],
};
async function exportSheet(type) {
  await excel();
  const book = new ExcelJS.Workbook(),
    ws = book.addWorksheet("年会");
  ws.addRow(cols[type]);
  const list =
    type === "people"
      ? [["林晓", "微光", "star1@example.com", "0308", "产品部"]]
      : type === "prizes"
        ? S.prizes.map((p) => [p.name, p.gift, p.total, p.batch])
        : S.wins.map((w) => {
            let p = S.people.find((p) => p.id === w.id);
            return [
              w.prize,
              w.gift,
              p.name,
              p.nick,
              p.dept,
              new Date(w.time).toLocaleString("zh-CN"),
            ];
          });
  list.forEach((r) => ws.addRow(r));
  ws.columns.forEach((c, i) => (c.width = i === 2 || i === 5 ? 31 : 21));
  ws.getRow(1).eachCell((c) => {
    c.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF890B16" },
    };
    c.font = { bold: true, color: { argb: "FFFFE598" } };
  });
  if (type === "people") ws.getColumn(4).numFmt = "@";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()]));
  a.download =
    { people: "员工名单模板", prizes: "奖品模板", wins: "中奖名单" }[type] +
    ".xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function importSheet(type, file) {
  try {
    if (!file) return;
    if (file.size > 4000000) throw Error("请上传 4MB 内的 Excel 文件");
    await excel();
    let book = new ExcelJS.Workbook();
    await book.xlsx.load(await file.arrayBuffer());
    const rows = [];
    book.worksheets[0].eachRow((row) =>
      rows.push(cols[type].map((_, i) => row.getCell(i + 1).text.trim())),
    );
    if (JSON.stringify(rows.shift()) !== JSON.stringify(cols[type]))
      throw Error("列名与模板不一致，请先下载模板");
    if (!rows.length) throw Error("未找到数据");
    if (
      confirm(
        "用 " +
          rows.length +
          " 行数据替换当前" +
          (type === "people" ? "名单" : "奖品") +
          "？",
      ) &&
      (await command(type, { rows }))
    )
      panel(type);
  } catch (e) {
    $("#alert").textContent = e.message;
  }
}
function panel(tab) {
  if (!S || phase) return;
  const is = S.admin,
    d = S.demo;
  let tabs = {
    settings: "活动配置",
    people: "人员签到",
    prizes: "奖项设置",
    wins: "中奖名单",
  };
  popup(
    "<h2>年会控制台 · " +
      (d ? "彩排" : "正式") +
      '</h2><div class="tabs">' +
      Object.entries(tabs)
        .map(
          ([k, v]) =>
            '<button class="' +
            (tab === k ? "active" : "") +
            '" data-tab="' +
            k +
            '">' +
            v +
            "</button>",
        )
        .join("") +
      '</div><div id="content"></div>',
  );
  document
    .querySelectorAll("[data-tab]")
    .forEach((b) => (b.onclick = () => panel(b.dataset.tab)));
  const content = $("#content");
  if (tab === "settings") {
    if (!is) {
      content.innerHTML =
        '<p>当前为访客彩排，抽奖结果仅本页可见。管理活动请从主持人专用文件进入。</p><button id="localReset">重置本页抽奖</button>';
      $("#localReset").onclick = () => location.reload();
      return;
    }
    content.innerHTML =
      '<div class="tools"><button id="switch" class="primary">' +
      (d ? "切换到正式场次" : "返回虚拟彩排") +
      '</button><button id="reset" class="danger">' +
      (d ? "重置彩排" : "清除正式数据") +
      "</button>" +
      (S.pad ? '<button id="unpair">断开 iPad</button>' : "") +
      "</div><p>正式与彩排独立保存。请在非投屏状态下管理个人资料。" +
      (d ? "彩排页为公开演示，请使用虚拟资料。" : "") +
      '</p><form><label>公司名称<input name="brand" required maxlength="14" value="' +
      safe(S.brand) +
      '"></label><label>年会主题<input name="theme" required maxlength="10" value="' +
      safe(S.theme) +
      '"></label><label>年份<input name="year" required maxlength="4" value="' +
      safe(S.year) +
      '"></label><div id="logoInputs"></div><button class="primary">保存活动信息</button></form><p><a href="/credits.txt" target="_blank">素材授权</a></p>';
    $("#logoInputs").innerHTML = ["logo", "logo2"]
      .map(
        (k, i) =>
          '<div class="row">' +
          (S[k] ? '<img src="' + S[k] + '" width="68">' : "") +
          "<label>" +
          ["和裕网络", "索氧音乐"][i] +
          ' Logo · 透明 PNG 优先<input id="' +
          k +
          'File" type="file" accept="image/png,image/jpeg,image/webp"></label><label><input type="checkbox" id="' +
          k +
          'Clear"> 移除</label></div>',
      )
      .join("");
    $("#switch").onclick = () => {
      sessionStorage.mode = d ? "live" : "demo";
      location.reload();
    };
    $("#reset").onclick = async () => {
      if (
        d
          ? !confirm("重置全部虚拟签到、抽奖与配对？")
          : prompt(
              "将删除正式名单、设置及抽奖记录，请先导出。输入“清除正式数据”继续",
            ) !== "清除正式数据"
      )
        return;
      if (await command(d ? "reset" : "clear", { confirm: "清除正式数据" }))
        location.reload();
    };
    if (S.pad) $("#unpair").onclick = unpair;
    if (!d) {
      const note = document.createElement("p");
      note.textContent = "如已启用小程序正式版，请从小程序内扫描大屏签到码。重新导入名单后请重新扫码。";
      content.append(note);
    }
    $("form").onsubmit = async (e) => {
      e.preventDefault();
      try {
        let b = Object.fromEntries(new FormData(e.target));
        for (let k of ["logo", "logo2"]) {
          const input = $("#" + k + "File");
          if ($("#" + k + "Clear").checked) b[k] = "";
          else if (input.files[0]) b[k] = await photoFile(input.files[0], true);
        }
        if (await command("brand", b)) $("dialog").close();
      } catch (e) {
        $("#alert").textContent = e.message;
      }
    };
  } else if (tab === "wins") {
    content.innerHTML =
      '<div class="tools"><button id="download">' +
      I("download") +
      "导出中奖名单</button>共 " +
      S.wins.length +
      " 人</div>" +
      S.wins
        .map((w) => {
          let p = S.people.find((p) => p.id === w.id);
          return (
            '<div class="row">' +
            portrait(p) +
            "<div>" +
            safe(p.name) +
            " · " +
            safe(p.nick) +
            "<small>" +
            safe(p.dept) +
            "</small></div><b>" +
            safe(w.prize) +
            " · " +
            safe(w.gift) +
            "</b></div>"
          );
        })
        .join("");
    $("#download").onclick = () => exportSheet(tab);
  } else {
    const roster = tab === "people",
      can = is && (!roster || !d);
    let tools =
      '<div class="tools"><button id="download">' +
      I("download") +
      "下载模板</button>" +
      (can
        ? '<button id="upload">' +
          I("upload") +
          '导入 Excel</button><input hidden type="file" id="file" accept=".xlsx">'
        : "") +
      "</div>";
    if (roster) {
      content.innerHTML =
        tools +
        "<p>已签到 " +
        signed().length +
        " / " +
        S.people.length +
        " 人。" +
        (d
          ? "虚拟邮箱使用 star25@example.com 等，生日 0308。真实名单请切到正式场次导入。"
          : "邮箱不重复，生日只填四位月日。点头像更换图片。") +
        "</p>" +
        S.people
          .map(
            (p) =>
              '<div class="row"><label>' +
              portrait(p) +
              (is
                ? '<input type="file" hidden accept="image/*" data-photo="' +
                  p.id +
                  '">'
                : "") +
              "</label><div>" +
              safe(p.name) +
              " · " +
              safe(p.nick) +
              "<small>" +
              safe(p.email || p.dept) +
              "</small></div>" +
              (p.signed
                ? "已签到"
                : is
                  ? '<button data-sign="' + p.id + '">补签</button>'
                  : "未签到") +
              "</div>",
          )
          .join("");
      document.querySelectorAll("[data-sign]").forEach(
        (el) =>
          (el.onclick = async () => {
            if (await command("sign", { id: +el.dataset.sign })) panel(tab);
          }),
      );
      document.querySelectorAll("[data-photo]").forEach(
        (el) =>
          (el.onchange = async () => {
            try {
              if (
                el.files[0] &&
                (await command("avatar", {
                  id: +el.dataset.photo,
                  avatar: await photoFile(el.files[0]),
                }))
              )
                panel(tab);
            } catch (e) {
              $("#alert").textContent = e.message;
            }
          }),
      );
    } else
      content.innerHTML =
        tools +
        "<p>共 " +
        S.prizes.reduce((a, p) => a + p.total, 0) +
        " 份 · 按表格顺序抽取，每人限中一次。" +
        (S.wins.length ? "已开奖，奖单锁定。" : "") +
        "</p>" +
        S.prizes
          .map(
            (p, i) =>
              '<div class="row"><div>' +
              safe(p.name) +
              " · " +
              safe(p.gift) +
              "<small>每轮 " +
              p.batch +
              " 人</small></div><b>剩余 " +
              remaining(i) +
              " / " +
              p.total +
              "</b></div>",
          )
          .join("");
    $("#download").onclick = () => exportSheet(tab);
    if (can) {
      $("#upload").onclick = () => $("#file").click();
      $("#file").onchange = () => importSheet(tab, $("#file").files[0]);
    }
  }
}
