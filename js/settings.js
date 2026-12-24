"use strict";
/*
 * settings.js：設定畫面
 * 管理使用者代號、方向、頻率、秒數、顏色、形狀，並檢查輸入是否正確。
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
  shape: "circle"                          // circle 圓形燈，full 全螢幕
};
const COLORS = [["白", "#ffffff"], ["紅", "#ff0000"], ["綠", "#00ff00"], ["藍", "#0000ff"], ["黃", "#ffff00"]];
const NUMBER_FIELDS = ["f0", "f1", "sec"];

const settings = Object.assign({}, DEFAULT_SETTINGS, loadData("cff-set", {}));
let currentRun = null;                     // 正在進行的 TestRun
let busy = false;                          // 測試中，避免重複啟動
let message = "";                          // 要顯示給使用者的訊息
const xrSupported = { vr: false, ar: false };

// 這次測試要用的設定值
function currentConfig() {
  return { ...settings[settings.mode], uid: settings.uid.trim(), mode: settings.mode, color: settings.color, shape: settings.shape };
}

// 檢查設定，回傳錯誤訊息；沒問題則回傳空字串
function settingsError() {
  const range = settings[settings.mode];
  if (!settings.uid.trim()) return "請輸入使用者代號。";
  if (!NUMBER_FIELDS.every(k => $(k).value !== "" && $(k).checkValidity())) return "頻率請輸入 0.5–200，秒數請輸入 1–600。";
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
  for (const group of ["mode", "shape"])
    for (const button of $(group).children) button.setAttribute("aria-pressed", button.dataset.v === settings[group]);
  $("lamp").className = settings.shape;
  $("lamp").style.background = settings.color;
}

// 儲存設定，並更新按鈕能不能按、提示文字
function updateControls() {
  saveData("cff-set", settings);
  const error = settingsError(), blocked = !!error || busy;
  $("bScreen").disabled = blocked;
  $("bVR").disabled = blocked || !xrSupported.vr;
  $("bAR").disabled = blocked || !xrSupported.ar;
  $("info").textContent = message || error || (xrSupported.vr || xrSupported.ar ? "可以開始。" : "可以開始螢幕測試。VR、AR 要在支援 WebXR 的頭戴裝置瀏覽器開啟。");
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
    showMessage("");
  };
  for (const group of ["mode", "shape"]) $(group).onclick = e => {
    if (!e.target.dataset.v) return;
    settings[group] = e.target.dataset.v; renderSettings(); showMessage("");
  };
  const setColor = hex => { settings.color = hex; renderSettings(); updateControls(); };
  $("sw").onclick = e => { if (e.target.dataset.c) setColor(e.target.dataset.c); };
  $("color").oninput = e => setColor(e.target.value);
  $("safe").onchange = () => showMessage("");
}
