"use strict";
/*
 * main.js：程式的起點
 * 網頁載入後，依序啟動各部分功能。
 */
setupSettings();
setupRecords();
setupScreenTest();
setupXrTest();

renderSettings();
renderRecords();
runDetection();        // 一開始先偵測硬體上限
