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
    sensitivity: 62,
    minSize: 4,
    isDemo: false,
    demoExpected: null,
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
    totalCount: document.getElementById("totalCount"),
    totalUnit: document.getElementById("totalUnit"),
    autoCount: document.getElementById("autoCount"),
    manualCorrection: document.getElementById("manualCorrection"),
    estimatedSeeds: document.getElementById("estimatedSeeds"),
    seedMetricRow: document.getElementById("seedMetricRow"),
    estimateNote: document.getElementById("estimateNote"),
    resultKicker: document.getElementById("resultKicker"),
    qualityRing: document.getElementById("qualityRing"),
    ringValue: document.getElementById("ringValue"),
    qualityValue: document.getElementById("qualityValue"),
    qualityLabel: document.getElementById("qualityLabel"),
    exportImageButton: document.getElementById("exportImageButton"),
    exportCsvButton: document.getElementById("exportCsvButton"),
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
    elements.sensitivityValue.textContent = String(state.sensitivity);
    elements.minSizeValue.textContent = String(state.minSize);
    elements.seedRateValue.textContent = String(state.seedRate);
    updateRangeFill(elements.sensitivity);
    updateRangeFill(elements.minSize);
    updateRangeFill(elements.seedRate);
  }

  function scheduleAnalysis(delay = 170) {
    if (!state.sourceCanvas) return;
    window.clearTimeout(analyzeTimer);
    analyzeTimer = window.setTimeout(() => analyzeImage(), delay);
  }

  function setMode(mode) {
    if (!["pods", "seeds"].includes(mode)) return;
    state.mode = mode;
    document.querySelectorAll(".mode-button").forEach((button) => {
      const active = button.dataset.mode === mode;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });

    document.querySelectorAll(".pod-only").forEach((node) => {
      node.hidden = mode !== "pods";
    });

    elements.resultKicker.textContent = mode === "pods" ? "角果计数" : "籽粒特写计数";
    elements.totalUnit.textContent = mode === "pods" ? "个角果" : "粒可见籽粒";
    elements.seedMetricRow.hidden = mode === "seeds";
    elements.estimateNote.hidden = mode === "seeds";
    elements.checkCalibration.parentElement.hidden = mode === "seeds";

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
  }

  function setTool(tool) {
    state.tool = tool;
    document.querySelectorAll(".tool-button").forEach((button) => {
      const active = button.dataset.tool === tool;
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
    elements.qualityValue.textContent = "—";
    elements.qualityLabel.textContent = "等待图像";
    elements.qualityRing.setAttribute("aria-label", "候选拟合度 0%");
    elements.ringValue.style.strokeDashoffset = "131.95";
    elements.undoButton.disabled = true;
    elements.emptyResults.hidden = false;
    setControlsEnabled(false);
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

  async function loadDemo(mode = state.mode) {
    setStatus("生成示例", true);
    const demo = mode === "pods" ? makePodDemo() : makeSeedDemo();
    state.demoExpected = demo.expected;
    await showCanvas(demo.canvas, mode === "pods" ? "示例 · 成熟期油菜样株" : "示例 · 脱粒籽粒", true);
    state.demoExpected = demo.expected;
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
          radius: Math.sqrt(area / Math.PI)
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
    const candidates = state.mode === "pods"
      ? podCandidates(binary, width, height, state.minSize)
      : seedCandidates(binary, width, height, state.minSize);

    state.items = candidates;
    state.history = [];
    state.lastAutoCount = candidates.length;
    state.quality = calculateQuality(candidates, profile, width, height);
    state.lastAnalysisMs = Math.round(performance.now() - started);
    state.analysisReady = true;
    elements.undoButton.disabled = true;
    setStatus(candidates.length ? `已识别 ${candidates.length} 个候选` : "未识别到候选", false);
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

  function handleCanvasPointer(event) {
    if (!state.analysisReady) return;
    const point = canvasPointFromEvent(event);
    if (state.tool === "erase") eraseNearest(point.x, point.y);
    else addManualMarker(point.x, point.y);
  }

  function updateResults() {
    const total = state.items.length;
    const auto = state.items.filter((item) => item.source === "auto").length;
    const manualAdded = state.items.filter((item) => item.source === "manual").length;
    const removedAutomatic = Math.max(0, state.lastAutoCount - auto);
    const correction = manualAdded - removedAutomatic;
    const estimatedSeeds = state.mode === "pods" ? total * state.seedRate : total;
    const quality = state.quality?.value ?? 0;

    elements.totalCount.textContent = total.toLocaleString("zh-CN");
    elements.autoCount.textContent = auto.toLocaleString("zh-CN");
    elements.manualCorrection.textContent = correction > 0 ? `+${correction}` : String(correction);
    elements.estimatedSeeds.textContent = estimatedSeeds.toLocaleString("zh-CN");
    elements.qualityValue.textContent = state.quality ? `${quality}` : "—";
    elements.qualityLabel.textContent = state.quality?.label ?? "等待图像";
    elements.qualityRing.setAttribute("aria-label", `候选拟合度 ${quality}%`);
    elements.ringValue.style.strokeDashoffset = String(131.95 * (1 - quality / 100));
    elements.emptyResults.hidden = total > 0 || state.analysisReady;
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

  function render(forceMarkers = null) {
    if (!state.sourceCanvas) {
      ctx.clearRect(0, 0, elements.canvas.width, elements.canvas.height);
      return;
    }
    ctx.clearRect(0, 0, elements.canvas.width, elements.canvas.height);
    ctx.drawImage(state.sourceCanvas, 0, 0);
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
      downloadBlob(blob, `${safeBaseName()}-${state.mode === "pods" ? "角果" : "籽粒"}-标注.png`);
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
    const common = {
      图像: state.imageName,
      模式: state.mode === "pods" ? "角果计数" : "籽粒特写",
      总数: capacity,
      自动识别: auto,
      人工修正: correction,
      每角果平均籽粒数: state.mode === "pods" ? state.seedRate : "",
      估算总籽粒数: state.mode === "pods" ? capacity * state.seedRate : capacity,
      候选拟合度: state.quality?.value ?? "",
      分析耗时毫秒: state.lastAnalysisMs,
      已检查遮挡角果: elements.checkSmall.checked ? "是" : "否",
      已检查边缘角果: elements.checkEdge.checked ? "是" : "否",
      籽粒估算已校正: elements.checkCalibration.checked ? "是" : "否",
      导出时间: new Date().toLocaleString("zh-CN", { hour12: false })
    };
    const headers = [
      "记录类型", "序号", "目标类型", "来源", "X坐标", "Y坐标", "半径",
      "图像", "模式", "总数", "自动识别", "人工修正", "每角果平均籽粒数",
      "估算总籽粒数", "候选拟合度", "分析耗时毫秒", "已检查遮挡角果",
      "已检查边缘角果", "籽粒估算已校正", "导出时间"
    ];
    const rows = [headers.map(csvCell).join(",")];
    state.items.forEach((item, index) => {
      rows.push([
        "标记", index + 1, item.type === "pod" ? "角果" : "籽粒", item.source === "auto" ? "自动" : "人工",
        item.x.toFixed(1), item.y.toFixed(1), (item.radius || 0).toFixed(1),
        common.图像, common.模式, common.总数, common.自动识别, common.人工修正,
        common.每角果平均籽粒数, common.估算总籽粒数, common.候选拟合度,
        common.分析耗时毫秒, common.已检查遮挡角果, common.已检查边缘角果,
        common.籽粒估算已校正, common.导出时间
      ].map(csvCell).join(","));
    });
    rows.push([
      "汇总", "", "", "", "", "", "", common.图像, common.模式, common.总数,
      common.自动识别, common.人工修正, common.每角果平均籽粒数,
      common.估算总籽粒数, common.候选拟合度, common.分析耗时毫秒,
      common.已检查遮挡角果, common.已检查边缘角果, common.籽粒估算已校正,
      common.导出时间
    ].map(csvCell).join(","));
    downloadBlob(new Blob([`\ufeff${rows.join("\r\n")}`], { type: "text/csv;charset=utf-8" }), `${safeBaseName()}-计数结果.csv`);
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
    document.querySelectorAll(".tool-button").forEach((button) => {
      button.addEventListener("click", () => setTool(button.dataset.tool));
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

    elements.analyzeButton.addEventListener("click", analyzeImage);
    elements.undoButton.addEventListener("click", undo);
    elements.resetButton.addEventListener("click", resetWorkspace);
    elements.exportImageButton.addEventListener("click", exportAnnotatedImage);
    elements.exportCsvButton.addEventListener("click", exportCsv);
    elements.checkSmall.addEventListener("change", () => showToast(elements.checkSmall.checked ? "已记下遮挡检查" : "已取消遮挡检查"));
  }

  async function runSelfTest() {
    const output = {};
    for (const mode of ["pods", "seeds"]) {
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
    runSelfTest
  };

  if (new URLSearchParams(window.location.search).has("selftest")) {
    window.addEventListener("load", () => {
      runSelfTest().catch((error) => {
        document.body.dataset.selftestError = error.message || String(error);
      });
    });
  }
})();
