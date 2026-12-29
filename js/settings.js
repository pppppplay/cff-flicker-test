"use strict";
/*
 * settings.js：設定畫面
 * 管理使用者代號、方向、頻率、秒數、每秒變化量、顏色、形狀、更新率對齊開關，並檢查輸入是否正確。
 * 也負責顯示硬體偵測結果。
 */
const $ = id => document.getElementById(id);

// 從瀏覽器讀取、儲存資料（無法使用時不影響測試）
function loadData(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
}
function saveData(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
}

// 預設值；要改預設的頻率或秒數，改這裡就好
const DEFAULT_SETTINGS = {
  uid: "",
  mode: "up",                              // up 愈閃愈快，down 愈閃愈慢
  up: { f0: 1, f1: 60, sec: 60 },          // f0 起始頻率，f1 終點頻率，sec 秒數
  down: { f0: 100, f1: 10, sec: 90 },
  color: "#ffffff",
  shape: "circle",                         // circle 圓形燈，full 全螢幕
  snapToRate: false                        // 預設關：是否貼齊最接近且可整除更新率的頻率
};
const COLORS = [["白", "#ffffff"], ["紅", "#ff0000"], ["綠", "#00ff00"], ["藍", "#0000ff"], ["黃", "#ffff00"]];
const LIMIT_TOLERANCE = 0.2;                // 每次量到的上限會有微小誤差（Hz）
const NUMBER_FIELDS = ["f0", "f1", "sec"];

const settings = Object.assign({}, DEFAULT_SETTINGS, loadData("cff-set", {}));
let currentRun = null;                     // 正在進行的 TestRun
let busy = false;                          // 測試中，避免重複啟動
let message = "";                          // 要顯示給使用者的訊息
const xrSupported = { vr: false, ar: false };

// 這次測試要用的設定值
function currentConfig() {
  return {
    ...settings[settings.mode],
    uid: settings.uid.trim(),
    mode: settings.mode,
    color: settings.color,
    shape: settings.shape,
    snapToRate: settings.snapToRate
  };
}

// 檢查設定，回傳錯誤訊息；沒問題則回傳空字串
function settingsError() {
  const range = settings[settings.mode];
  if (!settings.uid.trim()) return "請輸入使用者代號。";
  if (!NUMBER_FIELDS.every(k => $(k).value !== "" && $(k).checkValidity())) return "頻率請輸入 0.5–200，秒數請輸入 1–600。";
  if (!$("rate").checkValidity() || $("rate").value === "") return "每秒變化量請輸入大於 0 的數字。";
  if (!hardware.limit) return "正在偵測硬體上限，請稍候…";
  if (settings.mode === "up" && range.f1 <= range.f0) return "愈閃愈快時，終點頻率要高於起始頻率。";
  if (settings.mode === "down" && range.f1 >= range.f0) return "愈閃愈慢時，終點頻率要低於起始頻率。";
  if (!$("safe").checked) return "請先勾選安全確認。";
  return "";
}

// 把設定值顯示到畫面上
function renderSettings() {
  $("uid").value = settings.uid;
  $("color").value = settings.color;
  for (const k of NUMBER_FIELDS) $(k).value = settings[settings.mode][k];
  $("rateName").textContent = settings.mode === "up" ? "每秒增加 (Hz)" : "每秒減少 (Hz)";
  showRate();
  for (const group of ["mode", "shape"])
    for (const button of $(group).children) button.setAttribute("aria-pressed", button.dataset.v === settings[group]);
  for (const button of $("snapRate").children)
    button.setAttribute("aria-pressed", button.dataset.v === (settings.snapToRate ? "on" : "off"));
  $("lamp").className = settings.shape;
  $("lamp").style.background = settings.color;
}

// 小數最多三位，去掉多餘的 0
function tidy(number) { return String(+number.toFixed(3)); }

// 依起始、終點、秒數，算出每秒變化量並顯示
function showRate() {
  const { f0, f1, sec } = settings[settings.mode], rate = ratePerSecond(f0, f1, sec);
  $("rate").value = Number.isFinite(rate) && rate > 0 ? tidy(rate) : "";
}

