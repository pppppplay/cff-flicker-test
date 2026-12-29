# 程式碼導覽

說明每個檔案在做什麼，以及想改某個功能時該去哪裡改。

## 整體流程

```
開啟網頁（index.html）
  → main.js 啟動各部分
  → hardware.js 偵測螢幕更新率，算出設備上限
  → settings.js 使用者輸入設定，檢查是否正確
  → screen-test.js（螢幕）或 xr-test.js（VR、AR）顯示燈光
       每一格畫面都問 test-run.js：「現在頻率多少？」
       test-run.js 再問 waveform.js：「現在該多亮？」
  → 使用者按停止
  → records.js 儲存結果、更新表格、匯出 CSV
```

螢幕、VR、AR 共用 `test-run.js` 和 `waveform.js`，差別只在畫面怎麼顯示。

## 各檔案說明

### js/waveform.js：計算亮度

| 函式 | 用途 |
|---|---|
| `waveBrightness` | 依頻率和時間位置算出亮度，低頻像開關燈，高頻為正弦波 |
| `ratePerSecond`、`secondsNeeded` | 每秒變化量與秒數互相換算 |
| `srgbToLinear`、`linearToSrgb` | 色碼與實際亮度互相換算 |
| `colorAtBrightness` | 把選擇的顏色套上目前亮度 |

### js/hardware.js：偵測硬體上限

| 函式 | 用途 |
|---|---|
| `detectHardware` | 量 120 格畫面的間隔，算出更新率和上限 |
| `estimateRefreshRate` | 由畫面間隔算出更新率，會排除偶發的掉格 |
| `displayLimit` | 上限 = 更新率 × 45% |

量到的是瀏覽器目前更新畫面的速度，不是用儀器量螢幕發出的光。每次測試開始時會再量一次，CSV 記錄的是測試當下的數值。

### js/test-run.js：測試核心

`TestRun` 代表一次測試。

| 函式 | 用途 |
|---|---|
| `press` | 第一次按是開始，第二次按是停止 |
| `tick` | 每一格畫面執行一次，更新頻率和亮度，並判斷是否結束 |
| `begin` | 量出設備更新率，開始閃爍 |
| `currentColor` | 目前要顯示的顏色 |

頻率公式：

```
目前頻率 = 起始頻率 +（終點頻率 − 起始頻率）× 已經過秒數 ÷ 設定秒數
```

例：60 秒內從 1 到 60 Hz，第 30 秒為 1 + 59 × 30 ÷ 60 = 30.5 Hz。

### js/settings.js：設定畫面

| 函式 | 用途 |
|---|---|
| `currentConfig` | 取得這次測試的設定值 |
| `settingsError` | 檢查輸入，有問題就回傳提示文字 |
| `showRate`、`applyRate` | 顯示每秒變化量；使用者修改時反算秒數 |
| `renderHardware`、`applyLimit` | 顯示偵測結果；把設備上限填入設定 |
| `renderSettings` | 把設定顯示到畫面上 |
| `updateControls` | 決定測試按鈕能不能按 |

### js/records.js：紀錄與匯出

| 函式 | 用途 |
|---|---|
| `addRecord` | 存一筆結果 |
| `recordNote` | 產生備註，例如「超過設備上限」 |
| `renderRecords` | 顯示表格 |
| `buildCsv` | 產生 CSV 內容 |

### js/screen-test.js：螢幕測試

| 函式 | 用途 |
|---|---|
| `startScreenTest` | 進入全螢幕，開始測試 |
| `drawLamp` | 畫出圓形燈或全螢幕光 |
| `endScreenTest` | 結束或取消測試 |

### js/xr-test.js：VR、AR 測試

| 函式 | 用途 |
|---|---|
| `startXrTest` | 啟動 VR 或 AR，處理扳機操作 |
| `createLampRenderer` | 準備在左右眼畫出圓形燈 |

### 其他

- `js/main.js`：網頁載入後啟動以上功能。
- `index.html`：畫面上的文字、欄位和按鈕。
- `css/style.css`：顏色、大小和排版。
- `tests/core.test.js`：檢查頻率、更新率和亮度的計算是否正確。

## 想修改時去哪裡改

| 想改什麼 | 位置 |
|---|---|
| 預設頻率、秒數、顏色 | `js/settings.js` 的 `DEFAULT_SETTINGS` |
| 設備上限的比例（45%） | `js/waveform.js` 的 `DISPLAY_LIMIT_RATIO` |
| 可選的常用顏色 | `js/settings.js` 的 `COLORS` |
| CSV 欄位 | `js/records.js` 的 `CSV_COLUMNS` |
| 螢幕圓形燈大小 | `js/screen-test.js` 的 `drawLamp` |
| VR、AR 圓形燈大小與距離 | `js/xr-test.js` 的 `LAMP_ANGLE`、`LAMP_DISTANCE` |
| 畫面文字 | `index.html` |

瀏覽器會記住上次的設定，所以修改預設值後，要清除該網頁的瀏覽資料才會看到新的預設值。

## CSV 欄位說明

| 欄位 | 意思 |
|---|---|
| 時間、使用者代號、設備、方向 | 測試的基本資料 |
| 起始頻率Hz、終點頻率Hz、設定秒數、顏色、形狀 | 當次設定值 |
| 每秒變化Hz | 每秒增加或減少多少 Hz |
| 停止頻率Hz | 使用者按停止時的頻率，未停止則空白 |
| 經過秒數 | 從開始閃爍到結束的時間 |
| 結果 | 已停止，或時間到未停止 |
| 更新率Hz、設備上限Hz | 設備實測更新率，以及可測的最高頻率 |
| 超過設備上限 | 「是」代表該筆不能當作 CFF |
| 掉格數 | 設備漏掉的畫面格數，愈少愈好 |
