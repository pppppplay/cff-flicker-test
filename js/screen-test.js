"use strict";
/*
 * screen-test.js：手機與電腦螢幕的測試畫面
 * 負責進入全螢幕、每一格畫出燈光、接收點擊和按鍵。
 */
let animationId = 0, wakeLock = null, enteredFullscreen = false;

function startScreenTest() {
  if (settingsError() || busy) return;
  document.activeElement?.blur();
  busy = true; updateControls();
  const run = currentRun = new TestRun(currentConfig(), "screen");
  $("stage").style.display = "block";
  $("tip").style.display = "";

  enteredFullscreen = false;
  document.documentElement.requestFullscreen?.().then(() => { enteredFullscreen = true; }).catch(() => {});
  // 測試期間不讓螢幕自動關閉
  navigator.wakeLock?.request("screen").then(lock => { if (currentRun) wakeLock = lock; else lock.release(); }).catch(() => {});

  const loop = time => {
    if (currentRun !== run) return;
    if (run.tick(time)) { endScreenTest(true); return; }
    if (run.state === "running") $("tip").style.display = "none";
    drawLamp(run);
    animationId = requestAnimationFrame(loop);
  };
  animationId = requestAnimationFrame(loop);
}

// 在黑底上畫圓形燈，或填滿整個螢幕
function drawLamp(run) {
  const canvas = $("cv"), ctx = canvas.getContext("2d"), ratio = devicePixelRatio || 1;
  const w = Math.round(innerWidth * ratio), h = Math.round(innerHeight * ratio);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = `rgb(${run.currentColor().map(v => Math.round(v * 255)).join(",")})`;
  if (run.shape === "full") { ctx.fillRect(0, 0, w, h); return; }
  ctx.beginPath(); ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.2, 0, 2 * Math.PI); ctx.fill(); // 直徑＝短邊的 40%
}

// 結束測試；save 為 false 代表取消，不留紀錄
function endScreenTest(save) {
  if (!currentRun || currentRun.device !== "screen") return;
  const run = currentRun;
  currentRun = null; busy = false;
  cancelAnimationFrame(animationId);
  $("stage").style.display = "none";
  wakeLock?.release().catch(() => {}); wakeLock = null;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (save) addRecord(run);
  showMessage("");
}

function setupScreenTest() {
  $("bScreen").onclick = startScreenTest;
  $("stage").addEventListener("pointerdown", e => { if (e.target !== $("x")) currentRun?.press(); });
  $("x").onclick = () => endScreenTest(false);
  addEventListener("keydown", e => {
    if (!currentRun) return;
    if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); if (!e.repeat) currentRun.press(); }
    if (e.code === "Escape") endScreenTest(false);
  });
  // 離開全螢幕或切到別的 App 時，取消這次測試
  document.addEventListener("fullscreenchange", () => { if (enteredFullscreen && !document.fullscreenElement) endScreenTest(false); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) endScreenTest(false); });
}