// 使用者直接輸入每秒變化量時，反過來算出秒數
function applyRate() {
  const range = settings[settings.mode], rate = Number($("rate").value);
  if (!(rate > 0)) return;
  const sec = +secondsNeeded(range.f0, range.f1, rate).toFixed(3);
  settings[settings.mode] = { ...range, sec };
  $("sec").value = sec;
}

// 顯示硬體偵測結果
function renderHardware() {
  const done = !!hardware.limit;
  $("hw").textContent = done
    ? `螢幕更新率 ${hardware.refreshRate.toFixed(1)} Hz，最高可測 ${hardware.limit.toFixed(1)} Hz`
    : "正在偵測硬體上限…";
  $("hwNote").textContent = !done ? "" : hardware.limit < 50
    ? "一般人的 CFF 約 30–50 Hz，這台設備可能測不到。請改用 120 Hz 以上的螢幕，並在系統設定中開啟高更新率。"
    : "可涵蓋一般人的 CFF 範圍（約 30–50 Hz）。";
}

function runDetection() {
  detectHardware(() => { renderHardware(); updateControls(); });
  renderHardware(); updateControls();
}

// 把設備上限填入設定：愈閃愈快填終點，愈閃愈慢填起始
function applyLimit() {
  const field = settings.mode === "up" ? "f1" : "f0";
  settings[settings.mode] = { ...settings[settings.mode], [field]: Math.floor(hardware.limit + LIMIT_TOLERANCE) };
  renderSettings(); showMessage("");
}

// 沒有錯誤時的提示：說明變化速度，並提醒是否超過設備上限
function readyText() {
  const { f0, f1, sec } = settings[settings.mode], verb = settings.mode === "up" ? "增加" : "減少";
  let text = `可以開始。每秒${verb} ${tidy(ratePerSecond(f0, f1, sec))} Hz，${tidy(sec)} 秒從 ${f0} 到 ${f1} Hz。`;
  if (Math.max(f0, f1) > hardware.limit + LIMIT_TOLERANCE) text += `超過 ${hardware.limit.toFixed(1)} Hz 的部分，這台螢幕閃不出來，燈會穩定亮著。`;
  if (!xrSupported.vr && !xrSupported.ar) text += "VR、AR 要用支援 WebXR 的頭戴裝置瀏覽器開啟。";
  return text;
}

// 儲存設定，並更新按鈕能不能按、提示文字
function updateControls() {
  saveData("cff-set", settings);
  const error = settingsError(), blocked = !!error || busy;
  $("bScreen").disabled = blocked;
  $("bVR").disabled = blocked || !xrSupported.vr;
  $("bAR").disabled = blocked || !xrSupported.ar;
  $("info").textContent = message || error || readyText();
  $("detect").disabled = $("useLimit").disabled = !hardware.limit || busy;
}
function showMessage(text) { message = text; updateControls(); }

// 綁定所有設定欄位的操作
function setupSettings() {
  $("sw").innerHTML = COLORS.map(([name, hex]) =>
    `<button data-c="${hex}" aria-label="${name}色" title="${name}" style="background:${hex}"></button>`).join("") +
    '<input id="color" type="color" aria-label="自訂顏色">';

  $("uid").oninput = e => { settings.uid = e.target.value; showMessage(""); };
  for (const k of NUMBER_FIELDS) $(k).oninput = e => {
    settings[settings.mode] = { ...settings[settings.mode], [k]: Number(e.target.value) };
    showRate(); showMessage("");
  };
  $("rate").oninput = () => { applyRate(); showMessage(""); };
  $("detect").onclick = runDetection;
  $("useLimit").onclick = applyLimit;
  for (const group of ["mode", "shape"]) $(group).onclick = e => {
    if (!e.target.dataset.v) return;
    settings[group] = e.target.dataset.v; renderSettings(); showMessage("");
  };
  $("snapRate").onclick = e => {
    if (!e.target.dataset.v) return;
    settings.snapToRate = e.target.dataset.v === "on";
    renderSettings(); showMessage("");
  };
  const setColor = hex => { settings.color = hex; renderSettings(); updateControls(); };
  $("sw").onclick = e => { if (e.target.dataset.c) setColor(e.target.dataset.c); };
  $("color").oninput = e => setColor(e.target.value);
  $("safe").onchange = () => showMessage("");
}
