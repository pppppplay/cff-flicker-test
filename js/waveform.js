"use strict";
/*
 * waveform.js：計算燈光「現在應該多亮」
 * 只有數學計算，不碰畫面，所以可以單獨測試。
 */

// 設備能可靠呈現的最高閃爍頻率＝更新率的 45%
// 例：60 Hz → 27 Hz，120 Hz → 54 Hz，240 Hz → 108 Hz
const DISPLAY_LIMIT_RATIO = 0.45;

// 每秒要改變多少 Hz ＝（終點 − 起始）÷ 秒數。例：60 秒內 1 → 120 Hz，每秒約 1.98 Hz
function ratePerSecond(startFreq, endFreq, seconds) { return Math.abs(endFreq - startFreq) / seconds; }

// 反過來：每秒改變多少 Hz，需要幾秒才會到終點
function secondsNeeded(startFreq, endFreq, rate) { return Math.abs(endFreq - startFreq) / rate; }

/**
 * 算出某個時間點的亮度（0 全暗，1 全亮）。
 * 低頻時接近「全亮／全暗」切換，高頻時平滑轉為正弦波，減少取樣造成的假影。
 * @param {number} phase 目前在一個閃爍週期中的位置（0 到 1）
 * @param {number} freq  目前頻率（Hz）
 * @param {number} limit 設備上限（Hz）
 */
function waveBrightness(phase, freq, limit) {
  const sharpness = Math.max(0.01, 0.5 * (limit / freq - 1)); // 愈大愈接近方波
  return 0.5 + 0.5 * Math.tanh(sharpness * Math.sin(2 * Math.PI * phase)) / Math.tanh(sharpness);
}

// 把目標頻率貼齊到最接近且能整除螢幕更新率的頻率（例如 120 Hz 下 120 / k）
function alignFreqToRefreshRate(freq, refreshRate) {
  if (!refreshRate || refreshRate <= 0 || !Number.isFinite(freq)) return freq;
  const maxDiv = Math.max(1, Math.floor(refreshRate / 0.5));
  const minDiv = Math.max(1, Math.ceil(refreshRate / Math.max(freq, 0.5)));
  let bestFreq = freq;
  let bestDiff = Infinity;
  for (let k = Math.max(1, minDiv - 1); k <= maxDiv; k++) {
    const candidate = refreshRate / k;
    const diff = Math.abs(candidate - freq);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestFreq = candidate;
    }
  }
  return bestFreq;
}

// 螢幕的色碼數值和實際亮度不成正比，以下兩個函式負責換算（sRGB 標準公式）
function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
function linearToSrgb(c) {
  return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
}

// 把 "#ff0000" 這種色碼套用亮度，回傳 [紅, 綠, 藍]，每個值 0 到 1
function colorAtBrightness(hex, brightness) {
  return [1, 3, 5].map(i => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return linearToSrgb(srgbToLinear(channel) * brightness);
  });
}
```[cite: 14]

貼好回「下」我就給 `js/test-run.js`[cite: 13]。
