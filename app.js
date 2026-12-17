(() => {
  "use strict";

  const MAX_FILE_BYTES = 20 * 1024 * 1024;
  const MAX_IMAGE_EDGE = 1280;
  const MAX_HISTORY = 30;

  const state = {
    mode: "pods",
    tool: "add",
    sourceCanvas: null,
    imageName: "",
    items: [],
    history: [],
    showMarkers: true,
    analysisReady: false,
    quality: null,
    seedRate: 18,
    thousandWeight: 4,
    plantDensity: 30,
    fieldFactor: 85,
    sensitivity: 62,
    minSize: 4,
    referenceLength: 29.7,
    measureTool: "calibrate",
    measurePending: [],
    calibration: null,
    heightLine: null,
    heightDetection: null,
    isDemo: false,
    demoExpected: null,
    demoReference: null,
    lastAutoCount: 0,
    lastAnalysisMs: 0
  };

  const elements = {
    fileInput: document.getElementById("fileInput"),
    uploadButton: document.getElementById("uploadButton"),
    heroUploadButton: document.getElementById("heroUploadButton"),
    demoButton: document.getElementById("demoButton"),
    heroDemoButton: document.getElementById("heroDemoButton"),
    dropzone: document.getElementById("dropzone"),
    imageStage: document.getElementById("imageStage"),
    canvas: document.getElementById("imageCanvas"),
    imageName: document.getElementById("imageName"),
    analysisStatus: document.getElementById("analysisStatus"),
    analysisControls: document.getElementById("analysisControls"),
    analyzeButton: document.getElementById("analyzeButton"),
    resetButton: document.getElementById("resetButton"),
    undoButton: document.getElementById("undoButton"),
    showMarkers: document.getElementById("showMarkers"),
    sensitivity: document.getElementById("sensitivity"),
    sensitivityValue: document.getElementById("sensitivityValue"),
    minSize: document.getElementById("minSize"),
    minSizeValue: document.getElementById("minSizeValue"),
    seedRate: document.getElementById("seedRate"),
    seedRateValue: document.getElementById("seedRateValue"),
    thousandWeight: document.getElementById("thousandWeight"),
    thousandWeightValue: document.getElementById("thousandWeightValue"),
    plantDensity: document.getElementById("plantDensity"),
    plantDensityValue: document.getElementById("plantDensityValue"),
    fieldFactor: document.getElementById("fieldFactor"),
    fieldFactorValue: document.getElementById("fieldFactorValue"),
    standardControls: document.getElementById("standardControls"),
    heightConfig: document.getElementById("heightConfig"),
    referenceLength: document.getElementById("referenceLength"),
    autoHeightButton: document.getElementById("autoHeightButton"),
    markerTools: document.getElementById("markerTools"),
    measureTools: document.getElementById("measureTools"),
    clearMeasurementButton: document.getElementById("clearMeasurementButton"),
    markerVisibilityControl: document.getElementById("markerVisibilityControl"),
    totalCount: document.getElementById("totalCount"),
    totalUnit: document.getElementById("totalUnit"),
    autoCount: document.getElementById("autoCount"),
    manualCorrection: document.getElementById("manualCorrection"),
    estimatedSeeds: document.getElementById("estimatedSeeds"),
    seedMetricRow: document.getElementById("seedMetricRow"),
    plantYieldRow: document.getElementById("plantYieldRow"),
    areaYieldRow: document.getElementById("areaYieldRow"),
    hectareYieldRow: document.getElementById("hectareYieldRow"),
    predictedPlantYield: document.getElementById("predictedPlantYield"),
    predictedAreaYield: document.getElementById("predictedAreaYield"),
    predictedHectareYield: document.getElementById("predictedHectareYield"),
    measuredHeightRow: document.getElementById("measuredHeightRow"),
    measuredHeightValue: document.getElementById("measuredHeightValue"),
    autoMetricLabel: document.getElementById("autoMetricLabel"),
    manualMetricLabel: document.getElementById("manualMetricLabel"),
    estimateNoteText: document.getElementById("estimateNoteText"),
    estimateNote: document.getElementById("estimateNote"),
    resultKicker: document.getElementById("resultKicker"),
    qualityRing: document.getElementById("qualityRing"),
    ringValue: document.getElementById("ringValue"),
    qualityValue: document.getElementById("qualityValue"),
    qualityLabel: document.getElementById("qualityLabel"),
    reviewStatus: document.getElementById("reviewStatus"),
    exportImageButton: document.getElementById("exportImageButton"),
    exportCsvButton: document.getElementById("exportCsvButton"),
    sendResearchButton: document.getElementById("sendResearchButton"),
    emptyResults: document.getElementById("emptyResults"),
    checkSmall: document.getElementById("checkSmall"),
    checkEdge: document.getElementById("checkEdge"),
    checkCalibration: document.getElementById("checkCalibration"),
    toast: document.getElementById("toast")
  };

  const ctx = elements.canvas.getContext("2d", { willReadFrequently: true });
  let toastTimer = 0;
  let analyzeTimer = 0;

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function median(values) {
    if (!values.length) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  }

  function average(values) {
    if (!values.length) return 0;
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  }

  function standardDeviation(values) {
    if (!values.length) return 0;
    const mean = average(values);
    return Math.sqrt(average(values.map((value) => (value - mean) ** 2)));
  }

  function luminance(r, g, b) {
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    elements.toast.textContent = message;
    elements.toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => {
      elements.toast.classList.remove("is-visible");
    }, 2600);
  }

  function setStatus(text, working = false) {
    elements.analysisStatus.textContent = text;
    elements.analysisStatus.classList.toggle("is-working", working);
  }

  function setControlsEnabled(enabled) {
    elements.analysisControls.setAttribute("aria-disabled", String(!enabled));
    elements.exportImageButton.disabled = !enabled;
    elements.exportCsvButton.disabled = !enabled;
    if (elements.sendResearchButton) elements.sendResearchButton.disabled = !enabled;
  }

  function updateRangeFill(input) {
    const min = Number(input.min);
    const max = Number(input.max);
    const value = Number(input.value);
    const percentage = ((value - min) / (max - min)) * 100;
    input.style.background = `linear-gradient(90deg, var(--green) 0 ${percentage}%, var(--paper-deep) ${percentage}% 100%)`;
  }

  function updateControlLabels() {
    state.sensitivity = Number(elements.sensitivity.value);
    state.minSize = Number(elements.minSize.value);
    state.seedRate = Number(elements.seedRate.value);
    state.thousandWeight = Number(elements.thousandWeight.value);
    state.plantDensity = Number(elements.plantDensity.value);
    state.fieldFactor = Number(elements.fieldFactor.value);
    elements.sensitivityValue.textContent = String(state.sensitivity);
    elements.minSizeValue.textContent = String(state.minSize);
    elements.seedRateValue.textContent = String(state.seedRate);
    elements.thousandWeightValue.textContent = `${state.thousandWeight.toFixed(1)} g`;
    elements.plantDensityValue.textContent = `${state.plantDensity} 株/㎡`;
    elements.fieldFactorValue.textContent = `${state.fieldFactor}%`;
    updateRangeFill(elements.sensitivity);
    updateRangeFill(elements.minSize);
    updateRangeFill(elements.seedRate);
    updateRangeFill(elements.thousandWeight);
    updateRangeFill(elements.plantDensity);
    updateRangeFill(elements.fieldFactor);
  }

  function calibrationScale() {
    if (!state.calibration) return null;
    const pixelLength = state.calibration.pixelLength || Math.hypot(
      state.calibration.p2.x - state.calibration.p1.x,
      state.calibration.p2.y - state.calibration.p1.y
    );
    if (pixelLength <= 0 || !Number.isFinite(state.calibration.knownCm)) return null;
    return state.calibration.knownCm / pixelLength;
  }

  function currentHeightCm() {
    if (!state.heightLine) return null;
    const scale = calibrationScale();
    if (!scale) return null;
    const pixelLength = Math.hypot(
      state.heightLine.bottom.x - state.heightLine.top.x,
      state.heightLine.bottom.y - state.heightLine.top.y
    );
    return pixelLength * scale;
  }

  function yieldMetrics(podCount) {
    const seedsPerPlant = Math.max(0, podCount) * state.seedRate;
    const singlePlantYieldG = seedsPerPlant * state.thousandWeight / 1000;
    const realization = state.fieldFactor / 100;
    const hectareYieldKg = singlePlantYieldG * state.plantDensity * 10 * realization;
    const areaYieldKgMu = hectareYieldKg / 15;
    return {
      seedsPerPlant,
      singlePlantYieldG,
      hectareYieldKg,
      areaYieldKgMu
    };
  }

  function scheduleAnalysis(delay = 170) {
    if (!state.sourceCanvas) return;
    window.clearTimeout(analyzeTimer);
    analyzeTimer = window.setTimeout(() => analyzeImage(), delay);
  }

  function setMode(mode) {
    if (!["pods", "seeds", "height"].includes(mode)) return;
    state.mode = mode;
    state.measurePending = [];
    document.querySelectorAll(".mode-button").forEach((button) => {
      const active = button.dataset.mode === mode;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });

    document.querySelectorAll(".pod-only").forEach((node) => {
      node.hidden = mode !== "pods";
    });

    elements.standardControls.hidden = mode === "height";
    elements.heightConfig.hidden = mode !== "height";
    elements.markerTools.hidden = mode === "height";
    elements.measureTools.hidden = mode !== "height";
    elements.markerVisibilityControl.hidden = mode === "height";
    elements.seedMetricRow.hidden = mode === "height";
    elements.plantYieldRow.hidden = mode !== "pods";
    elements.areaYieldRow.hidden = mode !== "pods";
    elements.hectareYieldRow.hidden = mode !== "pods";
    elements.estimateNote.hidden = mode === "seeds";
    elements.checkCalibration.parentElement.hidden = mode !== "pods";

    if (mode === "pods") {
      elements.resultKicker.textContent = "角果计数与产量预测";
      elements.totalUnit.textContent = "个角果";
      elements.autoMetricLabel.textContent = "自动识别";
      elements.manualMetricLabel.textContent = "人工修正";
      elements.seedMetricRow.querySelector("span").textContent = "估算总籽粒数";
      elements.estimateNoteText.textContent = "产量按角果数、平均籽粒数、千粒重、种植密度和田间折算系数预测。";
    } else if (mode === "seeds") {
      elements.resultKicker.textContent = "籽粒特写计数";
      elements.totalUnit.textContent = "粒可见籽粒";
      elements.autoMetricLabel.textContent = "自动识别";
      elements.manualMetricLabel.textContent = "人工修正";
      elements.seedMetricRow.querySelector("span").textContent = "可见籽粒总数";
    } else {
      elements.resultKicker.textContent = "地上部长度测量";
      elements.totalUnit.textContent = "cm";
      elements.autoMetricLabel.textContent = "像素长度";
      elements.manualMetricLabel.textContent = "标定比例";
      elements.estimateNoteText.textContent = state.calibration
        ? "比例尺已建立；长度按两点直线距离与已知参照物长度换算。"
        : "先在参照物两端点选并输入实际长度，才能把像素换算为厘米。";
    }

    if (!state.sourceCanvas) {
      resetStats();
      return;
    }

    if (state.isDemo) {
      loadDemo(mode);
    } else {
      state.items = [];
      state.history = [];
      render();
      analyzeImage();
    }
    updateReviewStatus();
  }

  function setTool(tool) {
    state.tool = tool;
    document.querySelectorAll("#markerTools .tool-button[data-tool]").forEach((button) => {
      const active = button.dataset.tool === tool;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }

  function setMeasureTool(tool) {
    state.measureTool = tool;
    state.measurePending = [];
    document.querySelectorAll("#measureTools .tool-button[data-measure-tool]").forEach((button) => {
      const active = button.dataset.measureTool === tool;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }

  function resetStats() {
    state.analysisReady = false;
    state.items = [];
    state.history = [];
    state.quality = null;
    state.lastAutoCount = 0;
    elements.totalCount.textContent = "0";
    elements.autoCount.textContent = "0";
    elements.manualCorrection.textContent = "0";
    elements.estimatedSeeds.textContent = "0";
    elements.predictedPlantYield.textContent = "0 g";
    elements.predictedAreaYield.textContent = "0 kg/亩";
    elements.predictedHectareYield.textContent = "0 kg/hm²";
    elements.measuredHeightRow.hidden = true;
    elements.measuredHeightValue.textContent = "— cm";
    elements.qualityValue.textContent = "—";
    elements.qualityLabel.textContent = "等待图像";
    elements.qualityRing.setAttribute("aria-label", "候选拟合度 0%");
    elements.ringValue.style.strokeDashoffset = "131.95";
    elements.undoButton.disabled = true;
    elements.emptyResults.hidden = false;
    setControlsEnabled(false);
    updateReviewStatus();
  }

  function openFilePicker() {
    elements.fileInput.click();
  }

  async function fileToCanvas(file) {
    if (!file.type.startsWith("image/")) {
      throw new Error("请选择 JPG、PNG 或 WEBP 图片");
    }
    if (file.size > MAX_FILE_BYTES) {
      throw new Error("图片超过 20 MB，请压缩后再试");
    }

    let source;
    let cleanup = null;
    if ("createImageBitmap" in window) {
      try {
        source = await createImageBitmap(file, { imageOrientation: "from-image" });
        cleanup = () => source.close?.();
      } catch {
        source = null;
      }
    }

    if (!source) {
      const url = URL.createObjectURL(file);
      try {
        source = await new Promise((resolve, reject) => {
          const image = new Image();
          image.onload = () => resolve(image);
          image.onerror = () => reject(new Error("图片读取失败，请换一张图片"));
          image.src = url;
        });
      } finally {
        cleanup = () => URL.revokeObjectURL(url);
      }
    }

    const width = source.width || source.naturalWidth;
    const height = source.height || source.naturalHeight;
    if (!width || !height) throw new Error("无法读取图片尺寸");
    const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    cleanup?.();
    return canvas;
  }

  async function loadFile(file) {
    setStatus("读取图像", true);
    try {
      const canvas = await fileToCanvas(file);
      await showCanvas(canvas, file.name || "油菜照片", false);
    } catch (error) {
      setStatus("读取失败");
      showToast(error.message || "图片读取失败");
    } finally {
      elements.fileInput.value = "";
    }
  }

  async function showCanvas(canvas, name, isDemo) {
    state.sourceCanvas = canvas;
    state.imageName = name;
    state.isDemo = isDemo;
    state.items = [];
    state.history = [];
    state.demoExpected = null;
    state.demoReference = null;
    state.calibration = null;
    state.heightLine = null;
    state.heightDetection = null;
    state.measurePending = [];
    elements.canvas.width = canvas.width;
    elements.canvas.height = canvas.height;
    elements.imageName.textContent = name;
    elements.dropzone.hidden = true;
    elements.imageStage.hidden = false;
    setControlsEnabled(true);
    elements.emptyResults.hidden = false;
    setStatus("准备分析", true);
    render();
    await nextFrame();
    await analyzeImage();
  }

  function nextFrame() {
    return new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      requestAnimationFrame(finish);
      window.setTimeout(finish, 80);
    });
  }

  function seededRandom(seed) {
    let value = seed >>> 0;
    return () => {
      value = (1664525 * value + 1013904223) >>> 0;
      return value / 4294967296;
    };
  }

  function makePodDemo() {
    const width = 900;
    const height = 1020;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    const random = seededRandom(20261214);

    const background = context.createLinearGradient(0, 0, 0, height);
    background.addColorStop(0, "#ede9dc");
    background.addColorStop(0.55, "#e8e2d2");
    background.addColorStop(1, "#dcd6c5");
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);

    for (let i = 0; i < 5000; i += 1) {
      const shade = 205 + Math.floor(random() * 35);
      context.fillStyle = `rgba(${shade}, ${shade - 5}, ${shade - 17}, ${0.035 + random() * 0.04})`;
      context.fillRect(random() * width, random() * height, 1.2, 1.2);
    }

    const vignette = context.createRadialGradient(width / 2, height * 0.48, 130, width / 2, height * 0.48, 610);
    vignette.addColorStop(0, "rgba(255,255,255,0.14)");
    vignette.addColorStop(1, "rgba(74,66,48,0.14)");
    context.fillStyle = vignette;
    context.fillRect(0, 0, width, height);

    const branches = [
      { x0: 451, y0: 720, x1: 152, y1: 382, pods: 7, side: 1 },
      { x0: 451, y0: 670, x1: 742, y1: 340, pods: 7, side: -1 },
      { x0: 451, y0: 540, x1: 210, y1: 216, pods: 6, side: 1 },
      { x0: 451, y0: 476, x1: 690, y1: 174, pods: 6, side: -1 },
      { x0: 451, y0: 380, x1: 320, y1: 116, pods: 5, side: 1 },
      { x0: 451, y0: 320, x1: 592, y1: 76, pods: 5, side: -1 },
      { x0: 451, y0: 250, x1: 458, y1: 42, pods: 4, side: 1 }
    ];
    let expected = 0;

    context.lineCap = "round";
    context.strokeStyle = "#5d7048";
    context.lineWidth = 15;
    context.beginPath();
    context.moveTo(451, 930);
    context.bezierCurveTo(445, 730, 463, 442, 458, 55);
    context.stroke();

    branches.forEach((branch, branchIndex) => {
      context.strokeStyle = branchIndex < 2 ? "#64764f" : "#5b6e45";
      context.lineWidth = branchIndex < 2 ? 8 : 6;
      context.beginPath();
      context.moveTo(branch.x0, branch.y0);
      context.quadraticCurveTo(
        (branch.x0 + branch.x1) / 2 + (branch.side * 7),
        (branch.y0 + branch.y1) / 2 - 8,
        branch.x1,
        branch.y1
      );
      context.stroke();

      for (let index = 0; index < branch.pods; index += 1) {
        const t = 0.26 + (index / Math.max(1, branch.pods - 1)) * 0.7;
        const oneMinus = 1 - t;
        const mX = (branch.x0 + branch.x1) / 2 + branch.side * 7;
        const mY = (branch.y0 + branch.y1) / 2 - 8;
        const x = oneMinus * oneMinus * branch.x0 + 2 * oneMinus * t * mX + t * t * branch.x1;
        const y = oneMinus * oneMinus * branch.y0 + 2 * oneMinus * t * mY + t * t * branch.y1;
        const tangentX = 2 * oneMinus * (mX - branch.x0) + 2 * t * (branch.x1 - mX);
        const tangentY = 2 * oneMinus * (mY - branch.y0) + 2 * t * (branch.y1 - mY);
        const angle = Math.atan2(tangentY, tangentX);
        const offset = branch.side * (25 + random() * 5);
        const px = x + Math.cos(angle + Math.PI / 2) * offset;
        const py = y + Math.sin(angle + Math.PI / 2) * offset;
        const podLength = 50 + random() * 14;
        const podWidth = 15 + random() * 3;

        context.save();
        context.translate(px, py);
        context.rotate(angle + 0.16 * branch.side);
        context.fillStyle = index % 4 === 0 ? "#9da95b" : "#8fa458";
        context.strokeStyle = "#667b41";
        context.lineWidth = 1.6;
        context.beginPath();
        context.ellipse(0, 0, podLength / 2, podWidth / 2, 0, 0, Math.PI * 2);
        context.fill();
        context.stroke();
        context.strokeStyle = "rgba(80, 100, 52, 0.55)";
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(-podLength * 0.34, 0);
        context.lineTo(podLength * 0.34, 0);
        context.stroke();
        context.restore();
        expected += 1;
      }
    });

    const labelGradient = context.createLinearGradient(0, height - 90, 0, height);
    labelGradient.addColorStop(0, "rgba(236, 230, 214, 0)");
    labelGradient.addColorStop(1, "rgba(210, 202, 181, 0.8)");
    context.fillStyle = labelGradient;
    context.fillRect(0, height - 90, width, 90);
    context.fillStyle = "rgba(42, 59, 44, 0.58)";
    context.font = "600 18px Microsoft YaHei, sans-serif";
    context.fillText("RAPESEED / DEMO PLANT", 28, height - 28);
    return { canvas, expected };
  }

  function makeSeedDemo() {
    const width = 900;
    const height = 650;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    const random = seededRandom(719391);
    const background = context.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, "#f1eee4");
    background.addColorStop(1, "#dcd6c9");
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);

    for (let i = 0; i < 2600; i += 1) {
      context.fillStyle = `rgba(120, 110, 88, ${0.02 + random() * 0.02})`;
      context.fillRect(random() * width, random() * height, 1, 1);
    }

    const seedCount = 86;
    let placed = 0;
    let guard = 0;
    const points = [];
    while (placed < seedCount && guard < 2000) {
      guard += 1;
      const x = 55 + random() * (width - 110);
      const y = 55 + random() * (height - 110);
      if (points.some((point) => Math.hypot(point.x - x, point.y - y) < 42)) continue;
      points.push({ x, y, angle: random() * Math.PI });
      placed += 1;
    }

    points.forEach((point, index) => {
      context.save();
      context.translate(point.x, point.y);
      context.rotate(point.angle);
      context.shadowColor = "rgba(87, 64, 24, 0.24)";
      context.shadowBlur = 5;
      context.shadowOffsetY = 2;
      const fill = context.createRadialGradient(-5, -4, 1, 0, 0, 16);
      fill.addColorStop(0, index % 3 === 0 ? "#e4c55f" : "#d1b052");
      fill.addColorStop(0.55, "#ae8635");
      fill.addColorStop(1, "#72551d");
      context.fillStyle = fill;
      context.beginPath();
      context.ellipse(0, 0, 13, 9.5, 0, 0, Math.PI * 2);
      context.fill();
      context.restore();
    });
    return { canvas, expected: placed };
  }

  function makeHeightDemo() {
    const demo = makePodDemo();
    const canvas = demo.canvas;
    const context = canvas.getContext("2d");
    const p1 = { x: 48, y: 165 };
    const p2 = { x: 48, y: 825 };
    context.save();
    context.strokeStyle = "#f4f1e7";
    context.lineCap = "round";
    context.lineWidth = 28;
    context.beginPath();
    context.moveTo(p1.x, p1.y);
    context.lineTo(p2.x, p2.y);
    context.stroke();
    context.strokeStyle = "#3f4c52";
    context.lineWidth = 20;
    context.beginPath();
    context.moveTo(p1.x, p1.y);
    context.lineTo(p2.x, p2.y);
    context.stroke();
    context.strokeStyle = "#f8f5eb";
    context.lineWidth = 2.5;
    for (let index = 0; index <= 30; index += 1) {
      const y = p1.y + ((p2.y - p1.y) * index) / 30;
      const length = index % 5 === 0 ? 21 : 12;
      context.beginPath();
      context.moveTo(p1.x - length / 2, y);
      context.lineTo(p1.x + length / 2, y);
      context.stroke();
    }
    context.fillStyle = "rgba(31, 46, 37, 0.82)";
    context.beginPath();
    context.roundRect(18, 100, 133, 38, 9);
    context.fill();
    context.fillStyle = "#f8f6ee";
    context.font = "700 17px Microsoft YaHei, sans-serif";
    context.fillText("参照尺 · 30 cm", 30, 126);
    context.restore();
    return {
      canvas,
      expected: null,
      reference: { p1, p2, knownCm: 30 }
    };
  }

  async function loadDemo(mode = state.mode) {
    setStatus("生成示例", true);
    const demo = mode === "pods"
      ? makePodDemo()
      : mode === "seeds"
        ? makeSeedDemo()
        : makeHeightDemo();
    state.demoExpected = demo.expected;
    if (mode === "height") {
      elements.referenceLength.value = String(demo.reference.knownCm);
      state.referenceLength = demo.reference.knownCm;
    }
    const name = mode === "pods"
      ? "示例 · 成熟期油菜样株"
      : mode === "seeds"
        ? "示例 · 脱粒籽粒"
        : "示例 · 油菜株高与比例尺";
    await showCanvas(demo.canvas, name, true);
    state.demoExpected = demo.expected;
    state.demoReference = demo.reference || null;
  }

  function backgroundProfile(data, width, height) {
    const reds = [];
    const greens = [];
    const blues = [];
    const lums = [];
    const borderX = Math.max(3, Math.round(width * 0.045));
    const borderY = Math.max(3, Math.round(height * 0.045));
    const step = Math.max(1, Math.floor(Math.min(width, height) / 300));

    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        if (x >= borderX && x < width - borderX && y >= borderY && y < height - borderY) continue;
        const index = (y * width + x) * 4;
        const r = data[index];
        const g = data[index + 1];
        const b = data[index + 2];
        reds.push(r);
        greens.push(g);
        blues.push(b);
        lums.push(luminance(r, g, b));
      }
    }

    return {
      r: median(reds),
      g: median(greens),
      b: median(blues),
      lum: median(lums),
      lumSpread: standardDeviation(lums)
    };
  }

  function buildForegroundMask(data, width, height, profile, sensitivity) {
    const mask = new Uint8Array(width * height);
    const threshold = 76 - sensitivity * 0.78;
    const normalized = Math.max(18, threshold);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const pixel = y * width + x;
        const index = pixel * 4;
        const r = data[index];
        const g = data[index + 1];
        const b = data[index + 2];
        const dr = r - profile.r;
        const dg = g - profile.g;
        const db = b - profile.b;
        const distance = Math.sqrt((dr * dr + dg * dg + db * db) / 3);
        const lum = luminance(r, g, b);
        const maxChannel = Math.max(r, g, b);
        const minChannel = Math.min(r, g, b);
        const saturation = maxChannel === 0 ? 0 : (maxChannel - minChannel) / maxChannel;
        const darker = lum < profile.lum - normalized * 0.46;
        const colorful = saturation > 0.22 && distance > normalized * 0.55;
        if (distance > normalized || (darker && saturation > 0.12) || colorful) {
          mask[pixel] = 1;
        }
      }
    }
    return mask;
  }

  function morphology(mask, width, height, radius, mode) {
    if (radius <= 0) return mask;
    const horizontal = new Uint8Array(mask.length);
    const output = new Uint8Array(mask.length);
    const passValue = mode === "erode" ? 1 : 0;
    const failValue = mode === "erode" ? 0 : 1;

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const index = y * width + x;
        let result = passValue;
        for (let dx = -radius; dx <= radius; dx += 1) {
          const nx = x + dx;
          const value = nx < 0 || nx >= width ? 0 : mask[y * width + nx];
          if (value === failValue) {
            result = failValue;
            break;
          }
        }
        horizontal[index] = result;
      }
    }

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        let result = passValue;
        for (let dy = -radius; dy <= radius; dy += 1) {
          const ny = y + dy;
          const value = ny < 0 || ny >= height ? 0 : horizontal[ny * width + x];
          if (value === failValue) {
            result = failValue;
            break;
          }
        }
        output[y * width + x] = result;
      }
    }
    return output;
  }

  function morphOpen(mask, width, height, radius) {
    const eroded = morphology(mask, width, height, radius, "erode");
    return morphology(eroded, width, height, radius, "dilate");
  }

  function morphClose(mask, width, height, radius) {
    const dilated = morphology(mask, width, height, radius, "dilate");
    return morphology(dilated, width, height, radius, "erode");
  }

  function collectComponents(mask, width, height, minArea, maxArea) {
    const queue = new Int32Array(width * height);
    const components = [];
    const minX = 0;
    const maxX = width - 1;
    const minY = 0;
    const maxY = height - 1;

    for (let startY = 0; startY < height; startY += 1) {
      for (let startX = 0; startX < width; startX += 1) {
        const start = startY * width + startX;
        if (!mask[start]) continue;

        let head = 0;
        let tail = 0;
        queue[tail++] = start;
        mask[start] = 0;
        let area = 0;
        let sumX = 0;
        let sumY = 0;
        let sumXX = 0;
        let sumYY = 0;
        let sumXY = 0;
        let boxMinX = startX;
        let boxMaxX = startX;
        let boxMinY = startY;
        let boxMaxY = startY;
        let topY = height;
        let topXSum = 0;
        let topCount = 0;
        let bottomY = -1;
        let bottomXSum = 0;
        let bottomCount = 0;

        while (head < tail) {
          const pixel = queue[head++];
          const y = Math.floor(pixel / width);
          const x = pixel - y * width;
          area += 1;
          sumX += x;
          sumY += y;
          sumXX += x * x;
          sumYY += y * y;
          sumXY += x * y;
          if (x < boxMinX) boxMinX = x;
          if (x > boxMaxX) boxMaxX = x;
          if (y < boxMinY) boxMinY = y;
          if (y > boxMaxY) boxMaxY = y;
          if (y < topY) {
            topY = y;
            topXSum = x;
            topCount = 1;
          } else if (y === topY) {
            topXSum += x;
            topCount += 1;
          }
          if (y > bottomY) {
            bottomY = y;
            bottomXSum = x;
            bottomCount = 1;
          } else if (y === bottomY) {
            bottomXSum += x;
            bottomCount += 1;
          }

          if (x > minX) {
            const next = pixel - 1;
            if (mask[next]) {
              mask[next] = 0;
              queue[tail++] = next;
            }
          }
          if (x < maxX) {
            const next = pixel + 1;
            if (mask[next]) {
              mask[next] = 0;
              queue[tail++] = next;
            }
          }
          if (y > minY) {
            const next = pixel - width;
            if (mask[next]) {
              mask[next] = 0;
              queue[tail++] = next;
            }
          }
          if (y < maxY) {
            const next = pixel + width;
            if (mask[next]) {
              mask[next] = 0;
              queue[tail++] = next;
            }
          }
        }

        if (area < minArea || area > maxArea) continue;
        const meanX = sumX / area;
        const meanY = sumY / area;
        const covarianceX = Math.max(0.01, sumXX / area - meanX * meanX);
        const covarianceY = Math.max(0.01, sumYY / area - meanY * meanY);
        const covarianceXY = sumXY / area - meanX * meanY;
        const trace = covarianceX + covarianceY;
        const discriminant = Math.sqrt(Math.max(0, (covarianceX - covarianceY) ** 2 + 4 * covarianceXY ** 2));
        const eigenA = Math.max(0.01, (trace + discriminant) / 2);
        const eigenB = Math.max(0.01, (trace - discriminant) / 2);
        const elongation = Math.sqrt(eigenA / eigenB);
        const angle = 0.5 * Math.atan2(2 * covarianceXY, covarianceX - covarianceY);
        const boxWidth = boxMaxX - boxMinX + 1;
        const boxHeight = boxMaxY - boxMinY + 1;
        const fill = area / Math.max(1, boxWidth * boxHeight);

        components.push({
          area,
          x: meanX,
          y: meanY,
          angle,
          elongation,
          boxWidth,
          boxHeight,
          fill,
          radius: Math.sqrt(area / Math.PI),
          top: { x: topXSum / Math.max(1, topCount), y: topY },
          bottom: { x: bottomXSum / Math.max(1, bottomCount), y: bottomY }
        });
      }
    }
    return components;
  }

  function podCandidates(binary, width, height, minSize) {
    const opened = morphClose(morphOpen(binary, width, height, 1), width, height, 1);
    const coreRadius = Math.max(2, Math.round(minSize * 1.25));
    const core = morphology(opened, width, height, coreRadius, "erode");
    const imageArea = width * height;
    const minArea = Math.max(7, minSize * minSize * 0.75);
    const maxArea = Math.min(imageArea * 0.035, Math.max(900, minSize * minSize * 160));
    let components = collectComponents(core, width, height, minArea, maxArea);

    components = components.filter((component) => {
      const longSide = Math.max(component.boxWidth, component.boxHeight);
      const shortSide = Math.max(1, Math.min(component.boxWidth, component.boxHeight));
      const ratio = longSide / shortSide;
      const elongated = component.elongation >= 1.28 || ratio >= 1.35;
      const plausibleSize = longSide >= minSize * 1.75 && shortSide >= minSize * 0.55;
      return elongated && plausibleSize && component.fill >= 0.08;
    });

    if (components.length < 2) {
      const fallback = morphology(opened, width, height, 0, "erode");
      components = collectComponents(fallback, width, height, minArea * 0.6, maxArea)
        .filter((component) => {
          const ratio = Math.max(component.boxWidth, component.boxHeight) / Math.max(1, Math.min(component.boxWidth, component.boxHeight));
          return component.elongation >= 1.18 && ratio >= 1.2 && component.fill >= 0.06;
        });
    }

    return components.slice(0, 600).map((component, index) => {
      const major = Math.sqrt(component.area) * Math.max(0.8, component.elongation * 0.42);
      const minor = Math.max(3, Math.sqrt(component.area) * 0.34);
      return {
        id: `A${index + 1}`,
        x: component.x,
        y: component.y,
        radius: Math.max(minSize * 0.9, Math.min(major, minor) * 1.5),
        major: clamp(major, minSize * 1.4, minSize * 7),
        minor: clamp(minor, minSize * 0.55, minSize * 3.2),
        angle: component.angle,
        source: "auto",
        type: "pod"
      };
    });
  }

  function seedCandidates(binary, width, height, minSize) {
    const cleaned = morphClose(morphOpen(binary, width, height, 1), width, height, 1);
    const minArea = Math.max(4, minSize * minSize * 0.32);
    const maxArea = Math.max(320, minSize * minSize * 95);
    let components = collectComponents(cleaned, width, height, minArea, maxArea);
    components = components.filter((component) => {
      const longSide = Math.max(component.boxWidth, component.boxHeight);
      const shortSide = Math.max(1, Math.min(component.boxWidth, component.boxHeight));
      const ratio = longSide / shortSide;
      return (
        longSide <= minSize * 7 &&
        ratio <= 2.7 &&
        component.elongation <= 2.8 &&
        component.fill >= 0.24
      );
    });
    return components.slice(0, 1600).map((component, index) => ({
      id: `S${index + 1}`,
      x: component.x,
      y: component.y,
      radius: clamp(Math.sqrt(component.area / Math.PI) * 1.35, minSize * 0.6, minSize * 3.2),
      source: "auto",
      type: "seed"
    }));
  }

  function detectPlantEndpoints(binary, width, height, minSize) {
    const cleaned = morphClose(morphOpen(binary, width, height, 1), width, height, 2);
    const minimumArea = Math.max(100, minSize * minSize * 20);
    const components = collectComponents(cleaned, width, height, minimumArea, width * height * 0.82);
    if (!components.length) return null;
    const plant = components.sort((a, b) => b.area - a.area)[0];
    const pixelLength = Math.hypot(plant.bottom.x - plant.top.x, plant.bottom.y - plant.top.y);
    if (pixelLength < Math.max(30, minSize * 8)) return null;
    const boundingArea = Math.max(1, plant.boxWidth * plant.boxHeight);
    const silhouetteConsistency = clamp(plant.area / boundingArea, 0, 1);
    return {
      top: { ...plant.top },
      bottom: { ...plant.bottom },
      pixelLength,
      area: plant.area,
      boxWidth: plant.boxWidth,
      boxHeight: plant.boxHeight,
      quality: Math.round(clamp(72 + silhouetteConsistency * 18, 55, 92))
    };
  }

  function calculateQuality(components, profile, width, height) {
    if (!components.length) {
      return {
        value: 20,
        label: "未找到可靠候选，请调整参数或人工补点"
      };
    }
    const sizes = components.map((component) => Math.max(component.major || 0, component.minor || 0, component.radius || 0));
    const mean = average(sizes);
    const variation = mean ? standardDeviation(sizes) / mean : 1;
    const borderNoise = clamp(profile.lumSpread / 70, 0, 1);
    const coverage = components.reduce((sum, item) => sum + Math.PI * Math.max(1, item.radius) ** 2, 0) / (width * height);
    const coveragePenalty = coverage > 0.42 ? (coverage - 0.42) * 40 : 0;
    const value = Math.round(clamp(94 - variation * 22 - borderNoise * 25 - coveragePenalty, 28, 94));
    let label = "图像较复杂，建议逐点复核";
    if (value >= 78) label = "轮廓清晰，可直接进入复核";
    else if (value >= 60) label = "识别可用，请重点检查密集区域";
    return { value, label };
  }

  async function analyzeImage() {
    if (!state.sourceCanvas) return;
    window.clearTimeout(analyzeTimer);
    setStatus("分析中", true);
    state.analysisReady = false;
    elements.emptyResults.hidden = true;
    await nextFrame();

    const started = performance.now();
    const width = state.sourceCanvas.width;
    const height = state.sourceCanvas.height;
    const imageData = state.sourceCanvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, width, height);
    const profile = backgroundProfile(imageData.data, width, height);
    const binary = buildForegroundMask(imageData.data, width, height, profile, state.sensitivity);
    let candidates = [];
    if (state.mode === "height") {
      const detection = detectPlantEndpoints(binary, width, height, state.minSize);
      state.heightDetection = detection;
      if (detection && (!state.heightLine || state.heightLine.source === "auto")) {
        state.heightLine = {
          top: { ...detection.top },
          bottom: { ...detection.bottom },
          source: "auto"
        };
      }
      state.quality = detection
        ? { value: detection.quality, label: "植株轮廓已定位，建议核对上下端点" }
        : { value: 20, label: "未定位到完整植株，请手动点选株顶和株基" };
    } else {
      candidates = state.mode === "pods"
        ? podCandidates(binary, width, height, state.minSize)
        : seedCandidates(binary, width, height, state.minSize);
      state.quality = calculateQuality(candidates, profile, width, height);
    }

    state.items = candidates;
    state.history = [];
    state.lastAutoCount = candidates.length;
    state.lastAnalysisMs = Math.round(performance.now() - started);
    state.analysisReady = true;
    elements.undoButton.disabled = true;
    if (state.mode === "height") {
      setStatus(state.heightLine ? "已定位株顶与株基" : "请手动点选株顶和株基", false);
    } else {
      setStatus(candidates.length ? `已识别 ${candidates.length} 个候选` : "未识别到候选", false);
    }
    updateResults();
    render();
  }

  function snapshot() {
    state.history.push({
      items: state.items.map((item) => ({ ...item })),
      quality: state.quality ? { ...state.quality } : null
    });
    if (state.history.length > MAX_HISTORY) state.history.shift();
    elements.undoButton.disabled = false;
  }

  function undo() {
    const previous = state.history.pop();
    if (!previous) return;
    state.items = previous.items;
    state.quality = previous.quality;
    elements.undoButton.disabled = state.history.length === 0;
    updateResults();
    render();
  }

  function addManualMarker(x, y) {
    if (!state.sourceCanvas || !state.analysisReady) return;
    snapshot();
    const index = state.items.filter((item) => item.source === "manual").length + 1;
    state.items.push({
      id: `M${index}`,
      x,
      y,
      radius: Math.max(7, state.minSize * 1.8),
      major: Math.max(11, state.minSize * 2.6),
      minor: Math.max(5, state.minSize * 1.25),
      angle: 0,
      source: "manual",
      type: state.mode === "pods" ? "pod" : "seed"
    });
    updateResults();
    render();
  }

  function eraseNearest(x, y) {
    if (!state.sourceCanvas || !state.items.length) return;
    let nearestIndex = -1;
    let nearestDistance = Infinity;
    state.items.forEach((item, index) => {
      const distance = Math.hypot(item.x - x, item.y - y);
      const hitRadius = Math.max(state.minSize * 4.2, item.major || item.radius || 8);
      if (distance <= hitRadius && distance < nearestDistance) {
        nearestDistance = distance;
        nearestIndex = index;
      }
    });
    if (nearestIndex < 0) {
      showToast("附近没有可擦除的标记");
      return;
    }
    snapshot();
    state.items.splice(nearestIndex, 1);
    updateResults();
    render();
  }

  function canvasPointFromEvent(event) {
    const rect = elements.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * elements.canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * elements.canvas.height
    };
  }

  function handleHeightClick(point) {
    state.measurePending.push(point);
    if (state.measurePending.length < 2) {
      render();
      setStatus("请点选第二个端点", false);
      return;
    }

    const [first, second] = state.measurePending;
    const pixelLength = Math.hypot(second.x - first.x, second.y - first.y);
    if (pixelLength < 2) {
      state.measurePending = [];
      showToast("两个端点太近，请重新点选");
      render();
      return;
    }

    if (state.measureTool === "calibrate") {
      const knownCm = clamp(Number(elements.referenceLength.value) || 29.7, 1, 500);
      state.referenceLength = knownCm;
      elements.referenceLength.value = String(knownCm);
      state.calibration = {
        p1: { ...first },
        p2: { ...second },
        pixelLength,
        knownCm
      };
      state.measurePending = [];
      setMeasureTool("height");
      setStatus("比例尺已建立，请从株顶点到地表基部", false);
      showToast(`比例尺已建立：1 像素 = ${(knownCm / pixelLength).toFixed(4)} cm`);
    } else {
      state.heightLine = {
        top: { ...first },
        bottom: { ...second },
        source: "manual"
      };
      state.measurePending = [];
      const height = currentHeightCm();
      setStatus(height ? `地上部长度 ${height.toFixed(1)} cm` : "株高线已设置", false);
      showToast(height ? `地上部长度：${height.toFixed(1)} cm` : "株高线已设置，请先完成比例尺标定");
    }

    updateResults();
    render();
  }

  function handleCanvasPointer(event) {
    if (!state.analysisReady) return;
    const point = canvasPointFromEvent(event);
    if (state.mode === "height") {
      handleHeightClick(point);
      return;
    }
    if (state.tool === "erase") eraseNearest(point.x, point.y);
    else addManualMarker(point.x, point.y);
  }

  function updateResults() {
    const total = state.items.length;
    const auto = state.items.filter((item) => item.source === "auto").length;
    const manualAdded = state.items.filter((item) => item.source === "manual").length;
    const removedAutomatic = Math.max(0, state.lastAutoCount - auto);
    const correction = manualAdded - removedAutomatic;
    const quality = state.quality?.value ?? 0;
    const scale = calibrationScale();
    const heightCm = currentHeightCm();
    const heightPixelLength = state.heightLine
      ? Math.hypot(
        state.heightLine.bottom.x - state.heightLine.top.x,
        state.heightLine.bottom.y - state.heightLine.top.y
      )
      : 0;

    if (state.mode === "height") {
      elements.totalCount.textContent = heightCm ? heightCm.toFixed(1) : "—";
      elements.autoCount.textContent = heightPixelLength ? `${heightPixelLength.toFixed(0)} px` : "0 px";
      elements.manualCorrection.textContent = scale ? `${scale.toFixed(3)} cm/px` : "未标定";
      elements.estimatedSeeds.textContent = "—";
      elements.estimateNoteText.textContent = scale
        ? `比例尺已建立：1 像素 = ${scale.toFixed(4)} cm。长度按两点直线距离换算。`
        : "先在参照物两端点选并输入实际长度，才能把像素换算为厘米。";
      elements.measuredHeightRow.hidden = true;
    } else {
      elements.totalCount.textContent = total.toLocaleString("zh-CN");
      elements.autoCount.textContent = auto.toLocaleString("zh-CN");
      elements.manualCorrection.textContent = correction > 0 ? `+${correction}` : String(correction);

      if (state.mode === "pods") {
        const yields = yieldMetrics(total);
        elements.estimatedSeeds.textContent = yields.seedsPerPlant.toLocaleString("zh-CN");
        elements.predictedPlantYield.textContent = `${yields.singlePlantYieldG.toFixed(2)} g`;
        elements.predictedAreaYield.textContent = `${yields.areaYieldKgMu.toFixed(1)} kg/亩`;
        elements.predictedHectareYield.textContent = `${yields.hectareYieldKg.toFixed(0)} kg/hm²`;
      } else {
        elements.estimatedSeeds.textContent = total.toLocaleString("zh-CN");
      }

      elements.measuredHeightRow.hidden = !heightCm;
      elements.measuredHeightValue.textContent = heightCm ? `${heightCm.toFixed(1)} cm` : "— cm";
    }

    elements.qualityValue.textContent = state.quality ? `${quality}` : "—";
    elements.qualityLabel.textContent = state.quality?.label ?? "等待图像";
    elements.qualityRing.setAttribute("aria-label", `候选拟合度 ${quality}%`);
    elements.ringValue.style.strokeDashoffset = String(131.95 * (1 - quality / 100));
    elements.emptyResults.hidden = state.analysisReady;
    updateReviewStatus();
    window.dispatchEvent(new CustomEvent("rapeseed:analysis-updated"));
  }

  function isReviewComplete() {
    if (!state.sourceCanvas || !state.analysisReady) return false;
    if (state.mode === "pods") {
      return elements.checkSmall.checked && elements.checkEdge.checked && elements.checkCalibration.checked;
    }
    if (state.mode === "seeds") {
      return elements.checkSmall.checked && elements.checkEdge.checked;
    }
    return Boolean(state.calibration && state.heightLine && calibrationScale());
  }

  function updateReviewStatus() {
    if (!elements.reviewStatus) return;
    const complete = isReviewComplete();
    elements.reviewStatus.classList.toggle("is-complete", complete);
    elements.reviewStatus.classList.toggle("is-pending", !complete);
    if (!state.sourceCanvas || !state.analysisReady) {
      elements.reviewStatus.textContent = "候选结果 · 等待图像";
    } else if (state.mode === "height") {
      elements.reviewStatus.textContent = complete ? "测量已完成 · 比例尺与端点均已建立" : "测量待完成 · 请完成比例尺和端点";
    } else {
      elements.reviewStatus.textContent = complete ? "已完成人工复核 · 可送入研究分析" : "候选结果 · 尚有复核项未确认";
    }
  }

  function getCurrentObservation() {
    if (!state.analysisReady) return null;
    const total = state.mode === "height" ? null : state.items.length;
    const auto = state.items.filter((item) => item.source === "auto").length;
    const manualAdded = state.items.filter((item) => item.source === "manual").length;
    const removedAutomatic = Math.max(0, state.lastAutoCount - auto);
    const correction = manualAdded - removedAutomatic;
    const yields = yieldMetrics(state.items.length);
    const heightCm = currentHeightCm();
    const scale = calibrationScale();
    return {
      sample_id: state.imageName || `图像样本-${Date.now()}`,
      observation_mode: state.mode,
      observation_label: state.mode === "pods" ? "角果计数" : state.mode === "seeds" ? "籽粒特写" : "株高测量",
      siliques_per_plant: state.mode === "pods" ? total : null,
      visible_seeds: state.mode === "seeds" ? total : null,
      seeds_per_silique: state.mode === "pods" ? state.seedRate : null,
      estimated_seeds_per_plant: state.mode === "pods" ? Number(yields.seedsPerPlant.toFixed(3)) : state.mode === "seeds" ? total : null,
      thousand_seed_weight_g: state.mode === "pods" ? state.thousandWeight : null,
      plant_density_m2: state.mode === "pods" ? state.plantDensity : null,
      field_factor_percent: state.mode === "pods" ? state.fieldFactor : null,
      predicted_yield_kg_hm2: state.mode === "pods" ? Number(yields.hectareYieldKg.toFixed(3)) : null,
      measured_height_cm: heightCm ? Number(heightCm.toFixed(2)) : null,
      auto_detected: state.mode === "height" ? "" : auto,
      manual_correction: state.mode === "height" ? "" : correction,
      candidate_quality_percent: state.quality?.value ?? null,
      scale_cm_per_pixel: scale ?? null,
      is_demo_image: Boolean(state.isDemo),
      reviewed_small_siliques: Boolean(elements.checkSmall.checked),
      reviewed_edge_siliques: Boolean(elements.checkEdge.checked),
      calibrated_calibration: Boolean(elements.checkCalibration.checked),
      review_complete: isReviewComplete(),
      review_status: elements.reviewStatus?.textContent || "",
      created_at: new Date().toISOString()
    };
  }

  function drawMarker(item, index, totalCount) {
    const scale = clamp(elements.canvas.width / 1100, 0.8, 2.1);
    const isManual = item.source === "manual";
    const stroke = isManual ? "#dff5aa" : state.mode === "pods" ? "#ffe27b" : "#ffd06b";
    const halo = isManual ? "rgba(160, 226, 103, 0.28)" : "rgba(255, 210, 91, 0.22)";
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(item.angle || 0);
    ctx.strokeStyle = halo;
    ctx.lineWidth = 5 * scale;
    ctx.beginPath();
    if (item.type === "pod") {
      ctx.ellipse(0, 0, (item.major || item.radius) * 1.08, (item.minor || item.radius) * 1.25, 0, 0, Math.PI * 2);
    } else {
      ctx.arc(0, 0, item.radius * 1.35, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.7 * scale;
    ctx.beginPath();
    if (item.type === "pod") {
      ctx.ellipse(0, 0, item.major || item.radius, item.minor || item.radius, 0, 0, Math.PI * 2);
    } else {
      ctx.arc(0, 0, item.radius, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.fillStyle = stroke;
    ctx.beginPath();
    ctx.arc(0, 0, (isManual ? 2.7 : 1.8) * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (totalCount <= 120 && !isManual) {
      ctx.save();
      ctx.font = `600 ${Math.round(9 * scale)}px Microsoft YaHei, sans-serif`;
      ctx.fillStyle = "rgba(29, 42, 32, 0.86)";
      ctx.strokeStyle = "rgba(255,255,255,0.84)";
      ctx.lineWidth = 2.5;
      const label = String(index + 1);
      const x = item.x + Math.max(6, (item.major || item.radius || 8) * 0.8);
      const y = item.y - Math.max(6, (item.minor || item.radius || 8) * 0.9);
      ctx.strokeText(label, x, y);
      ctx.fillText(label, x, y);
      ctx.restore();
    }
  }

  function drawMeasurementLine(p1, p2, color, label) {
    const scale = clamp(elements.canvas.width / 1100, 0.8, 2.1);
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(17, 28, 21, 0.72)";
    ctx.lineWidth = 7 * scale;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3 * scale;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    [p1, p2].forEach((point) => {
      ctx.fillStyle = "rgba(20, 31, 24, 0.9)";
      ctx.beginPath();
      ctx.arc(point.x, point.y, 7 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(point.x, point.y, 4 * scale, 0, Math.PI * 2);
      ctx.fill();
    });

    const midX = (p1.x + p2.x) / 2;
    const midY = (p1.y + p2.y) / 2;
    const fontSize = Math.round(16 * scale);
    ctx.font = `700 ${fontSize}px Microsoft YaHei, sans-serif`;
    const metrics = ctx.measureText(label);
    const paddingX = 10 * scale;
    const boxWidth = metrics.width + paddingX * 2;
    const boxHeight = fontSize + 12 * scale;
    const boxX = clamp(midX - boxWidth / 2, 6, elements.canvas.width - boxWidth - 6);
    const boxY = clamp(midY - boxHeight - 14 * scale, 6, elements.canvas.height - boxHeight - 6);
    ctx.fillStyle = "rgba(18, 30, 23, 0.88)";
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 8 * scale);
    ctx.fill();
    ctx.fillStyle = "#fffdf7";
    ctx.fillText(label, boxX + paddingX, boxY + fontSize + 4 * scale);
    ctx.restore();
  }

  function drawHeightOverlay() {
    if (state.calibration) {
      drawMeasurementLine(
        state.calibration.p1,
        state.calibration.p2,
        "#65e5da",
        `参照物 ${state.calibration.knownCm.toFixed(1)} cm`
      );
    }
    if (state.heightLine) {
      const heightCm = currentHeightCm();
      drawMeasurementLine(
        state.heightLine.top,
        state.heightLine.bottom,
        "#ffd166",
        heightCm ? `地上部长度 ${heightCm.toFixed(1)} cm` : "地上部长度：待标定"
      );
    }
    if (state.measurePending.length === 1) {
      const point = state.measurePending[0];
      const scale = clamp(elements.canvas.width / 1100, 0.8, 2.1);
      ctx.save();
      ctx.fillStyle = "#fffdf7";
      ctx.strokeStyle = "#1e3025";
      ctx.lineWidth = 2 * scale;
      ctx.beginPath();
      ctx.arc(point.x, point.y, 7 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function render(forceMarkers = null) {
    if (!state.sourceCanvas) {
      ctx.clearRect(0, 0, elements.canvas.width, elements.canvas.height);
      return;
    }
    ctx.clearRect(0, 0, elements.canvas.width, elements.canvas.height);
    ctx.drawImage(state.sourceCanvas, 0, 0);
    if (state.mode === "height") {
      drawHeightOverlay();
      return;
    }
    const showMarkers = forceMarkers === null ? state.showMarkers : forceMarkers;
    if (showMarkers) {
      state.items.forEach((item, index) => drawMarker(item, index, state.items.length));
    }
  }

  function resetWorkspace() {
    window.clearTimeout(analyzeTimer);
    state.sourceCanvas = null;
    state.imageName = "";
    state.items = [];
    state.history = [];
    state.analysisReady = false;
    state.isDemo = false;
    state.demoExpected = null;
    state.demoReference = null;
    state.calibration = null;
    state.heightLine = null;
    state.heightDetection = null;
    state.measurePending = [];
    elements.imageStage.hidden = true;
    elements.dropzone.hidden = false;
    elements.imageName.textContent = "未命名图像";
    setStatus("等待图像");
    resetStats();
    elements.fileInput.value = "";
  }

  function safeBaseName() {
    const base = (state.imageName || "rapeseed").replace(/\.[^.]+$/, "").replace(/[\\/:*?"<>|]+/g, "-").trim();
    return base || "rapeseed";
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  function exportAnnotatedImage() {
    if (!state.sourceCanvas || !state.analysisReady) return;
    render(true);
    elements.canvas.toBlob((blob) => {
      if (!blob) {
        showToast("标注图生成失败，请重试");
        return;
      }
      const suffix = state.mode === "pods" ? "角果与产量" : state.mode === "seeds" ? "籽粒" : "株高";
      downloadBlob(blob, `${safeBaseName()}-${suffix}-标注.png`);
      render();
    }, "image/png");
  }

  function csvCell(value) {
    const text = String(value ?? "");
    return `"${text.replace(/"/g, '""')}"`;
  }

  function exportCsv() {
    if (!state.analysisReady) return;
    const capacity = state.items.length;
    const auto = state.items.filter((item) => item.source === "auto").length;
    const manual = state.items.filter((item) => item.source === "manual").length;
    const correction = manual - Math.max(0, state.lastAutoCount - auto);
    const modeLabel = state.mode === "pods" ? "角果计数与产量预测" : state.mode === "seeds" ? "籽粒特写" : "株高测量";
    const scale = calibrationScale();
    const heightCm = currentHeightCm();
    const yields = yieldMetrics(capacity);
    const measuredHeight = heightCm ? Number(heightCm.toFixed(1)) : "";
    const common = {
      图像: state.imageName,
      模式: modeLabel,
      总数: state.mode === "height" ? "" : capacity,
      自动识别: state.mode === "height" ? "" : auto,
      人工修正: state.mode === "height" ? "" : correction,
      每角果平均籽粒数: state.mode === "pods" ? state.seedRate : "",
      估算总籽粒数: state.mode === "seeds" ? capacity : state.mode === "pods" ? yields.seedsPerPlant : "",
      千粒重g: state.mode === "pods" ? state.thousandWeight : "",
      种植密度株每平方米: state.mode === "pods" ? state.plantDensity : "",
      田间折算系数百分比: state.mode === "pods" ? state.fieldFactor : "",
      预测单株产量g: state.mode === "pods" ? Number(yields.singlePlantYieldG.toFixed(3)) : "",
      预测亩产kg: state.mode === "pods" ? Number(yields.areaYieldKgMu.toFixed(2)) : "",
      预测公顷产量kg: state.mode === "pods" ? Number(yields.hectareYieldKg.toFixed(2)) : "",
      地上部长度cm: measuredHeight,
      标定比例cm每像素: scale ? Number(scale.toFixed(6)) : "",
      候选拟合度: state.quality?.value ?? "",
      分析耗时毫秒: state.lastAnalysisMs,
      已检查遮挡角果: elements.checkSmall.checked ? "是" : "否",
      已检查边缘角果: elements.checkEdge.checked ? "是" : "否",
      籽粒估算已校正: elements.checkCalibration.checked ? "是" : "否",
      计数复核状态: elements.reviewStatus?.textContent || "",
      导出时间: new Date().toLocaleString("zh-CN", { hour12: false })
    };
    const baseHeaders = ["记录类型", "序号", "目标类型", "来源", "X坐标", "Y坐标", "半径"];
    const headers = [...baseHeaders, ...Object.keys(common)];
    const rows = [headers.map(csvCell).join(",")];
    const commonValues = Object.values(common);
    state.items.forEach((item, index) => {
      rows.push([
        "标记", index + 1, item.type === "pod" ? "角果" : "籽粒", item.source === "auto" ? "自动" : "人工",
        item.x.toFixed(1), item.y.toFixed(1), (item.radius || 0).toFixed(1),
        ...commonValues
      ].map(csvCell).join(","));
    });
    if (state.mode === "height" && state.calibration) {
      rows.push([
        "测量", 1, "比例尺", "人工", state.calibration.p1.x.toFixed(1), state.calibration.p1.y.toFixed(1),
        state.calibration.pixelLength.toFixed(1), ...commonValues
      ].map(csvCell).join(","));
    }
    if (state.mode === "height" && state.heightLine) {
      const pixelLength = Math.hypot(
        state.heightLine.bottom.x - state.heightLine.top.x,
        state.heightLine.bottom.y - state.heightLine.top.y
      );
      rows.push([
        "测量", 2, "地上部长度", state.heightLine.source === "auto" ? "自动" : "人工",
        state.heightLine.top.x.toFixed(1), state.heightLine.top.y.toFixed(1), pixelLength.toFixed(1),
        ...commonValues
      ].map(csvCell).join(","));
    }
    rows.push([
      "汇总", "", "", "", "", "", "", ...commonValues
    ].map(csvCell).join(","));
    downloadBlob(new Blob([`\ufeff${rows.join("\r\n")}`], { type: "text/csv;charset=utf-8" }), `${safeBaseName()}-${modeLabel}-结果.csv`);
  }

  function bindEvents() {
    const open = () => openFilePicker();
    elements.uploadButton.addEventListener("click", open);
    elements.heroUploadButton.addEventListener("click", open);
    elements.fileInput.addEventListener("change", (event) => {
      const file = event.target.files?.[0];
      if (file) loadFile(file);
    });

    elements.demoButton.addEventListener("click", () => loadDemo(state.mode));
    elements.heroDemoButton.addEventListener("click", () => {
      document.getElementById("analyzer").scrollIntoView({ behavior: "smooth", block: "start" });
      loadDemo("pods");
    });

    elements.dropzone.addEventListener("click", (event) => {
      if (event.target.closest("button")) return;
      open();
    });
    elements.dropzone.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        open();
      }
    });

    ["dragenter", "dragover"].forEach((type) => {
      elements.dropzone.addEventListener(type, (event) => {
        event.preventDefault();
        elements.dropzone.classList.add("is-dragging");
      });
    });
    ["dragleave", "drop"].forEach((type) => {
      elements.dropzone.addEventListener(type, (event) => {
        event.preventDefault();
        elements.dropzone.classList.remove("is-dragging");
      });
    });
    elements.dropzone.addEventListener("drop", (event) => {
      const file = event.dataTransfer?.files?.[0];
      if (file) loadFile(file);
    });

    document.querySelectorAll(".mode-button").forEach((button) => {
      button.addEventListener("click", () => setMode(button.dataset.mode));
    });
    document.querySelectorAll("#markerTools .tool-button[data-tool]").forEach((button) => {
      button.addEventListener("click", () => setTool(button.dataset.tool));
    });
    document.querySelectorAll("#measureTools .tool-button[data-measure-tool]").forEach((button) => {
      button.addEventListener("click", () => {
        setMeasureTool(button.dataset.measureTool);
        render();
        setStatus(button.dataset.measureTool === "calibrate" ? "在参照物两端各点一次" : "从株顶点到地表基部", false);
      });
    });

    elements.canvas.addEventListener("pointerdown", handleCanvasPointer);
    elements.showMarkers.addEventListener("change", () => {
      state.showMarkers = elements.showMarkers.checked;
      render();
    });

    [elements.sensitivity, elements.minSize].forEach((input) => {
      input.addEventListener("input", updateControlLabels);
      input.addEventListener("change", () => {
        updateControlLabels();
        scheduleAnalysis();
      });
    });
    elements.seedRate.addEventListener("input", () => {
      updateControlLabels();
      updateResults();
    });
    [elements.thousandWeight, elements.plantDensity, elements.fieldFactor].forEach((input) => {
      input.addEventListener("input", () => {
        updateControlLabels();
        updateResults();
      });
    });

    elements.referenceLength.addEventListener("input", () => {
      const value = clamp(Number(elements.referenceLength.value) || 29.7, 1, 500);
      state.referenceLength = value;
      if (state.calibration) {
        state.calibration.knownCm = value;
        updateResults();
        render();
      }
    });
    elements.referenceLength.addEventListener("change", () => {
      const value = clamp(Number(elements.referenceLength.value) || 29.7, 1, 500);
      elements.referenceLength.value = String(value);
      state.referenceLength = value;
      if (state.calibration) {
        state.calibration.knownCm = value;
        updateResults();
        render();
      }
    });
    elements.autoHeightButton.addEventListener("click", () => {
      if (!state.heightDetection) {
        showToast("未自动定位到完整植株，请使用“量株高”手动点选");
        return;
      }
      state.heightLine = {
        top: { ...state.heightDetection.top },
        bottom: { ...state.heightDetection.bottom },
        source: "auto"
      };
      state.measurePending = [];
      updateResults();
      render();
      showToast(state.calibration ? "已自动定位并计算地上部长度" : "上下端点已定位，请先完成比例尺标定");
    });
    elements.clearMeasurementButton.addEventListener("click", () => {
      state.calibration = null;
      state.heightLine = null;
      state.measurePending = [];
      setMeasureTool("calibrate");
      updateResults();
      render();
      setStatus("在参照物两端各点一次", false);
      showToast("测量线与比例尺已清除");
    });

    elements.analyzeButton.addEventListener("click", analyzeImage);
    elements.undoButton.addEventListener("click", undo);
    elements.resetButton.addEventListener("click", resetWorkspace);
    elements.exportImageButton.addEventListener("click", exportAnnotatedImage);
    elements.exportCsvButton.addEventListener("click", exportCsv);
    [elements.checkSmall, elements.checkEdge, elements.checkCalibration].forEach((checkbox) => {
      checkbox.addEventListener("change", () => {
        updateReviewStatus();
        showToast(checkbox.checked ? "已记下本项复核" : "已取消本项复核");
      });
    });
  }

  async function runSelfTest() {
    const output = {};
    for (const mode of ["pods", "seeds", "height"]) {
      setMode(mode);
      await loadDemo(mode);
      await new Promise((resolve) => window.setTimeout(resolve, 220));
      const auto = state.items.filter((item) => item.source === "auto").length;
      output[mode] = {
        expected: state.demoExpected,
        detected: auto,
        total: state.items.length,
        quality: state.quality?.value ?? 0,
        analysisMs: state.lastAnalysisMs
      };
      if (mode === "pods") {
        const yields = yieldMetrics(state.items.length);
        output.pods.predictedPlantYieldG = Number(yields.singlePlantYieldG.toFixed(3));
        output.pods.predictedAreaYieldKgMu = Number(yields.areaYieldKgMu.toFixed(2));
        output.pods.predictedHectareYieldKg = Number(yields.hectareYieldKg.toFixed(2));
      }
      if (mode === "height" && state.demoReference && state.heightLine) {
        const reference = state.demoReference;
        setMeasureTool("calibrate");
        handleHeightClick({ ...reference.p1 });
        handleHeightClick({ ...reference.p2 });
        updateResults();
        render();
        output.height.referencePixels = Number(state.calibration.pixelLength.toFixed(1));
        output.height.cmPerPixel = Number(calibrationScale().toFixed(6));
        output.height.heightCm = Number(currentHeightCm().toFixed(2));
      }
    }
    setMode("pods");
    await loadDemo("pods");
    await new Promise((resolve) => window.setTimeout(resolve, 200));
    const beforeManual = state.items.length;
    addManualMarker(120, 120);
    const afterAdd = state.items.length;
    undo();
    const afterUndo = state.items.length;
    const firstItem = state.items[0];
    let afterErase = afterUndo;
    if (firstItem) {
      eraseNearest(firstItem.x, firstItem.y);
      afterErase = state.items.length;
      undo();
    }
    output.interaction = {
      beforeManual,
      afterAdd,
      afterUndo,
      afterErase,
      final: state.items.length
    };
    output.layout = {
      viewportWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    };
    document.body.dataset.selftest = JSON.stringify(output);
    document.body.dataset.selftestReady = "true";
    document.getElementById("analyzer").scrollIntoView({ block: "start" });
    return output;
  }

  bindEvents();
  updateControlLabels();
  resetStats();
  setMode("pods");

  window.__rapeseedApp = {
    state,
    analyzeImage,
    loadDemo,
    setMode,
    runSelfTest,
    getCurrentObservation
  };

  window.RapeseedCounter = {
    getCurrentObservation
  };

  const query = new URLSearchParams(window.location.search);
  if (query.has("selftest")) {
    window.addEventListener("load", () => {
      runSelfTest().catch((error) => {
        document.body.dataset.selftestError = error.message || String(error);
      });
    });
  } else if (["pods", "seeds", "height"].includes(query.get("view"))) {
    window.addEventListener("load", async () => {
      const mode = query.get("view");
      setMode(mode);
      await loadDemo(mode);
      if (mode === "height" && state.demoReference) {
        const reference = state.demoReference;
        state.calibration = {
          p1: { ...reference.p1 },
          p2: { ...reference.p2 },
          pixelLength: Math.hypot(reference.p2.x - reference.p1.x, reference.p2.y - reference.p1.y),
          knownCm: reference.knownCm
        };
        updateResults();
        render();
      }
    });
  }
})();
