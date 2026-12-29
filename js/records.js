"use strict";
/*
 * records.js：測試紀錄
 * 儲存每次結果、顯示表格、匯出 CSV、刪除紀錄。
 */
const MODE_NAMES = { up: "愈閃愈快", down: "愈閃愈慢" };
const SHAPE_NAMES = { circle: "圓形燈", full: "全螢幕" };
const DEVICE_NAMES = { screen: "螢幕", vr: "VR", ar: "AR" };

// 把色碼換成顏色名稱；自己調的顏色沒有名稱，顯示「自訂」加色碼
function colorName(hex) {
  const target = String(hex ?? "").trim().toLowerCase();
  const found = COLORS.find(([, code]) => code.toLowerCase() === target);
  return found ? found[0] + "色" : `自訂 ${hex}`;
}

let records = loadData("cff-rows", []);

function localTime() {
  const d = new Date(), pad = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

// 測試結束後，把結果存成一筆紀錄
function addRecord(run) {
  records.push({
    time: localTime(), uid: run.uid, device: run.device, mode: run.mode,
    f0: run.f0, f1: run.f1, sec: run.sec, color: run.color, shape: run.shape,
    snapToRate: !!run.snapToRate,
    f: run.result === "stopped" ? +run.freq.toFixed(2) : null,   // 停止當下的頻率；沒按停止則留空
    t: +run.elapsedSeconds().toFixed(2),
    res: run.result,
    hz: +run.refreshRate.toFixed(1),
    limit: +run.limit.toFixed(1),
    over: run.freq > run.limit,                                  // true 代表這筆不能當作 CFF
    drop: run.droppedFrames,
    rates: run.supportedRates ?? "",                             // 以下三項只有 VR、AR 有
    reported: run.reportedRate ?? "",
    rateError: run.rateError ?? ""
  });
  saveData("cff-rows", records);
  renderRecords();
}

// 需要提醒的狀況
function recordNote(r) {
  return [
    r.res === "timeout" && "時間到未停止",
    r.over && r.res === "stopped" && `超過設備上限 ${r.limit} Hz`,
    r.drop > 0.02 * r.t * r.hz && "畫面掉格"
  ].filter(Boolean).join("、");
}

// 顯示最近一次結果和表格（最新的在最上面，最多顯示 200 筆）
function renderRecords() {
  const table = $("tb"); table.textContent = "";
  const addRow = (cells, tag) => {
    const row = table.insertRow();
    cells.forEach(text => { const cell = document.createElement(tag); cell.textContent = text; row.append(cell); });
  };
  if (records.length) addRow(["使用者", "停止頻率", "方向", "起始→終點", "秒數", "每秒變化", "顏色", "形狀", "更新率對齊", "設備", "時間", "備註"], "th");
  records.slice(-200).reverse().forEach(r => addRow([
    r.uid, r.f === null ? "—" : r.f.toFixed(1) + " Hz", MODE_NAMES[r.mode], `${r.f0}→${r.f1} Hz`, r.sec, tidy(ratePerSecond(r.f0, r.f1, r.sec)) + " Hz",
    colorName(r.color), SHAPE_NAMES[r.shape], r.snapToRate ? "開" : "關", DEVICE_NAMES[r.device], r.time, recordNote(r)], "td"));

  const last = records[records.length - 1], box = $("last");
  box.textContent = last ? "" : "還沒有紀錄。";
  if (last) {
    const value = document.createElement("b"), note = recordNote(last);
    value.textContent = last.f === null ? "未停止" : last.f.toFixed(1) + " Hz";
    box.append(value, ` ${last.uid}，${MODE_NAMES[last.mode]}${note ? "（" + note + "）" : ""}`);
  }
  for (const id of ["save", "copy", "undo", "clear"]) $(id).disabled = !records.length;
}

// CSV 的欄位：[標題, 取值方式]。要增減欄位，改這裡就好
const CSV_COLUMNS = [
  ["時間", r => r.time], ["使用者代號", r => r.uid], ["設備", r => DEVICE_NAMES[r.device]], ["方向", r => MODE_NAMES[r.mode]],
  ["起始頻率Hz", r => r.f0], ["終點頻率Hz", r => r.f1], ["設定秒數", r => r.sec], ["每秒變化Hz", r => +ratePerSecond(r.f0, r.f1, r.sec).toFixed(3)], ["顏色", r => colorName(r.color)], ["形狀", r => SHAPE_NAMES[r.shape]],
  ["配合更新率", r => r.snapToRate ? "開" : "關"],
  ["停止頻率Hz", r => r.f], ["經過秒數", r => r.t], ["結果", r => r.res === "stopped" ? "已停止" : "時間到未停止"],
  ["更新率Hz", r => r.hz], ["設備上限Hz", r => r.limit], ["超過設備上限", r => r.over ? "是" : "否"], ["掉格數", r => r.drop],
  ["裝置支援更新率", r => r.rates], ["裝置回報更新率", r => r.reported], ["切換更新率錯誤", r => r.rateError]
];
function buildCsv() {
  const quote = value => {
    let s = String(value ?? "");
    if (/^[=+\-@]/.test(s)) s = "'" + s;   // 避免 Excel 把文字當成公式執行
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const lines = [CSV_COLUMNS.map(c => c[0]), ...records.map(r => CSV_COLUMNS.map(c => c[1](r)))];
  return lines.map(line => line.map(quote).join(",")).join("\r\n");
}

// 綁定匯出、複製、刪除按鈕
function setupRecords() {
  $("save").onclick = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\ufeff" + buildCsv()], { type: "text/csv" })); // \ufeff 讓 Excel 正確顯示中文
    link.download = "CFF_" + localTime().replace(/[-:]/g, "").replace(" ", "_") + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  };
  $("copy").onclick = async () => {
    try { await navigator.clipboard.writeText(buildCsv()); $("copy").textContent = "已複製"; }
    catch (e) { $("copy").textContent = "無法複製"; }
    setTimeout(() => { $("copy").textContent = "複製 CSV"; }, 1500);
  };
  $("undo").onclick = () => { records.pop(); saveData("cff-rows", records); renderRecords(); };

  let confirmUntil = 0;                    // 全部清除要在 4 秒內按兩次
  $("clear").onclick = () => {
    if (Date.now() > confirmUntil) {
      confirmUntil = Date.now() + 4000;
      $("clear").textContent = "再按一次確認清除";
      setTimeout(() => { $("clear").textContent = "全部清除"; }, 4000);
      return;
    }
    confirmUntil = 0; records = []; saveData("cff-rows", records); renderRecords();
    $("clear").textContent = "全部清除";
  };
}
