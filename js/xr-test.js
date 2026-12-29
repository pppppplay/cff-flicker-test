"use strict";
/*
 * xr-test.js：VR 與 AR 的測試畫面（使用瀏覽器的 WebXR 功能）
 * 燈光固定在使用者正前方，會跟著頭部移動。按扳機開始與停止。
 */
const LAMP_DISTANCE = 2;       // 圓形燈的距離（公尺）
const LAMP_ANGLE = 10;         // 圓形燈的視角直徑（度）
const CIRCLE_SEGMENTS = 64;    // 用幾個三角形組成圓形

// 準備繪圖程式，回傳「畫出圓形燈」的函式
function createLampRenderer(gl) {
  const compile = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); return s; };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER,
    `attribute vec2 point; uniform mat4 projection, view; uniform float radius;
     void main() { gl_Position = projection * view * vec4(point * radius, -${LAMP_DISTANCE.toFixed(1)}, 1.0); }`));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER,
    "precision mediump float; uniform vec3 color; void main() { gl_FragColor = vec4(color, 1.0); }"));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("繪圖程式建立失敗");
  gl.useProgram(program);

  const points = [0, 0];       // 圓心，接著是圓周上的點
  for (let i = 0; i <= CIRCLE_SEGMENTS; i++) {
    const angle = 2 * Math.PI * i / CIRCLE_SEGMENTS;
    points.push(Math.cos(angle), Math.sin(angle));
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
  const location = gl.getAttribLocation(program, "point");
  gl.enableVertexAttribArray(location);
  gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);
  const uniform = name => gl.getUniformLocation(program, name);
  const uProjection = uniform("projection"), uView = uniform("view"), uRadius = uniform("radius"), uColor = uniform("color");

  return (layer, pose, color) => {
    gl.uniform3fv(uColor, color);
    gl.uniform1f(uRadius, LAMP_DISTANCE * Math.tan(LAMP_ANGLE / 2 * Math.PI / 180));
    for (const eye of pose.views) {        // 左右眼各畫一次
      const area = layer.getViewport(eye);
      gl.viewport(area.x, area.y, area.width, area.height);
      gl.uniformMatrix4fv(uProjection, false, eye.projectionMatrix);
      gl.uniformMatrix4fv(uView, false, eye.transform.inverse.matrix);
      gl.drawArrays(gl.TRIANGLE_FAN, 0, CIRCLE_SEGMENTS + 2);
    }
  };
}

// kind 為 "vr" 或 "ar"
async function startXrTest(kind) {
  if (settingsError() || busy) return;
  busy = true; updateControls();
  let session = null, failure = "";
  try {
    session = await navigator.xr.requestSession("immersive-" + kind);
    const run = currentRun = new TestRun(currentConfig(), kind);
    let finished = false;                  // 只有正常結束才會留紀錄

    session.addEventListener("select", () => run.press());   // 扳機
    session.addEventListener("visibilitychange", () => {
      if (session.visibilityState !== "visible" && !finished) session.end().catch(() => {});
    });
    session.addEventListener("end", () => {
      currentRun = null; busy = false;
      if (finished) addRecord(run);
      showMessage(failure || (finished
        ? `VR／AR 裝置支援 ${run.supportedRates} Hz，測試時回報 ${run.reportedRate} Hz。${run.rateError}`
        : ""));
    });

    const gl = document.createElement("canvas").getContext("webgl", { xrCompatible: true, alpha: true });
    const drawCircle = createLampRenderer(gl);
    session.updateRenderState({ baseLayer: new XRWebGLLayer(session, gl) });

    const viewerSpace = await session.requestReferenceSpace("viewer");

    // 更新率改變時，丟掉改變前量到的畫面間隔
    session.addEventListener("frameratechange", () => { if (run.state === "ready") run.frameTimes = []; });

    // 5 秒內沒有收到任何畫面，就離開並顯示原因，避免一直停在黑畫面
    let gotFrame = false;
    setTimeout(() => {
      if (gotFrame || currentRun !== run) return;
      failure = "頭戴裝置沒有送出畫面";
      session.end().catch(() => {});
    }, 5000);

    // 要求頭戴裝置改用最高更新率。要在畫面迴圈裡呼叫；沒成功就每隔一段時間再試，最多 3 次
    let attempts = 0, sinceRequest = 0, rateError = "";
    const requestTopRate = () => {
      const rates = session.supportedFrameRates;
      if (run.state !== "ready" || !rates?.length || !session.updateTargetFrameRate) return;
      const top = Math.max(...rates);
      if (session.frameRate === top || attempts >= 3 || (attempts && ++sinceRequest < 60)) return;
      attempts++; sinceRequest = 0;
      session.updateTargetFrameRate(top).catch(e => { rateError = e.message; });
    };

    // 記下裝置回報的資訊，寫進紀錄，方便查更新率為什麼沒提高
    const describeRate = () => {
      const rates = session.supportedFrameRates;
      run.supportedRates = rates?.length ? Array.from(rates).map(Math.round).join("/") : "未提供";
      run.reportedRate = session.frameRate ? Math.round(session.frameRate) : "未提供";
      run.rateError = rateError;
    };

    const loop = (time, frame) => {
      gotFrame = true;
      requestTopRate();
      describeRate();
      if (finished || currentRun !== run) return;
      if (run.tick(time)) { finished = true; session.end().catch(() => {}); return; }
      session.requestAnimationFrame(loop);

      const layer = session.renderState.baseLayer, pose = frame.getViewerPose(viewerSpace), color = run.currentColor();
      gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer);
      if (run.shape === "full") gl.clearColor(...color, 1);  // 全螢幕：整個視野同一顏色
      else gl.clearColor(0, 0, 0, kind === "ar" ? 0 : 1);    // 圓形燈：VR 黑底，AR 透明看得到現實
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (pose && run.shape !== "full") drawCircle(layer, pose, color);
    };
    session.requestAnimationFrame(loop);
  } catch (e) {
    currentRun = null; busy = false;
    await session?.end().catch(() => {});
    showMessage(`無法啟動 ${kind.toUpperCase()}：${e.message}`);
  }
}

function setupXrTest() {
  $("bVR").onclick = () => startXrTest("vr");
  $("bAR").onclick = () => startXrTest("ar");
  // 詢問瀏覽器是否支援，支援才開放按鈕
  for (const kind of ["vr", "ar"])
    navigator.xr?.isSessionSupported("immersive-" + kind).then(ok => { xrSupported[kind] = ok; updateControls(); }).catch(() => {});
}
