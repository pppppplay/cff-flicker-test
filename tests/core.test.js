"use strict";
// 核心計算的自動測試。執行方式：node --test tests/core.test.js
const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const source = ["waveform.js", "hardware.js", "test-run.js"].map(f => fs.readFileSync(path.join(__dirname, "../js", f), "utf8")).join("\n");
const { TestRun, waveBrightness, ratePerSecond, secondsNeeded, estimateRefreshRate, displayLimit } = new Function(source + "\nreturn { TestRun, waveBrightness, ratePerSecond, secondsNeeded, estimateRefreshRate, displayLimit };")();

// 模擬一台指定更新率的設備，閃爍 seconds 秒後按停止
function simulate(hz, config, seconds) {
  const run = new TestRun({ color: "#ffffff", shape: "circle", ...config }, "screen");
  let time = 1000; const next = () => run.tick(time += 1000 / hz);
  for (let i = 0; i < 60; i++) next();
  run.press(); next();
  for (let i = 0; i < Math.round(hz * seconds); i++) if (next()) return run;
  run.press(); next();
  return run;
}
const near = (a, b, d = 0.1) => assert.ok(Math.abs(a - b) < d, `${a} 應接近 ${b}`);

test("愈閃愈快：1→60 Hz、60 秒，第 30 秒應為 30.5 Hz", () => {
  const run = simulate(240, { f0: 1, f1: 60, sec: 60 }, 30);
  near(run.freq, 30.5); assert.equal(run.result, "stopped");
});
test("愈閃愈慢：100→10 Hz、90 秒，第 60 秒應為 40 Hz", () => near(simulate(240, { f0: 100, f1: 10, sec: 90 }, 60).freq, 40));
test("時間到沒有按停止", () => assert.equal(simulate(120, { f0: 1, f1: 60, sec: 5 }, 10).result, "timeout"));
test("更新率與設備上限", () => { const run = simulate(120, { f0: 1, f1: 60, sec: 60 }, 1); near(run.refreshRate, 120); near(run.limit, 54); });
test("超過設備上限時亮度固定", () => assert.equal(simulate(60, { f0: 100, f1: 10, sec: 90 }, 5).brightness, 0.5));
test("亮度永遠在 0 到 1 之間", () => {
  for (let f = 1; f <= 54; f++) for (let p = 0; p < 1; p += 0.05) { const b = waveBrightness(p, f, 54); assert.ok(b >= 0 && b <= 1); }
});
test("每秒變化量與秒數互相換算", () => {
  near(ratePerSecond(1, 120, 60), 1.983, 0.001); near(ratePerSecond(100, 10, 90), 1, 0.001); near(secondsNeeded(1, 61, 2), 30, 0.001);
});
test("硬體上限：偶爾掉格不影響結果", () => {
  const times = Array(120).fill(1000 / 120); times[5] = times[60] = 50;
  near(estimateRefreshRate(times), 120); near(displayLimit(120), 54);
});
