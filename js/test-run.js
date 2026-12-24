"use strict";
/*
 * test-run.js：一次測試的核心流程
 * 螢幕、VR、AR 都用同一個 TestRun，所以三種設備的計算方式完全相同。
 *
 * 流程：ready（穩定亮著，同時量更新率）→ running（閃爍）→ 結束
 */
class TestRun {
  /**
   * @param {object} config 設定值：uid, mode, f0 起始頻率, f1 終點頻率, sec 秒數, color, shape
   * @param {string} device "screen"、"vr" 或 "ar"
   */
  constructor(config, device) {
    Object.assign(this, config);
    this.device = device;
    this.state = "ready";
    this.freq = config.f0;      // 目前頻率
    this.brightness = 0.5;      // 目前亮度
    this.phase = 0;             // 閃爍週期中的位置
    this.frames = 0;            // 開始閃爍後經過的畫面格數
    this.droppedFrames = 0;     // 設備來不及顯示而漏掉的格數
    this.frameTimes = [];       // 準備階段每一格的間隔，用來計算更新率
    this.previousTime = 0;
    this.startRequested = false;
    this.stopRequested = false;
    this.result = null;         // "stopped" 使用者按停止；"timeout" 時間到
  }

  // 使用者點畫面、按空白鍵或扳機：第一次是開始，第二次是停止
  press() {
    if (this.state === "ready") this.startRequested = true;
    else this.stopRequested = true;
  }

  // 每顯示一格畫面呼叫一次（time 單位為毫秒）。回傳 true 代表測試結束
  tick(time) {
    const interval = this.previousTime ? time - this.previousTime : 0;
    this.previousTime = time;

    if (this.state === "ready") {
      if (interval > 0) this.frameTimes.push(interval);
      if (this.frameTimes.length > 120) this.frameTimes.shift();
      if (this.startRequested && this.frameTimes.length >= 40) this.begin();
      return false;
    }
    if (this.stopRequested) { this.result = "stopped"; return true; }

    // 這次經過幾格；大於 1 代表中間有掉格
    const steps = Math.max(1, Math.round(interval * this.refreshRate / 1000));
    this.frames += steps;
    this.droppedFrames += steps - 1;

    const elapsed = this.elapsedSeconds();
    if (elapsed >= this.sec) { this.freq = this.f1; this.result = "timeout"; return true; }

    // 頻率隨時間等速改變：起始 +（終點 − 起始）× 時間比例
    this.freq = this.f0 + (this.f1 - this.f0) * elapsed / this.sec;
    this.phase = (this.phase + steps * this.freq / this.refreshRate) % 1;

    // 超過設備上限時維持穩定亮度，避免出現錯誤的慢速閃爍
    this.brightness = this.freq > this.limit ? 0.5 : waveBrightness(this.phase, this.freq, this.limit);
    return false;
  }

  // 開始閃爍：去掉最快和最慢各四分之一，取中間的平均算出更新率
  begin() {
    const sorted = [...this.frameTimes].sort((a, b) => a - b);
    const quarter = sorted.length >> 2;
    const middle = sorted.slice(quarter, -quarter);
    this.refreshRate = 1000 / (middle.reduce((a, b) => a + b) / middle.length);
    this.limit = DISPLAY_LIMIT_RATIO * this.refreshRate;
    this.state = "running";
  }

  elapsedSeconds() { return this.frames / this.refreshRate; }

  // 目前要畫出的顏色 [紅, 綠, 藍]，每個值 0 到 1
  currentColor() { return colorAtBrightness(this.color, this.brightness); }
}
