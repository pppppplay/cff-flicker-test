"use strict";
/*
 * hardware.js：偵測硬體上限
 * 網頁一打開就量螢幕每秒更新幾次，算出這台設備最高能測到多少 Hz。
 */
const FRAMES_TO_SKIP = 20;       // 剛開始的畫面較不穩定，先略過
const FRAMES_TO_MEASURE = 120;   // 量 120 格，120 Hz 螢幕約 1 秒

const hardware = { refreshRate: null, limit: null };   // 尚未偵測完成時為 null

// 由每一格的間隔（毫秒）算出更新率：去掉最快和最慢各四分之一，取中間的平均
function estimateRefreshRate(frameTimes) {
  const sorted = [...frameTimes].sort((a, b) => a - b);
  const quarter = sorted.length >> 2;
  const middle = sorted.slice(quarter, -quarter);
  return 1000 / (middle.reduce((a, b) => a + b) / middle.length);
}

// 設備上限＝更新率 × 45%（比例設定在 waveform.js）
function displayLimit(refreshRate) { return DISPLAY_LIMIT_RATIO * refreshRate; }

// 開始偵測，完成後呼叫 onDone
function detectHardware(onDone) {
  hardware.refreshRate = hardware.limit = null;
  const frameTimes = [];
  let previous = 0, count = 0;
  const loop = time => {
    if (count++ > FRAMES_TO_SKIP) frameTimes.push(time - previous);
    previous = time;
    if (frameTimes.length < FRAMES_TO_MEASURE) { requestAnimationFrame(loop); return; }
    hardware.refreshRate = estimateRefreshRate(frameTimes);
    hardware.limit = displayLimit(hardware.refreshRate);
    onDone();
  };
  requestAnimationFrame(loop);
}
