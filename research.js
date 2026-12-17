(() => {
  "use strict";

  const MISSING_TOKENS = new Set(["", "na", "n/a", "null", "none", "nan", "--", "—"]);
  const NEGATIVE_AS_INVALID = /角果|籽粒|千粒|密度|产量|株高|silique|seed|pod|density|yield|height|weight/i;
  const SVG_NS = "http://www.w3.org/2000/svg";
  const COLORS = ["#315c45", "#b8704f", "#5f7fa3", "#b38b2f", "#6f8f54", "#8b668f", "#477d7d", "#a55f58"];
  const STATE = {
    dataset: null,
    dataSource: "未载入",
    isDemo: false,
    numericDefaults: [],
    clean: null,
    findings: [],
    analysisRunAt: "",
    chartSvg: "",
    literature: [],
    literatureMeta: null
  };

  const $ = (id) => document.getElementById(id);
  const el = {
    fileInput: $("researchFileInput"),
    uploadButton: $("researchUploadButton"),
    sampleButton: $("researchSampleButton"),
    templateButton: $("researchTemplateButton"),
    exportCleanButton: $("researchExportCleanButton"),
    notice: $("researchDataNotice"),
    pasteInput: $("researchPasteInput"),
    pasteButton: $("researchPasteButton"),
    empty: $("researchDatasetEmpty"),
    datasetContent: $("researchDatasetContent"),
    datasetName: $("researchDatasetName"),
    datasetMeta: $("researchDatasetMeta"),
    clearButton: $("researchClearButton"),
    previewTable: $("researchPreviewTable"),
    previewNote: $("researchPreviewNote"),
    idField: $("researchIdField"),
    groupField: $("researchGroupField"),
    numericColumns: $("researchNumericColumns"),
    missingMode: $("researchMissingMode"),
    outlierMode: $("researchOutlierMode"),
    dedupe: $("researchDedupe"),
    rejectNegative: $("researchRejectNegative"),
    minGroup: $("researchMinGroup"),
    prepareButton: $("researchPrepareButton"),
    audit: $("researchAudit"),
    auditList: $("researchAuditList"),
    statsEmpty: $("researchStatsEmpty"),
    statsWrap: $("researchStatsWrap"),
    statsTable: $("researchStatsTable"),
    chartType: $("researchChartType"),
    chartY: $("researchChartY"),
    chartX: $("researchChartX"),
    chartGroup: $("researchChartGroup"),
    renderChartButton: $("researchRenderChartButton"),
    exportChartButton: $("researchExportChartButton"),
    chartStage: $("researchChartStage"),
    method: $("researchMethod"),
    analysisY: $("researchAnalysisY"),
    analysisX: $("researchAnalysisX"),
    analysisGroup: $("researchAnalysisGroup"),
    analyzeButton: $("researchAnalyzeButton"),
    findingsEmpty: $("researchFindingsEmpty"),
    findings: $("researchFindings"),
    exportReportButton: $("researchExportReportButton"),
    copySummaryButton: $("researchCopySummaryButton"),
    attachLiterature: $("researchAttachLiterature"),
    reportMeta: $("researchReportMeta"),
    literatureForm: $("literatureForm"),
    literatureQuery: $("literatureQuery"),
    literatureYearFrom: $("literatureYearFrom"),
    literatureSort: $("literatureSort"),
    literatureSearchButton: $("literatureSearchButton"),
    literatureStatus: $("literatureStatus"),
    literatureResults: $("literatureResults"),
    sendResearchButton: $("sendResearchButton")
  };

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function average(values) {
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : NaN;
  }

  function sampleVariance(values) {
    if (values.length < 2) return NaN;
    const mean = average(values);
    return values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1);
  }

  function sampleSd(values) {
    const variance = sampleVariance(values);
    return Number.isFinite(variance) ? Math.sqrt(variance) : NaN;
  }

  function quantile(values, probability) {
    if (!values.length) return NaN;
    const sorted = [...values].sort((a, b) => a - b);
    const position = (sorted.length - 1) * probability;
    const lower = Math.floor(position);
    const upper = Math.ceil(position);
    if (lower === upper) return sorted[lower];
    return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
  }

  function isMissing(value) {
    return value === null || value === undefined || MISSING_TOKENS.has(String(value).trim().toLowerCase());
  }

  function parseNumeric(value) {
    if (isMissing(value)) return null;
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    let text = String(value).trim().replace(/[,\s]/g, "");
    if (text.endsWith("%")) text = text.slice(0, -1);
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) return null;
    const number = Number(text);
    return Number.isFinite(number) ? number : null;
  }

  function formatNumber(value, digits = 3) {
    if (!Number.isFinite(value)) return "—";
    const absolute = Math.abs(value);
    if (absolute !== 0 && (absolute < 0.001 || absolute >= 1000000)) return value.toExponential(2);
    if (absolute >= 100) return value.toFixed(Math.min(1, digits));
    if (absolute >= 10) return value.toFixed(Math.min(2, digits));
    return value.toFixed(digits);
  }

  function formatP(value) {
    if (!Number.isFinite(value)) return "—";
    if (value < 0.0001) return "< 0.0001";
    return value.toFixed(4);
  }

  function formatPClause(value) {
    const formatted = formatP(value);
    return formatted.startsWith("<") ? `p ${formatted}` : `p=${formatted}`;
  }

  function csvCell(value) {
    return `"${String(value ?? "").replace(/"/g, '""')}"`;
  }

  function rowsToCsv(headers, rows) {
    return [headers.map(csvCell).join(","), ...rows.map((row) => row.map(csvCell).join(","))].join("\r\n");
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

  function notify(message) {
    const toast = $("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(notify.timer);
    notify.timer = window.setTimeout(() => toast.classList.remove("is-visible"), 2800);
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function decodeEntities(value) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<body>${String(value ?? "")}</body>`, "text/html");
    return doc.body.textContent || "";
  }

  function stripMarkup(value) {
    return decodeEntities(String(value ?? "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  }

  function truncate(text, length) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    return clean.length > length ? `${clean.slice(0, length - 1)}…` : clean;
  }

  function detectDelimiter(text) {
    const sample = text.split(/\r?\n/).slice(0, 8).join("\n");
    const candidates = [",", "\t", ";"];
    const counts = candidates.map((delimiter) => {
      let count = 0;
      let quoted = false;
      for (const char of sample) {
        if (char === '"') quoted = !quoted;
        else if (!quoted && char === delimiter) count += 1;
      }
      return count;
    });
    return candidates[counts.indexOf(Math.max(...counts))] || ",";
  }

  function parseDelimited(text) {
    const source = String(text ?? "").replace(/^\uFEFF/, "");
    const delimiter = detectDelimiter(source);
    const matrix = [];
    let row = [];
    let cell = "";
    let quoted = false;

    for (let index = 0; index < source.length; index += 1) {
      const char = source[index];
      if (quoted) {
        if (char === '"' && source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else if (char === '"') {
          quoted = false;
        } else {
          cell += char;
        }
      } else if (char === '"') {
        quoted = true;
      } else if (char === delimiter) {
        row.push(cell);
        cell = "";
      } else if (char === "\n" || char === "\r") {
        if (char === "\r" && source[index + 1] === "\n") index += 1;
        row.push(cell);
        if (row.some((item) => String(item).trim() !== "")) matrix.push(row);
        row = [];
        cell = "";
      } else {
        cell += char;
      }
    }
    row.push(cell);
    if (row.some((item) => String(item).trim() !== "")) matrix.push(row);
    return { matrix, delimiter };
  }

  function normalizeHeaders(rawHeaders) {
    const used = new Map();
    return rawHeaders.map((header, index) => {
      let name = String(header ?? "").replace(/\s+/g, " ").trim() || `列${index + 1}`;
      const count = (used.get(name) || 0) + 1;
      used.set(name, count);
      if (count > 1) name = `${name}_${count}`;
      return name;
    });
  }

  function datasetFromText(text, name) {
    const { matrix, delimiter } = parseDelimited(text);
    if (matrix.length < 2) throw new Error("至少需要一行表头和一行数据");
    const width = Math.max(...matrix.map((row) => row.length));
    if (width < 2) throw new Error("至少需要两个变量列");
    const headers = normalizeHeaders(Array.from({ length: width }, (_, index) => matrix[0][index] ?? ""));
    const rows = matrix.slice(1).map((sourceRow) => headers.map((_, index) => String(sourceRow[index] ?? "").trim()));
    if (!rows.length) throw new Error("没有可分析的数据行");
    return { headers, rows, name: name || "粘贴数据", delimiter, isDemo: false };
  }

  function columnAnalysis(dataset) {
    return dataset.headers.map((name, index) => {
      const nonMissing = dataset.rows.map((row) => row[index]).filter((value) => !isMissing(value));
      let numericCount = 0;
      nonMissing.forEach((value) => {
        if (parseNumeric(value) !== null) numericCount += 1;
      });
      const numeric = nonMissing.length >= 2 && numericCount / nonMissing.length >= 0.7;
      return {
        name,
        index,
        numeric,
        numericRatio: nonMissing.length ? numericCount / nonMissing.length : 0,
        missing: dataset.rows.length - nonMissing.length
      };
    });
  }

  function buildDemoDataset() {
    const headers = [
      "plot_id",
      "variety",
      "treatment",
      "replicate",
      "siliques_per_plant",
      "seeds_per_silique",
      "thousand_seed_weight_g",
      "plant_density_m2",
      "field_factor_percent",
      "measured_height_cm",
      "yield_kg_hm2"
    ];
    const noisePods = [-14, 8, -3, 17, 11, -9, 4, -6];
    const noiseHeight = [-2.1, 1.4, 0.3, -1.1, 1.8, -1.6, 0.7, -0.4];
    const treatments = [
      { name: "CK", pods: 268, seeds: 17.2, tsw: 3.82, density: 30, factor: 82, height: 132 },
      { name: "N120", pods: 304, seeds: 18.4, tsw: 4.02, density: 32, factor: 86, height: 141 },
      { name: "N180", pods: 326, seeds: 19.1, tsw: 4.16, density: 31, factor: 88, height: 149 }
    ];
    const varieties = [
      { name: "品种A", pods: 0, seeds: 0, tsw: 0, height: 0 },
      { name: "品种B", pods: 18, seeds: 0.7, tsw: 0.14, height: 6 }
    ];
    const rows = [];
    let sequence = 0;
    treatments.forEach((treatment, treatmentIndex) => {
      varieties.forEach((variety, varietyIndex) => {
        for (let replicate = 1; replicate <= 4; replicate += 1) {
          const noiseIndex = (sequence + treatmentIndex * 2 + varietyIndex) % noisePods.length;
          const pods = treatment.pods + variety.pods + noisePods[noiseIndex];
          const seeds = Number((treatment.seeds + variety.seeds).toFixed(1));
          const tsw = Number((treatment.tsw + variety.tsw).toFixed(2));
          const density = treatment.density + (varietyIndex ? 1 : 0) + (replicate % 2 ? -0.5 : 0.5);
          const factor = treatment.factor + (replicate % 2 ? -1 : 1);
          const height = Number((treatment.height + variety.height + noiseHeight[noiseIndex]).toFixed(1));
          const yieldKg = pods * seeds * tsw / 1000 * density * 10 * factor / 100;
          sequence += 1;
          rows.push([
            `DEMO-${String(sequence).padStart(2, "0")}`,
            variety.name,
            treatment.name,
            replicate,
            pods,
            seeds,
            tsw,
            density,
            factor,
            height,
            Number(yieldKg.toFixed(1))
          ]);
        }
      });
    });
    return {
      headers,
      rows,
      name: "合成演示数据（24 行，非真实试验）",
      delimiter: ",",
      isDemo: true
    };
  }

  function resetResultsForNewData() {
    STATE.clean = null;
    STATE.findings = [];
    STATE.analysisRunAt = "";
    STATE.chartSvg = "";
    el.exportCleanButton.disabled = true;
    el.renderChartButton.disabled = true;
    el.exportChartButton.disabled = true;
    el.analyzeButton.disabled = true;
    el.exportReportButton.disabled = true;
    el.copySummaryButton.disabled = true;
    el.audit.hidden = true;
    el.auditList.replaceChildren();
    el.statsEmpty.hidden = false;
    el.statsWrap.hidden = true;
    el.statsTable.replaceChildren();
    el.chartStage.innerHTML = '<div class="research-chart-empty">完成预处理后选择变量并生成图表。</div>';
    el.findingsEmpty.hidden = false;
    el.findings.hidden = true;
    el.findings.replaceChildren();
    el.reportMeta.innerHTML = "<span>尚未生成分析结果</span>";
  }

  function setDataset(dataset, source, numericDefaults = null) {
    STATE.dataset = dataset;
    STATE.dataSource = source;
    STATE.isDemo = Boolean(dataset.isDemo);
    const info = columnAnalysis(dataset);
    STATE.numericDefaults = numericDefaults || info.filter((column) => column.numeric).map((column) => column.name);
    resetResultsForNewData();

    el.empty.hidden = true;
    el.datasetContent.hidden = false;
    el.datasetName.textContent = dataset.name;
    const delimiterLabel = dataset.delimiter === "\t" ? "Tab" : dataset.delimiter === ";" ? "分号" : "逗号";
    el.datasetMeta.textContent = `${dataset.rows.length} 行 × ${dataset.headers.length} 列 · ${delimiterLabel}分隔 · 来源：${source}`;
    el.notice.hidden = !dataset.isDemo;
    if (dataset.isDemo) {
      el.notice.textContent = "这是由固定公式生成的 24 行合成演示数据，只用于验证“导入—清洗—探索—统计—报告”流程，不代表真实油菜试验，也不能作为农业研究证据。请替换为你自己的 CSV 后得出研究结论。";
    }

    renderPreview(dataset);
    populateDatasetControls(info);
  }

  function renderPreview(dataset) {
    const head = document.createElement("thead");
    const headRow = document.createElement("tr");
    dataset.headers.forEach((header) => {
      const th = document.createElement("th");
      th.textContent = header;
      th.title = header;
      headRow.appendChild(th);
    });
    head.appendChild(headRow);
    const body = document.createElement("tbody");
    dataset.rows.slice(0, 8).forEach((row) => {
      const tr = document.createElement("tr");
      row.forEach((value) => {
        const td = document.createElement("td");
        td.textContent = value;
        td.title = value;
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
    el.previewTable.replaceChildren(head, body);
    el.previewNote.textContent = dataset.rows.length > 8
      ? `仅显示前 8 行，共 ${dataset.rows.length} 行。`
      : `已显示全部 ${dataset.rows.length} 行。`;
  }

  function populateDatasetControls(columns) {
    el.idField.innerHTML = '<option value="">不指定</option>';
    el.groupField.innerHTML = '<option value="">不设分组</option>';
    const categorical = columns.filter((column) => !column.numeric);
    columns.forEach((column) => {
      const idOption = document.createElement("option");
      idOption.value = column.name;
      idOption.textContent = column.name;
      el.idField.appendChild(idOption);
    });
    categorical.forEach((column) => {
      const option = document.createElement("option");
      option.value = column.name;
      option.textContent = column.name;
      el.groupField.appendChild(option);
    });

    const preferredGroup = findPreferred(categorical.map((column) => column.name), [/treatment|group|处理|组别/i, /variety|品种/i], "");
    el.groupField.value = preferredGroup || "";
    const preferredId = columns.find((column) => /id|编号|sample|plot/i.test(column.name));
    el.idField.value = preferredId?.name || "";

    el.numericColumns.replaceChildren();
    const defaults = new Set(STATE.numericDefaults);
    columns.filter((column) => column.numeric).forEach((column) => {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = column.name;
      input.checked = defaults.has(column.name);
      const span = document.createElement("span");
      span.textContent = column.name;
      label.append(input, span);
      el.numericColumns.appendChild(label);
    });
  }

  function selectedNumericColumns() {
    return [...el.numericColumns.querySelectorAll('input[type="checkbox"]:checked')].map((input) => input.value);
  }

  function fnvHash(text) {
    let hash = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
  }

  function runPreprocessing() {
    if (!STATE.dataset) {
      notify("请先导入数据");
      return null;
    }
    const numericNames = selectedNumericColumns();
    if (!numericNames.length) {
      notify("请至少勾选一个数值变量");
      return null;
    }

    const dataset = STATE.dataset;
    const headers = [...dataset.headers];
    const idName = el.idField.value;
    const groupName = el.groupField.value;
    const missingMode = el.missingMode.value;
    const outlierMode = el.outlierMode.value;
    const rejectNegative = el.rejectNegative.checked;
    const audit = [`读取 ${dataset.rows.length} 行 × ${dataset.headers.length} 列，数据来源标记为“${STATE.dataSource}”。`];
    let rows = dataset.rows.map((row, index) => row.map((value) => String(value ?? "").trim()));
    let sourceRows = rows.map((_, index) => index + 2);
    const types = new Set(numericNames);
    const invalidCounts = new Map(numericNames.map((name) => [name, 0]));
    const negativeCounts = new Map(numericNames.map((name) => [name, 0]));

    const numericIndexes = numericNames.map((name) => headers.indexOf(name));
    rows.forEach((row) => {
      numericIndexes.forEach((columnIndex) => {
        const name = headers[columnIndex];
        const raw = row[columnIndex];
        if (isMissing(raw)) {
          row[columnIndex] = null;
          return;
        }
        const parsed = parseNumeric(raw);
        if (parsed === null) {
          row[columnIndex] = null;
          invalidCounts.set(name, invalidCounts.get(name) + 1);
        } else if (rejectNegative && parsed < 0 && NEGATIVE_AS_INVALID.test(name)) {
          row[columnIndex] = null;
          negativeCounts.set(name, negativeCounts.get(name) + 1);
        } else {
          row[columnIndex] = parsed;
        }
      });
    });
    const invalidTotal = [...invalidCounts.values()].reduce((sum, value) => sum + value, 0);
    const negativeTotal = [...negativeCounts.values()].reduce((sum, value) => sum + value, 0);
    if (invalidTotal) audit.push(`将 ${invalidTotal} 个无法解析为数字的单元格转为缺失值。`);
    if (negativeTotal) audit.push(`依据表型/产量变量非负规则，将 ${negativeTotal} 个负值转为缺失值。`);

    if (el.dedupe.checked) {
      const seen = new Set();
      const keep = [];
      rows.forEach((row, index) => {
        const key = JSON.stringify(row);
        if (!seen.has(key)) {
          seen.add(key);
          keep.push(index);
        }
      });
      const removed = rows.length - keep.length;
      rows = keep.map((index) => rows[index]);
      sourceRows = keep.map((index) => sourceRows[index]);
      audit.push(removed ? `删除 ${removed} 行所有字段完全相同的重复记录。` : "未发现所有字段完全相同的重复记录。");
    }

    const groupIndex = groupName ? headers.indexOf(groupName) : -1;
    if (missingMode === "drop") {
      const keep = [];
      rows.forEach((row, index) => {
        const numericComplete = numericIndexes.every((columnIndex) => Number.isFinite(row[columnIndex]));
        const groupComplete = groupIndex < 0 || !isMissing(row[groupIndex]);
        if (numericComplete && groupComplete) keep.push(index);
      });
      const removed = rows.length - keep.length;
      rows = keep.map((index) => rows[index]);
      sourceRows = keep.map((index) => sourceRows[index]);
      audit.push(`缺失值策略“删除分析行”：移除 ${removed} 行，保留 ${rows.length} 行。`);
    } else if (missingMode === "fill") {
      let filled = 0;
      numericIndexes.forEach((columnIndex) => {
        const values = rows.map((row) => row[columnIndex]).filter(Number.isFinite);
        const fillValue = values.length ? quantile(values, 0.5) : null;
        rows.forEach((row) => {
          if (!Number.isFinite(row[columnIndex]) && fillValue !== null) {
            row[columnIndex] = fillValue;
            filled += 1;
          }
        });
      });
      if (groupIndex >= 0) {
        const counts = new Map();
        rows.forEach((row) => {
          if (!isMissing(row[groupIndex])) counts.set(row[groupIndex], (counts.get(row[groupIndex]) || 0) + 1);
        });
        const mode = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "未分组";
        rows.forEach((row) => {
          if (isMissing(row[groupIndex])) {
            row[groupIndex] = mode;
            filled += 1;
          }
        });
      }
      audit.push(`缺失值策略“中位数/众数填补”：共填补 ${filled} 个分析变量单元格。`);
    } else {
      audit.push("缺失值策略“保留”：清洗表保留缺失，每项统计按可用成对样本计算。");
    }

    const outlierCells = new Map(numericNames.map((name) => [name, []]));
    const outlierRowIndexes = new Set();
    if (outlierMode !== "keep") {
      numericIndexes.forEach((columnIndex, numericOffset) => {
        const name = headers[columnIndex];
        const values = rows.map((row) => row[columnIndex]).filter(Number.isFinite);
        if (values.length < 4) return;
        const q1 = quantile(values, 0.25);
        const q3 = quantile(values, 0.75);
        const iqr = q3 - q1;
        if (!(iqr > 0)) return;
        const low = q1 - 1.5 * iqr;
        const high = q3 + 1.5 * iqr;
        rows.forEach((row, index) => {
          const value = row[columnIndex];
          if (Number.isFinite(value) && (value < low || value > high)) {
            outlierCells.get(name).push(sourceRows[index]);
            outlierRowIndexes.add(index);
          }
        });
        if (outlierCells.get(name).length) {
          audit.push(`${name} 按 1.5×IQR 检出 ${outlierCells.get(name).length} 个离群值（Q1=${formatNumber(q1)}，Q3=${formatNumber(q3)}）。`);
        }
      });
      if (!outlierRowIndexes.size) audit.push("按 1.5×IQR 规则未检出数值离群值。");
    } else {
      audit.push("未执行 IQR 离群值检查。");
    }

    if (outlierMode === "remove" && outlierRowIndexes.size) {
      const keep = rows.map((_, index) => index).filter((index) => !outlierRowIndexes.has(index));
      rows = keep.map((index) => rows[index]);
      sourceRows = keep.map((index) => sourceRows[index]);
      audit.push(`离群值策略“移除”：删除涉及离群值的 ${outlierRowIndexes.size} 行，保留 ${rows.length} 行。`);
    } else if (outlierMode === "flag" && outlierRowIndexes.size) {
      const flagName = "quality_flag_IQR";
      headers.push(flagName);
      rows.forEach((row, index) => {
        row.push(outlierRowIndexes.has(index) ? "IQR离群" : "");
      });
      audit.push(`离群值策略“标记但保留”：标记 ${outlierRowIndexes.size} 行，新增 ${flagName} 列。`);
    }

    if (!rows.length) {
      notify("清洗后没有剩余数据，请调整预处理规则");
      return null;
    }

    const numericIndices = numericNames.map((name) => headers.indexOf(name)).filter((index) => index >= 0);
    const categoricalNames = headers.filter((name) => !numericNames.includes(name));
    const clean = {
      headers,
      rows,
      sourceRows,
      numericNames,
      numericIndices,
      categoricalNames,
      idName,
      groupName,
      isDemo: STATE.isDemo,
      originalCount: dataset.rows.length,
      audit,
      stats: [],
      hash: ""
    };
    clean.stats = numericNames.map((name) => numericStats(clean, name));
    clean.hash = fnvHash(rowsToCsv(headers, rows));
    STATE.clean = clean;
    STATE.findings = [];
    STATE.analysisRunAt = "";

    renderAudit(clean);
    renderStats(clean);
    populateAnalysisControls(clean);
    renderChart();
    el.exportCleanButton.disabled = false;
    el.renderChartButton.disabled = false;
    el.analyzeButton.disabled = false;
    el.exportReportButton.disabled = true;
    el.copySummaryButton.disabled = true;
    el.reportMeta.innerHTML = `<span>数据指纹 ${clean.hash} · 清洗后 ${clean.rows.length} 行 · 等待生成研究结论</span>`;
    notify(`预处理完成：保留 ${clean.rows.length} 行，识别 ${numericNames.length} 个数值变量`);
    return clean;
  }

  function numericStats(clean, name) {
    const index = clean.headers.indexOf(name);
    const all = clean.rows.map((row) => row[index]);
    const values = all.filter(Number.isFinite);
    const mean = average(values);
    const sd = sampleSd(values);
    const q1 = quantile(values, 0.25);
    const q3 = quantile(values, 0.75);
    return {
      name,
      n: values.length,
      missing: all.length - values.length,
      mean,
      sd,
      cv: Number.isFinite(sd) && mean !== 0 ? sd / Math.abs(mean) * 100 : NaN,
      median: quantile(values, 0.5),
      q1,
      q3,
      iqr: q3 - q1,
      min: values.length ? Math.min(...values) : NaN,
      max: values.length ? Math.max(...values) : NaN
    };
  }

  function renderAudit(clean) {
    el.auditList.replaceChildren();
    clean.audit.forEach((line) => {
      const item = document.createElement("li");
      item.textContent = line;
      el.auditList.appendChild(item);
    });
    el.audit.hidden = false;
  }

  function renderStats(clean) {
    const columns = ["样本量 n", "缺失", "均值", "样本 SD", "CV%", "中位数", "Q1", "Q3", "IQR", "最小值", "最大值"];
    const properties = ["n", "missing", "mean", "sd", "cv", "median", "q1", "q3", "iqr", "min", "max"];
    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    ["数值变量", ...columns].forEach((label) => {
      const th = document.createElement("th");
      th.textContent = label;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    const tbody = document.createElement("tbody");
    clean.stats.forEach((stat) => {
      const row = document.createElement("tr");
      const nameCell = document.createElement("td");
      nameCell.textContent = stat.name;
      nameCell.title = stat.name;
      row.appendChild(nameCell);
      properties.forEach((property) => {
        const cell = document.createElement("td");
        cell.textContent = property === "n" || property === "missing"
          ? String(stat[property])
          : formatNumber(stat[property], property === "cv" ? 1 : 3);
        row.appendChild(cell);
      });
      tbody.appendChild(row);
    });
    el.statsTable.replaceChildren(thead, tbody);
    el.statsEmpty.hidden = true;
    el.statsWrap.hidden = false;
  }

  function fillSelect(select, options, preferred = "") {
    select.innerHTML = "";
    let preferredFound = false;
    options.forEach((option) => {
      const item = document.createElement("option");
      if (typeof option === "string") {
        item.value = option;
        item.textContent = option;
      } else {
        item.value = option.value;
        item.textContent = option.label;
      }
      if (preferred && item.value === preferred) {
        item.selected = true;
        preferredFound = true;
      }
      select.appendChild(item);
    });
    if (preferredFound) select.value = preferred;
  }

  function findPreferred(names, patterns, fallback) {
    for (const pattern of patterns) {
      const found = names.find((name) => pattern.test(name));
      if (found) return found;
    }
    return fallback || "";
  }

  function populateAnalysisControls(clean) {
    const numeric = clean.numericNames;
    const categorical = clean.categoricalNames.filter((name) => !/quality_flag/i.test(name));
    const preferredY = findPreferred(numeric, [/yield.*hm/i, /产量|yield/i, /角果|silique|pod/i], numeric[numeric.length - 1]);
    const preferredX = findPreferred(numeric.filter((name) => name !== preferredY), [/silique|角果/i, /height|株高/i], numeric.find((name) => name !== preferredY) || preferredY);
    const preferredGroup = categorical.includes(clean.groupName)
      ? clean.groupName
      : findPreferred(categorical, [/treatment|处理|group|组/i, /variety|品种/i], categorical[0]);

    fillSelect(el.analysisY, numeric, preferredY);
    fillSelect(el.analysisX, numeric, preferredX);
    fillSelect(el.analysisGroup, [{ value: "", label: "不设分组" }, ...categorical.map((name) => ({ value: name, label: name }))], preferredGroup || "");
    populateChartSelectors();
  }

  function populateChartSelectors() {
    if (!STATE.clean) return;
    const clean = STATE.clean;
    const type = el.chartType.value;
    const currentY = el.chartY.value || findPreferred(clean.numericNames, [/yield|产量/i, /silique|角果/i], clean.numericNames[0]);
    const categorical = clean.categoricalNames.filter((name) => !/quality_flag/i.test(name));
    const preferredGroup = categorical.includes(clean.groupName)
      ? clean.groupName
      : findPreferred(categorical, [/treatment|group|处理|组别/i, /variety|品种/i], "");

    const previousY = currentY;
    fillSelect(el.chartY, clean.numericNames, previousY);
    if (type === "scatter") {
      const preferredX = findPreferred(clean.numericNames.filter((name) => name !== el.chartY.value), [/height|株高/i, /density|密度/i], clean.numericNames.find((name) => name !== el.chartY.value) || clean.numericNames[0]);
      fillSelect(el.chartX, clean.numericNames, el.chartX.value || preferredX);
      fillSelect(el.chartGroup, [{ value: "", label: "不分组" }, ...categorical.map((name) => ({ value: name, label: name }))], el.chartGroup.value || preferredGroup);
      el.chartX.disabled = false;
      el.chartGroup.disabled = false;
    } else if (type === "histogram") {
      fillSelect(el.chartX, [{ value: "", label: "直方图无需 X 变量" }], "");
      fillSelect(el.chartGroup, [{ value: "", label: "直方图不使用分组" }], "");
      el.chartX.disabled = true;
      el.chartGroup.disabled = true;
    } else {
      fillSelect(el.chartX, categorical.length ? categorical : [{ value: "", label: "没有分类变量" }], el.chartX.value || preferredGroup);
      fillSelect(el.chartGroup, [{ value: "", label: "按 X 变量分别着色" }, ...categorical.filter((name) => name !== el.chartX.value).map((name) => ({ value: name, label: name }))], "");
      el.chartX.disabled = !categorical.length;
      el.chartGroup.disabled = true;
    }
  }

  function svgElement(name, attributes = {}, text = "") {
    const node = document.createElementNS(SVG_NS, name);
    Object.entries(attributes).forEach(([key, value]) => {
      if (value !== null && value !== undefined) node.setAttribute(key, String(value));
    });
    if (text !== "") node.textContent = text;
    return node;
  }

  function niceStep(span, targetTicks = 5) {
    const raw = span / Math.max(1, targetTicks);
    const power = 10 ** Math.floor(Math.log10(raw || 1));
    const fraction = raw / power;
    const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
    return nice * power;
  }

  function buildTicks(min, max, target = 5) {
    if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
    let low = min;
    let high = max;
    if (low === high) {
      const pad = Math.abs(low) * 0.1 || 1;
      low -= pad;
      high += pad;
    }
    const step = niceStep(high - low, target);
    const start = Math.floor(low / step) * step;
    const end = Math.ceil(high / step) * step;
    const ticks = [];
    const count = Math.max(1, Math.round((end - start) / step));
    for (let index = 0; index <= count; index += 1) {
      const value = start + index * step;
      ticks.push(Math.abs(value) < step * 1e-9 ? 0 : Number(value.toPrecision(10)));
    }
    return ticks;
  }

  function linearScale(domainMin, domainMax, rangeMin, rangeMax) {
    let min = domainMin;
    let max = domainMax;
    if (min === max) {
      const pad = Math.abs(min) * 0.1 || 1;
      min -= pad;
      max += pad;
    }
    return (value) => rangeMin + (value - min) / (max - min) * (rangeMax - rangeMin);
  }

  function computeGrouped(clean, valueName, groupName) {
    const valueIndex = clean.headers.indexOf(valueName);
    const groupIndex = clean.headers.indexOf(groupName);
    const groups = new Map();
    clean.rows.forEach((row) => {
      const value = row[valueIndex];
      const key = isMissing(row[groupIndex]) ? "未分组" : String(row[groupIndex]);
      if (!Number.isFinite(value)) return;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(value);
    });
    return [...groups.entries()].map(([name, values]) => ({
      name,
      values,
      n: values.length,
      mean: average(values),
      sd: sampleSd(values),
      median: quantile(values, 0.5),
      q1: quantile(values, 0.25),
      q3: quantile(values, 0.75)
    }));
  }

  function chartBase(title, subtitle) {
    const svg = svgElement("svg", {
      xmlns: SVG_NS,
      viewBox: "0 0 900 440",
      role: "img",
      "aria-label": title
    });
    const style = svgElement("style", {}, `
      text { font-family: "Microsoft YaHei", "Noto Sans CJK SC", sans-serif; fill: #203026; }
      .axis { stroke: #9aa79d; stroke-width: 1; }
      .grid { stroke: #dfe4dc; stroke-width: 1; }
      .tick-label { font-size: 11px; fill: #526055; }
      .axis-title { font-size: 12px; font-weight: 700; fill: #315c45; }
      .chart-title { font-size: 18px; font-family: "STZhongsong", "Songti SC", serif; font-weight: 700; }
      .chart-subtitle { font-size: 11px; fill: #526055; }
    `);
    svg.append(
      style,
      svgElement("rect", { x: 0, y: 0, width: 900, height: 440, rx: 16, fill: "#fffdf7" }),
      svgElement("text", { x: 32, y: 32, class: "chart-title" }, title),
      svgElement("text", { x: 32, y: 52, class: "chart-subtitle" }, subtitle)
    );
    return svg;
  }

  function drawNumericAxes(svg, plot, xMin, xMax, yMin, yMax, xLabel, yLabel) {
    const xTicks = buildTicks(xMin, xMax, 6);
    const yTicks = buildTicks(yMin, yMax, 5);
    const xDomainMin = Math.min(xMin, xTicks[0]);
    const xDomainMax = Math.max(xMax, xTicks[xTicks.length - 1]);
    const yDomainMin = Math.min(yMin, yTicks[0]);
    const yDomainMax = Math.max(yMax, yTicks[yTicks.length - 1]);
    const sx = linearScale(xDomainMin, xDomainMax, plot.left, plot.right);
    const sy = linearScale(yDomainMin, yDomainMax, plot.bottom, plot.top);

    yTicks.forEach((tick) => {
      const y = sy(tick);
      svg.append(
        svgElement("line", { x1: plot.left, y1: y, x2: plot.right, y2: y, class: "grid" }),
        svgElement("text", { x: plot.left - 9, y: y + 4, "text-anchor": "end", class: "tick-label" }, formatNumber(tick, 2))
      );
    });
    xTicks.forEach((tick) => {
      const x = sx(tick);
      svg.append(
        svgElement("line", { x1: x, y1: plot.bottom, x2: x, y2: plot.bottom + 5, class: "axis" }),
        svgElement("text", { x, y: plot.bottom + 20, "text-anchor": "middle", class: "tick-label" }, formatNumber(tick, 2))
      );
    });
    svg.append(
      svgElement("line", { x1: plot.left, y1: plot.bottom, x2: plot.right, y2: plot.bottom, class: "axis" }),
      svgElement("line", { x1: plot.left, y1: plot.top, x2: plot.left, y2: plot.bottom, class: "axis" }),
      svgElement("text", { x: (plot.left + plot.right) / 2, y: 426, "text-anchor": "middle", class: "axis-title" }, xLabel),
      svgElement("text", { x: 15, y: (plot.top + plot.bottom) / 2, transform: `rotate(-90 15 ${(plot.top + plot.bottom) / 2})`, "text-anchor": "middle", class: "axis-title" }, yLabel)
    );
    return { sx, sy };
  }

  function renderChart() {
    if (!STATE.clean) return;
    const clean = STATE.clean;
    const type = el.chartType.value;
    const yName = el.chartY.value;
    const yIndex = clean.headers.indexOf(yName);
    const yValues = clean.rows.map((row) => row[yIndex]).filter(Number.isFinite);
    if (!yName || yValues.length < 2) {
      el.chartStage.innerHTML = '<div class="research-chart-empty">当前变量缺少足够的数值，无法绘图。</div>';
      return;
    }
    let svg;
    if (type === "histogram") svg = renderHistogram(clean, yName, yValues);
    else if (type === "box") svg = renderBoxChart(clean, yName);
    else if (type === "scatter") svg = renderScatterChart(clean, yName);
    else svg = renderBarChart(clean, yName);
    if (!svg) return;
    el.chartStage.replaceChildren(svg);
    STATE.chartSvg = new XMLSerializer().serializeToString(svg);
    el.exportChartButton.disabled = false;
  }

  function syntheticSuffix() {
    return STATE.clean?.isDemo ? " · 合成演示数据" : "";
  }

  function renderHistogram(clean, yName, values) {
    const svg = chartBase(`${yName} 的分布`, `n=${values.length} · 直方图${syntheticSuffix()}`);
    const plot = { left: 72, right: 872, top: 75, bottom: 382 };
    const min = Math.min(...values);
    const max = Math.max(...values);
    const binCount = Math.round(clamp(Math.sqrt(values.length) + 1, 5, 12));
    const span = max === min ? Math.abs(max) * 0.1 || 1 : max - min;
    const binWidth = span / binCount;
    const bins = Array.from({ length: binCount }, (_, index) => ({
      start: min + index * binWidth,
      end: min + (index + 1) * binWidth,
      count: 0
    }));
    values.forEach((value) => {
      const index = Math.min(binCount - 1, Math.floor((value - min) / binWidth));
      bins[Math.max(0, index)].count += 1;
    });
    const maxCount = Math.max(...bins.map((bin) => bin.count), 1);
    bins.forEach((bin, index) => {
      const x = plot.left + index / binCount * (plot.right - plot.left) + 1;
      const width = (plot.right - plot.left) / binCount - 2;
      const height = bin.count / maxCount * (plot.bottom - plot.top);
      const y = plot.bottom - height;
      svg.append(
        svgElement("rect", { x, y, width, height, rx: 4, fill: COLORS[index % COLORS.length], opacity: 0.82 }),
        svgElement("text", { x: x + width / 2, y: y - 5, "text-anchor": "middle", class: "tick-label" }, String(bin.count))
      );
    });
    const xTicks = bins.map((bin) => bin.start).concat(bins[bins.length - 1].end);
    const step = span / binCount;
    const yTicks = buildTicks(0, maxCount, 5);
    const yDomainMax = Math.max(maxCount, yTicks[yTicks.length - 1]);
    const sy = linearScale(0, yDomainMax, plot.bottom, plot.top);
    yTicks.forEach((tick) => {
      const y = sy(tick);
      svg.append(
        svgElement("line", { x1: plot.left, y1: y, x2: plot.right, y2: y, class: "grid" }),
        svgElement("text", { x: plot.left - 9, y: y + 4, "text-anchor": "end", class: "tick-label" }, formatNumber(tick, 0))
      );
    });
    xTicks.forEach((tick, index) => {
      const x = plot.left + index / binCount * (plot.right - plot.left);
      svg.append(
        svgElement("line", { x1: x, y1: plot.bottom, x2: x, y2: plot.bottom + 5, class: "axis" }),
        svgElement("text", { x, y: plot.bottom + 20, "text-anchor": "middle", class: "tick-label" }, formatNumber(tick, 2))
      );
    });
    svg.append(
      svgElement("line", { x1: plot.left, y1: plot.bottom, x2: plot.right, y2: plot.bottom, class: "axis" }),
      svgElement("line", { x1: plot.left, y1: plot.top, x2: plot.left, y2: plot.bottom, class: "axis" }),
      svgElement("text", { x: (plot.left + plot.right) / 2, y: 426, "text-anchor": "middle", class: "axis-title" }, yName),
      svgElement("text", { x: 16, y: (plot.top + plot.bottom) / 2, transform: `rotate(-90 16 ${(plot.top + plot.bottom) / 2})`, "text-anchor": "middle", class: "axis-title" }, "频数（行）")
    );
    return svg;
  }

  function renderBoxChart(clean, yName) {
    const groupName = el.chartX.value;
    if (!groupName || !clean.headers.includes(groupName)) {
      el.chartStage.innerHTML = '<div class="research-chart-empty">箱线图需要选择一个分类变量作为 X。</div>';
      return null;
    }
    let groups = computeGrouped(clean, yName, groupName).sort((a, b) => b.n - a.n);
    const limited = groups.length > 10;
    if (limited) groups = groups.slice(0, 10);
    const svg = chartBase(`${groupName} 各组的 ${yName}`, `${groups.length} 组 · 箱体为 Q1–Q3，须为 1.5×IQR 范围${limited ? " · 仅显示样本量最大的 10 组" : ""}${syntheticSuffix()}`);
    const plot = { left: 72, right: 870, top: 78, bottom: 380 };
    const all = groups.flatMap((group) => group.values);
    const min = Math.min(...all);
    const max = Math.max(...all);
    const ticks = buildTicks(min, max, 5);
    const domainMin = Math.min(min, ticks[0]);
    const domainMax = Math.max(max, ticks[ticks.length - 1]);
    const sy = linearScale(domainMin, domainMax, plot.bottom, plot.top);
    ticks.forEach((tick) => {
      const y = sy(tick);
      svg.append(
        svgElement("line", { x1: plot.left, y1: y, x2: plot.right, y2: y, class: "grid" }),
        svgElement("text", { x: plot.left - 9, y: y + 4, "text-anchor": "end", class: "tick-label" }, formatNumber(tick, 2))
      );
    });
    const band = (plot.right - plot.left) / groups.length;
    groups.forEach((group, index) => {
      const center = plot.left + band * (index + 0.5);
      const width = Math.min(64, band * 0.56);
      const iqr = group.q3 - group.q1;
      const lowFence = group.q1 - 1.5 * iqr;
      const highFence = group.q3 + 1.5 * iqr;
      const inliers = group.values.filter((value) => value >= lowFence && value <= highFence);
      const lowWhisker = inliers.length ? Math.min(...inliers) : group.q1;
      const highWhisker = inliers.length ? Math.max(...inliers) : group.q3;
      const color = COLORS[index % COLORS.length];
      svg.append(
        svgElement("line", { x1: center, y1: sy(lowWhisker), x2: center, y2: sy(highWhisker), stroke: color, "stroke-width": 1.5 }),
        svgElement("line", { x1: center - width * 0.26, y1: sy(lowWhisker), x2: center + width * 0.26, y2: sy(lowWhisker), stroke: color, "stroke-width": 2 }),
        svgElement("line", { x1: center - width * 0.26, y1: sy(highWhisker), x2: center + width * 0.26, y2: sy(highWhisker), stroke: color, "stroke-width": 2 }),
        svgElement("rect", { x: center - width / 2, y: sy(group.q3), width, height: Math.max(2, sy(group.q1) - sy(group.q3)), rx: 3, fill: color, opacity: 0.3, stroke: color, "stroke-width": 1.6 }),
        svgElement("line", { x1: center - width / 2, y1: sy(group.median), x2: center + width / 2, y2: sy(group.median), stroke: color, "stroke-width": 2.4 }),
        svgElement("text", { x: center, y: plot.bottom + 19, "text-anchor": "middle", class: "tick-label" }, truncate(group.name, 12)),
        svgElement("text", { x: center, y: plot.bottom + 33, "text-anchor": "middle", class: "tick-label" }, `n=${group.n}`)
      );
      group.values.forEach((value, valueIndex) => {
        const valueIsOutlier = value < lowFence || value > highFence;
        if (!valueIsOutlier) return;
        const jitter = ((valueIndex % 5) - 2) * 4;
        svg.append(svgElement("circle", { cx: center + jitter, cy: sy(value), r: 3.2, fill: "#fffdf7", stroke: color, "stroke-width": 1.4 }));
      });
    });
    svg.append(
      svgElement("line", { x1: plot.left, y1: plot.bottom, x2: plot.right, y2: plot.bottom, class: "axis" }),
      svgElement("line", { x1: plot.left, y1: plot.top, x2: plot.left, y2: plot.bottom, class: "axis" }),
      svgElement("text", { x: (plot.left + plot.right) / 2, y: 432, "text-anchor": "middle", class: "axis-title" }, groupName),
      svgElement("text", { x: 16, y: (plot.top + plot.bottom) / 2, transform: `rotate(-90 16 ${(plot.top + plot.bottom) / 2})`, "text-anchor": "middle", class: "axis-title" }, yName)
    );
    return svg;
  }

  function pairedNumeric(clean, xName, yName) {
    const xIndex = clean.headers.indexOf(xName);
    const yIndex = clean.headers.indexOf(yName);
    const pairs = [];
    clean.rows.forEach((row) => {
      if (Number.isFinite(row[xIndex]) && Number.isFinite(row[yIndex])) pairs.push({ x: row[xIndex], y: row[yIndex] });
    });
    return pairs;
  }

  function renderScatterChart(clean, yName) {
    const xName = el.chartX.value;
    if (!xName || !clean.numericNames.includes(xName)) {
      el.chartStage.innerHTML = '<div class="research-chart-empty">散点图需要在“变量 X / 分组”中选择一个数值变量。</div>';
      return null;
    }
    const groupName = el.chartGroup.value;
    const xIndex = clean.headers.indexOf(xName);
    const yIndex = clean.headers.indexOf(yName);
    const groupIndex = groupName ? clean.headers.indexOf(groupName) : -1;
    const points = [];
    clean.rows.forEach((row, rowIndex) => {
      if (Number.isFinite(row[xIndex]) && Number.isFinite(row[yIndex])) {
        points.push({
          x: row[xIndex],
          y: row[yIndex],
          group: groupIndex >= 0 ? (isMissing(row[groupIndex]) ? "未分组" : String(row[groupIndex])) : "全部样本",
          index: rowIndex
        });
      }
    });
    if (points.length < 2) {
      el.chartStage.innerHTML = '<div class="research-chart-empty">成对有效样本不足，无法绘制散点图。</div>';
      return null;
    }
    const groups = groupName ? [...new Set(points.map((point) => point.group))].slice(0, 8) : ["全部样本"];
    const svg = chartBase(`${xName} 与 ${yName}`, `n=${points.length} · 实线为单变量 OLS 趋势${groupName ? ` · 按 ${groupName} 着色` : ""}${syntheticSuffix()}`);
    const plot = { left: 72, right: 872, top: 76, bottom: 378 };
    const xValues = points.map((point) => point.x);
    const yValues = points.map((point) => point.y);
    const { sx, sy } = drawNumericAxes(
      svg,
      plot,
      Math.min(...xValues),
      Math.max(...xValues),
      Math.min(...yValues),
      Math.max(...yValues),
      xName,
      yName
    );
    const model = ordinaryLeastSquares(points.map((point) => point.x), points.map((point) => point.y));
    if (model.valid) {
      const x1 = Math.min(...xValues);
      const x2 = Math.max(...xValues);
      svg.append(svgElement("line", {
        x1: sx(x1),
        y1: sy(model.intercept + model.slope * x1),
        x2: sx(x2),
        y2: sy(model.intercept + model.slope * x2),
        stroke: "#b8704f",
        "stroke-width": 2,
        "stroke-dasharray": "7 5"
      }));
    }
    points.forEach((point) => {
      const groupPosition = groups.indexOf(point.group);
      const color = COLORS[Math.max(0, groupPosition) % COLORS.length];
      svg.append(svgElement("circle", {
        cx: sx(point.x),
        cy: sy(point.y),
        r: 4.2,
        fill: color,
        opacity: 0.78,
        stroke: "#fffdf7",
        "stroke-width": 1
      }));
    });
    if (groupName && groups.length > 1) {
      groups.forEach((group, index) => {
        const x = plot.left + index * 125;
        svg.append(
          svgElement("circle", { cx: x + 5, cy: 66, r: 4, fill: COLORS[index % COLORS.length] }),
          svgElement("text", { x: x + 14, y: 70, class: "tick-label" }, truncate(group, 14))
        );
      });
    }
    return svg;
  }

  function renderBarChart(clean, yName) {
    const groupName = el.chartX.value;
    if (!groupName || !clean.headers.includes(groupName)) {
      el.chartStage.innerHTML = '<div class="research-chart-empty">均值柱状图需要选择一个分类变量作为 X。</div>';
      return null;
    }
    let groups = computeGrouped(clean, yName, groupName);
    const limited = groups.length > 12;
    if (limited) groups = groups.sort((a, b) => b.n - a.n).slice(0, 12);
    else groups.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
    const svg = chartBase(`${groupName} 各组的 ${yName} 均值`, `柱高为均值，误差线为样本标准差${limited ? " · 仅显示样本量最大的 12 组" : ""}${syntheticSuffix()}`);
    const plot = { left: 72, right: 870, top: 78, bottom: 380 };
    const highs = groups.map((group) => group.mean + (Number.isFinite(group.sd) ? group.sd : 0));
    const lows = groups.map((group) => group.mean - (Number.isFinite(group.sd) ? group.sd : 0));
    const min = Math.min(0, ...lows);
    const max = Math.max(0, ...highs);
    const ticks = buildTicks(min, max, 5);
    const domainMin = Math.min(min, ticks[0]);
    const domainMax = Math.max(max, ticks[ticks.length - 1]);
    const sy = linearScale(domainMin, domainMax, plot.bottom, plot.top);
    ticks.forEach((tick) => {
      const y = sy(tick);
      svg.append(
        svgElement("line", { x1: plot.left, y1: y, x2: plot.right, y2: y, class: "grid" }),
        svgElement("text", { x: plot.left - 9, y: y + 4, "text-anchor": "end", class: "tick-label" }, formatNumber(tick, 2))
      );
    });
    const band = (plot.right - plot.left) / Math.max(1, groups.length);
    const zeroY = sy(0);
    groups.forEach((group, index) => {
      const center = plot.left + band * (index + 0.5);
      const width = Math.min(60, band * 0.56);
      const y = sy(group.mean);
      const color = COLORS[index % COLORS.length];
      const top = Math.min(y, zeroY);
      const height = Math.max(1, Math.abs(zeroY - y));
      svg.append(
        svgElement("rect", { x: center - width / 2, y: top, width, height, rx: 4, fill: color, opacity: 0.76 }),
        svgElement("text", { x: center, y: plot.bottom + 19, "text-anchor": "middle", class: "tick-label" }, truncate(group.name, 12)),
        svgElement("text", { x: center, y: plot.bottom + 33, "text-anchor": "middle", class: "tick-label" }, `n=${group.n}`)
      );
      if (Number.isFinite(group.sd)) {
        const sdTop = sy(group.mean + group.sd);
        const sdBottom = sy(group.mean - group.sd);
        svg.append(
          svgElement("line", { x1: center, y1: sdTop, x2: center, y2: sdBottom, stroke: "#203026", "stroke-width": 1.4 }),
          svgElement("line", { x1: center - 6, y1: sdTop, x2: center + 6, y2: sdTop, stroke: "#203026", "stroke-width": 1.4 }),
          svgElement("line", { x1: center - 6, y1: sdBottom, x2: center + 6, y2: sdBottom, stroke: "#203026", "stroke-width": 1.4 })
        );
      }
    });
    svg.append(
      svgElement("line", { x1: plot.left, y1: plot.bottom, x2: plot.right, y2: plot.bottom, class: "axis" }),
      svgElement("line", { x1: plot.left, y1: plot.top, x2: plot.left, y2: plot.bottom, class: "axis" }),
      svgElement("text", { x: (plot.left + plot.right) / 2, y: 432, "text-anchor": "middle", class: "axis-title" }, groupName),
      svgElement("text", { x: 16, y: (plot.top + plot.bottom) / 2, transform: `rotate(-90 16 ${(plot.top + plot.bottom) / 2})`, "text-anchor": "middle", class: "axis-title" }, `均值 ± SD（${yName}）`)
    );
    return svg;
  }

  function logGamma(value) {
    const coefficients = [
      76.18009172947146,
      -86.50532032941677,
      24.01409824083091,
      -1.231739572450155,
      0.1208650973866179e-2,
      -0.5395239384953e-5
    ];
    let x = value;
    let y = value;
    let temp = x + 5.5;
    temp -= (x + 0.5) * Math.log(temp);
    let series = 1.000000000190015;
    coefficients.forEach((coefficient) => {
      y += 1;
      series += coefficient / y;
    });
    return -temp + Math.log(2.5066282746310005 * series / x);
  }

  function betaContinuedFraction(a, b, x) {
    const maxIterations = 200;
    const epsilon = 3e-12;
    const tiny = 1e-300;
    const qab = a + b;
    const qap = a + 1;
    const qam = a - 1;
    let c = 1;
    let d = 1 - qab * x / qap;
    if (Math.abs(d) < tiny) d = tiny;
    d = 1 / d;
    let h = d;
    for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
      const m = iteration;
      const m2 = 2 * m;
      let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d;
      if (Math.abs(d) < tiny) d = tiny;
      c = 1 + aa / c;
      if (Math.abs(c) < tiny) c = tiny;
      d = 1 / d;
      h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d;
      if (Math.abs(d) < tiny) d = tiny;
      c = 1 + aa / c;
      if (Math.abs(c) < tiny) c = tiny;
      d = 1 / d;
      const delta = d * c;
      h *= delta;
      if (Math.abs(delta - 1) < epsilon) break;
    }
    return h;
  }

  function regularizedBeta(x, a, b) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const logTerm = logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x);
    const beta = Math.exp(logTerm);
    if (x < (a + 1) / (a + b + 2)) return beta * betaContinuedFraction(a, b, x) / a;
    return 1 - beta * betaContinuedFraction(b, a, 1 - x) / b;
  }

  function studentTwoSidedP(statistic, degreesOfFreedom) {
    if (!Number.isFinite(statistic) || !(degreesOfFreedom > 0)) return NaN;
    const x = degreesOfFreedom / (degreesOfFreedom + statistic * statistic);
    return clamp(regularizedBeta(x, degreesOfFreedom / 2, 0.5), 0, 1);
  }

  function fRightTailP(statistic, df1, df2) {
    if (!Number.isFinite(statistic) || statistic < 0 || !(df1 > 0) || !(df2 > 0)) return NaN;
    const x = df2 / (df2 + df1 * statistic);
    return clamp(regularizedBeta(x, df2 / 2, df1 / 2), 0, 1);
  }

  function tCritical95(degreesOfFreedom) {
    let low = 0;
    let high = 60;
    for (let iteration = 0; iteration < 60; iteration += 1) {
      const middle = (low + high) / 2;
      if (studentTwoSidedP(middle, degreesOfFreedom) > 0.05) low = middle;
      else high = middle;
    }
    return (low + high) / 2;
  }

  function pearson(xValues, yValues) {
    if (xValues.length !== yValues.length || xValues.length < 3) {
      return { valid: false, reason: "成对有效样本少于 3 个" };
    }
    const n = xValues.length;
    const meanX = average(xValues);
    const meanY = average(yValues);
    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    for (let index = 0; index < n; index += 1) {
      const dx = xValues[index] - meanX;
      const dy = yValues[index] - meanY;
      sxx += dx * dx;
      syy += dy * dy;
      sxy += dx * dy;
    }
    if (!(sxx > 0) || !(syy > 0)) return { valid: false, reason: "至少一个变量没有变异" };
    const r = clamp(sxy / Math.sqrt(sxx * syy), -1, 1);
    const df = n - 2;
    const p = Math.abs(r) >= 1 - 1e-15
      ? 0
      : studentTwoSidedP(r * Math.sqrt(df / Math.max(1e-300, 1 - r * r)), df);
    return { valid: true, n, r, r2: r * r, p, df };
  }

  function ordinaryLeastSquares(xValues, yValues) {
    if (xValues.length !== yValues.length || xValues.length < 3) {
      return { valid: false, reason: "成对有效样本少于 3 个" };
    }
    const n = xValues.length;
    const meanX = average(xValues);
    const meanY = average(yValues);
    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    for (let index = 0; index < n; index += 1) {
      const dx = xValues[index] - meanX;
      const dy = yValues[index] - meanY;
      sxx += dx * dx;
      syy += dy * dy;
      sxy += dx * dy;
    }
    if (!(sxx > 0) || !(syy > 0)) return { valid: false, reason: "至少一个变量没有变异" };
    const slope = sxy / sxx;
    const intercept = meanY - slope * meanX;
    let sse = 0;
    for (let index = 0; index < n; index += 1) {
      const residual = yValues[index] - (intercept + slope * xValues[index]);
      sse += residual * residual;
    }
    const df = n - 2;
    const mse = sse / df;
    const residualSe = Math.sqrt(Math.max(0, mse));
    const slopeSe = Math.sqrt(Math.max(0, mse / sxx));
    const t = slopeSe > 0 ? slope / slopeSe : (slope === 0 ? 0 : Math.sign(slope) * Infinity);
    const p = Math.abs(slopeSe) < 1e-300 ? (slope === 0 ? 1 : 0) : studentTwoSidedP(t, df);
    const critical = tCritical95(df);
    const r2 = clamp(1 - sse / syy, 0, 1);
    return {
      valid: true,
      n,
      slope,
      intercept,
      sse,
      residualSe,
      slopeSe,
      r2,
      df,
      t,
      p,
      ciLow: slope - critical * slopeSe,
      ciHigh: slope + critical * slopeSe
    };
  }

  function compareGroups(clean, groupName, yName, minGroupSize) {
    let groups = computeGrouped(clean, yName, groupName).filter((group) => group.n >= minGroupSize && Number.isFinite(group.mean));
    groups.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
    if (groups.length < 2) return { valid: false, reason: `至少需要 2 个达到每组 ${minGroupSize} 个有效样本的分组` };
    if (groups.length === 2) {
      const [first, second] = groups;
      const v1 = sampleVariance(first.values);
      const v2 = sampleVariance(second.values);
      const term1 = v1 / first.n;
      const term2 = v2 / second.n;
      const se = Math.sqrt(term1 + term2);
      const difference = first.mean - second.mean;
      if (!(se > 0)) return { valid: false, reason: "两组方差均为 0，Welch t 检验无法定义", groups };
      const t = difference / se;
      const df = (term1 + term2) ** 2 / (term1 ** 2 / (first.n - 1) + term2 ** 2 / (second.n - 1));
      const p = studentTwoSidedP(t, df);
      const critical = tCritical95(df);
      return {
        valid: true,
        type: "welch",
        groups,
        first,
        second,
        difference,
        t,
        df,
        p,
        ciLow: difference - critical * se,
        ciHigh: difference + critical * se
      };
    }
    const allValues = groups.flatMap((group) => group.values);
    const grandMean = average(allValues);
    const ssBetween = groups.reduce((sum, group) => sum + group.n * (group.mean - grandMean) ** 2, 0);
    const ssWithin = groups.reduce((sum, group) => sum + group.values.reduce((inside, value) => inside + (value - group.mean) ** 2, 0), 0);
    const dfBetween = groups.length - 1;
    const dfWithin = allValues.length - groups.length;
    if (!(ssWithin > 0)) return { valid: false, reason: "组内平方和为 0，单因素 ANOVA 无法定义", groups };
    const msBetween = ssBetween / dfBetween;
    const msWithin = ssWithin / dfWithin;
    const f = msBetween / msWithin;
    const p = fRightTailP(f, dfBetween, dfWithin);
    return {
      valid: true,
      type: "anova",
      groups,
      f,
      dfBetween,
      dfWithin,
      p,
      etaSquared: ssBetween / (ssBetween + ssWithin)
    };
  }

  function makeFinding(title, badge, text, caveat = "", status = "neutral") {
    return { title, badge, text, caveat, status };
  }

  function groupFinding(clean, groupName, yName, minGroupSize) {
    const result = compareGroups(clean, groupName, yName, minGroupSize);
    if (!result.valid) return makeFinding("分组差异未执行", "样本不足", `${yName} 在 ${groupName} 上的比较未执行：${result.reason}。`, "分组检验要求观测相互独立，并应结合研究设计判断是否需要进行多重比较校正。", "caution");
    const summaries = result.groups.map((group) => `${group.name}：n=${group.n}，均值 ${formatNumber(group.mean)} ± SD ${formatNumber(group.sd)}`);
    if (result.type === "welch") {
      const significant = result.p < 0.05;
      const high = result.first.mean >= result.second.mean ? result.first : result.second;
      const low = high === result.first ? result.second : result.first;
      return makeFinding(
        significant ? "分组差异具有统计学意义" : "未检出统计学显著的分组差异",
        "Welch t · α=0.05",
        `${yName} 在 ${groupName} 两组间的 Welch 双侧检验结果为 t(${formatNumber(result.df, 2)})=${formatNumber(result.t)}，${formatPClause(result.p)}，均值差（${result.first.name} − ${result.second.name}）=${formatNumber(result.difference)}，均值差 95% CI [${formatNumber(result.ciLow)}, ${formatNumber(result.ciHigh)}]。${significant ? `均值较高的是 ${high.name}（${formatNumber(high.mean)}），较低的是 ${low.name}（${formatNumber(low.mean)}）。` : "在当前样本与检验设定下，没有足够证据判定两组总体均值不同；这不等于证明两组相同。"}分组摘要：${summaries.join("；")}。`,
        "Welch 检验不要求两组方差相等，但默认样本观测相互独立；显著性不等同于因果关系。若进行多指标或多重比较，应报告校正方法。",
        significant ? "positive" : "neutral"
      );
    }
    const significant = result.p < 0.05;
    const ordered = [...result.groups].sort((a, b) => b.mean - a.mean);
    return makeFinding(
      significant ? "组间总体差异具有统计学意义" : "未检出统计学显著的组间总体差异",
      "单因素 ANOVA · α=0.05",
      `${yName} 在 ${groupName} 的 ${result.groups.length} 组间进行单因素方差分析：F(${result.dfBetween}, ${result.dfWithin})=${formatNumber(result.f)}，${formatPClause(result.p)}，η²=${formatNumber(result.etaSquared)}。${significant ? `样本均值最高为 ${ordered[0].name}（${formatNumber(ordered[0].mean)}），最低为 ${ordered[ordered.length - 1].name}（${formatNumber(ordered[ordered.length - 1].mean)}）；ANOVA 只说明至少一组总体均值不同，具体哪些组不同仍需预设并校正的事后比较。` : "当前数据不足以支持至少一组总体均值不同；这不等于证明所有组完全相同。"}分组摘要：${summaries.join("；")}。`,
      "ANOVA 默认观测相互独立、组内残差近似正态且方差同质；若不满足，应谨慎解释或考虑稳健/非参数方法及协变量调整。",
      significant ? "positive" : "neutral"
    );
  }

  function correlationFinding(clean, xName, yName) {
    const pairs = pairedNumeric(clean, xName, yName);
    const result = pearson(pairs.map((pair) => pair.x), pairs.map((pair) => pair.y));
    if (!result.valid) return makeFinding("相关分析未执行", "样本不足", `${xName} 与 ${yName} 未计算 Pearson 相关：${result.reason}。`, "请检查缺失值、变量类型和样本量。", "caution");
    const direction = result.r > 0 ? "正" : result.r < 0 ? "负" : "零";
    const significant = result.p < 0.05;
    return makeFinding(
      significant ? `检出显著的${direction}线性相关` : "未检出显著的线性相关",
      "Pearson r · 双侧",
      `${xName} 与 ${yName} 的 Pearson 相关系数 r=${formatNumber(result.r)}（r²=${formatNumber(result.r2)}），成对样本 n=${result.n}，双侧 ${formatPClause(result.p)}。${significant ? `按 α=0.05，当前样本显示两者存在统计学显著的${direction}线性关联。` : "按 α=0.05，当前样本不足以支持两者存在线性相关；该结论不排除非线性关系。"}`,
      "Pearson r 只刻画线性关联，对离群值、测量范围和测量误差敏感；相关不代表因果。",
      significant ? "positive" : "neutral"
    );
  }

  function regressionFinding(clean, xName, yName) {
    const pairs = pairedNumeric(clean, xName, yName);
    const result = ordinaryLeastSquares(pairs.map((pair) => pair.x), pairs.map((pair) => pair.y));
    if (!result.valid) return makeFinding("线性回归未执行", "样本不足", `${yName} 对 ${xName} 的一元线性回归未计算：${result.reason}。`, "请检查缺失值、变异和样本量。", "caution");
    const significant = result.p < 0.05;
    const sign = result.slope >= 0 ? "+" : "−";
    return makeFinding(
      significant ? "线性斜率具有统计学意义" : "线性斜率未达统计学显著",
      "OLS · 斜率 95% CI",
      `一元 OLS 模型为 ${yName} = ${formatNumber(result.intercept)} ${sign} ${formatNumber(Math.abs(result.slope))} × ${xName}；n=${result.n}，R²=${formatNumber(result.r2)}，斜率 95% CI [${formatNumber(result.ciLow)}, ${formatNumber(result.ciHigh)}]，${formatPClause(result.p)}。${significant ? `样本中 ${xName} 每增加 1 个其记录单位，${yName} 的估计平均变化为 ${formatNumber(result.slope)}；这是模型内的平均关联。` : "斜率 95% 置信区间包含 0，当前样本不足以支持该线性斜率不为 0。"}`,
      "该结果仅表示当前观测数据中的线性关联，不自动建立因果关系。科研解释前应检查线性、残差独立性、近似正态性与方差同质性，并控制混杂因素。",
      significant ? "positive" : "neutral"
    );
  }

  function runAnalysis() {
    if (!STATE.clean) {
      notify("请先完成数据预处理");
      return [];
    }
    const clean = STATE.clean;
    const method = el.method.value;
    const yName = el.analysisY.value;
    const xName = el.analysisX.value;
    const groupName = el.analysisGroup.value;
    const minGroupSize = clamp(Number(el.minGroup.value) || 3, 2, 30);
    const findings = [];

    const overview = `清洗后数据包含 ${clean.rows.length} 行（原始 ${clean.originalCount} 行）和 ${clean.numericNames.length} 个数值变量，数据指纹为 ${clean.hash}。${clean.isDemo ? "当前数据明确标记为合成演示，以下结果只演示统计流程，不可作为真实研究证据。" : "以下结论仅适用于当前导入的数据范围和预处理规则。"}`;
    const strongest = [...clean.stats].filter((stat) => Number.isFinite(stat.cv)).sort((a, b) => b.cv - a.cv)[0];
    const overviewText = strongest
      ? `${overview} 在均值不为 0 的数值变量中，${strongest.name} 的变异系数最高（均值 ${formatNumber(strongest.mean)}，样本 SD ${formatNumber(strongest.sd)}，CV=${formatNumber(strongest.cv, 1)}%）。`
      : overview;
    findings.push(makeFinding("数据范围与总体概览", "描述统计", overviewText, "描述统计不涉及显著性判断；请先核对单位、抽样设计与预处理规则。", clean.isDemo ? "caution" : "neutral"));

    if (method === "group" || (method === "auto" && groupName)) {
      if (groupName) findings.push(groupFinding(clean, groupName, yName, minGroupSize));
      else if (method === "group") findings.push(makeFinding("分组分析未执行", "缺少分组", "请在“分组变量”中选择一个分类变量。", "分组变量必须有至少两个满足最小样本数的组。", "caution"));
    }

    if (method === "correlation" || (method === "auto" && xName && xName !== yName)) {
      if (xName && xName !== yName) findings.push(correlationFinding(clean, xName, yName));
      else if (method === "correlation") findings.push(makeFinding("相关分析未执行", "变量相同", "请选择两个不同的数值变量用于 Pearson 相关。", "相关分析至少需要两个不同的数值变量。", "caution"));
    }

    if (method === "regression" || (method === "auto" && xName && xName !== yName)) {
      if (xName && xName !== yName) findings.push(regressionFinding(clean, xName, yName));
      else if (method === "regression") findings.push(makeFinding("回归分析未执行", "变量相同", "请选择不同的结果变量 Y 与解释变量 X。", "一元 OLS 回归要求 X 与 Y 为不同的数值变量。", "caution"));
    }

    if (findings.length === 1) {
      findings.push(makeFinding("未选择可执行的比较", "需要变量", "当前只生成了描述性概览。请选择一个分组变量，或选择不同的 X 与 Y 变量后重新分析。", "网站不会在没有相应变量或数据时生成推测性结论。", "caution"));
    }

    STATE.findings = findings;
    STATE.analysisRunAt = new Date().toLocaleString("zh-CN", { hour12: false });
    renderFindings();
    el.exportReportButton.disabled = false;
    el.copySummaryButton.disabled = false;
    el.reportMeta.innerHTML = `<span>数据指纹 ${clean.hash} · 方法 ${escapeHtml(el.method.options[el.method.selectedIndex].textContent)} · ${clean.rows.length} 行 · ${escapeHtml(STATE.analysisRunAt)}</span>`;
    return findings;
  }

  function renderFindings() {
    el.findings.replaceChildren();
    STATE.findings.forEach((finding) => {
      const article = document.createElement("article");
      article.className = `research-finding${finding.status === "positive" ? " is-positive" : finding.status === "caution" ? " is-caution" : ""}`;
      const head = document.createElement("div");
      head.className = "research-finding-head";
      const title = document.createElement("strong");
      title.textContent = finding.title;
      const badge = document.createElement("span");
      badge.textContent = finding.badge;
      head.append(title, badge);
      const text = document.createElement("p");
      text.textContent = finding.text;
      article.append(head, text);
      if (finding.caveat) {
        const caveat = document.createElement("small");
        caveat.textContent = `边界：${finding.caveat}`;
        article.appendChild(caveat);
      }
      el.findings.appendChild(article);
    });
    el.findingsEmpty.hidden = true;
    el.findings.hidden = false;
  }

  function markdownCell(value) {
    return String(value ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
  }

  function buildReportMarkdown() {
    if (!STATE.clean || !STATE.findings.length) return "";
    const clean = STATE.clean;
    const lines = [
      "# 油菜表型数据探索与统计分析报告",
      "",
      `- 生成时间：${new Date().toLocaleString("zh-CN", { hour12: false })}`,
      `- 数据集：${STATE.dataset?.name || "未命名"}`,
      `- 数据来源标记：${STATE.dataSource}`,
      `- 数据性质：${clean.isDemo ? "合成演示数据（非真实试验，不可作为研究证据）" : "用户导入数据"}`,
      `- 清洗后样本量：${clean.rows.length}（原始 ${clean.originalCount}）`,
      `- 数值变量：${clean.numericNames.join("、")}`,
      `- 数据指纹（FNV-1a 32-bit，清洗后 CSV）：${clean.hash}`,
      ""
    ];
    if (clean.isDemo) {
      lines.push("> **重要说明**：本报告使用网站生成的合成演示数据，仅用于展示软件分析流程，不代表任何真实田间试验结果。", "");
    }
    lines.push("## 1. 预处理审计", "");
    clean.audit.forEach((line, index) => lines.push(`${index + 1}. ${line}`));
    lines.push("", "## 2. 描述统计", "", "| 变量 | n | 缺失 | 均值 | 样本 SD | CV% | 中位数 | Q1 | Q3 | IQR | 最小值 | 最大值 |", "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
    clean.stats.forEach((stat) => {
      lines.push(`| ${markdownCell(stat.name)} | ${stat.n} | ${stat.missing} | ${formatNumber(stat.mean)} | ${formatNumber(stat.sd)} | ${formatNumber(stat.cv, 1)} | ${formatNumber(stat.median)} | ${formatNumber(stat.q1)} | ${formatNumber(stat.q3)} | ${formatNumber(stat.iqr)} | ${formatNumber(stat.min)} | ${formatNumber(stat.max)} |`);
    });
    lines.push("", "## 3. 统计结论", "");
    STATE.findings.forEach((finding, index) => {
      lines.push(`### 3.${index + 1} ${finding.title}（${finding.badge}）`, "", finding.text, "");
      if (finding.caveat) lines.push(`**适用边界**：${finding.caveat}`, "");
    });
    lines.push(
      "## 4. 方法与解释边界",
      "",
      "- 描述统计：均值、样本标准差（n−1）、变异系数、中位数、四分位数与最小值/最大值。",
      "- 两组比较：Welch t 检验与 Welch–Satterthwaite 自由度；三组及以上：单因素方差分析（ANOVA）与 η²。",
      "- 关系分析：Pearson 相关系数；一元普通最小二乘（OLS）回归，斜率置信区间由 t 分布计算。",
      "- p 值按双侧 α=0.05 判断；显著性不等于因果性。观测独立性、抽样代表性、多重比较、模型假设与测量误差都应由研究者结合研究设计复核。",
      ""
    );
    if (el.attachLiterature.checked && STATE.literature.length) {
      lines.push(`## 5. 文献检索题录（查询：${STATE.literatureMeta?.query || "未记录"}）`, "");
      lines.push(`- 检索时间：${STATE.literatureMeta?.searchedAt || "未记录"}`);
      lines.push(`- 数据源：${STATE.literatureMeta?.providerSummary || "OpenAlex / Crossref"}`);
      lines.push("- 以下题录来自当次接口响应；仅作为研究线索，不自动证明本报告的数据结论。", "");
      STATE.literature.slice(0, 10).forEach((paper, index) => {
        const identifier = paper.doi ? `DOI: https://doi.org/${paper.doi}` : `题录: ${paper.url}`;
        lines.push(`${index + 1}. ${paper.authors.join(", ") || "作者信息未提供"} (${paper.year || "年份未提供"}). **${paper.title}**. ${paper.venue || "期刊/来源未提供"}. ${identifier} [${paper.providers.join(" + ")}]`);
      });
      lines.push("");
    }
    return lines.join("\n");
  }

  function exportCleanCsv() {
    if (!STATE.clean) return;
    const blob = new Blob([`\ufeff${rowsToCsv(STATE.clean.headers, STATE.clean.rows)}`], { type: "text/csv;charset=utf-8" });
    const date = new Date().toISOString().slice(0, 10);
    downloadBlob(blob, `油菜表型数据-清洗后-${date}.csv`);
  }

  function exportChartSvg() {
    if (!STATE.chartSvg) return;
    const type = el.chartType.options[el.chartType.selectedIndex].textContent;
    const blob = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${STATE.chartSvg}`], { type: "image/svg+xml;charset=utf-8" });
    downloadBlob(blob, `油菜数据图表-${type}.svg`);
  }

  function exportReport() {
    const markdown = buildReportMarkdown();
    if (!markdown) return;
    const date = new Date().toISOString().slice(0, 10);
    downloadBlob(new Blob([markdown], { type: "text/markdown;charset=utf-8" }), `油菜数据分析报告-${date}.md`);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      let success = false;
      try {
        success = document.execCommand("copy");
      } catch {
        success = false;
      }
      area.remove();
      return success;
    }
  }

  function literatureCitation(paper) {
    const authors = paper.authors.length ? paper.authors.join(", ") : "作者信息未提供";
    const year = paper.year || "年份未提供";
    const venue = paper.venue || "来源未提供";
    const identifier = paper.doi ? `https://doi.org/${paper.doi}` : paper.url;
    return `${authors} (${year}). ${paper.title}. ${venue}. ${identifier}`;
  }

  function formatAuthors(authors) {
    if (!authors.length) return "作者信息未提供";
    if (authors.length <= 4) return authors.join("、");
    return `${authors.slice(0, 4).join("、")} 等 ${authors.length} 位作者`;
  }

  function renderLiteratureResults(results, meta) {
    el.literatureResults.replaceChildren();
    if (!results.length) {
      el.literatureStatus.textContent = "本次接口未返回匹配题录。请调整关键词、起始年份或排序方式后重试。";
      el.literatureStatus.classList.remove("is-error");
      return;
    }
    el.literatureStatus.classList.toggle("is-error", meta.failedProviders.length > 0);
    const summary = `检索“${meta.query}”：OpenAlex ${meta.providerCounts.openalex ?? "未返回"} 条，Crossref ${meta.providerCounts.crossref ?? "未返回"} 条，按 DOI/题名去重后展示 ${results.length} 条。${meta.failedProviders.length ? `未完成的来源：${meta.failedProviders.join("、")}；以下仅展示成功来源的实际题录。` : "所有题录均来自本次接口响应。"}`;
    el.literatureStatus.textContent = summary;

    results.forEach((paper) => {
      const article = document.createElement("article");
      article.className = "literature-result";
      const top = document.createElement("div");
      top.className = "literature-result-top";
      paper.providers.forEach((provider) => {
        const badge = document.createElement("span");
        badge.className = "literature-badge";
        badge.textContent = provider;
        top.appendChild(badge);
      });
      if (paper.openAccess) {
        const oa = document.createElement("span");
        oa.className = "literature-badge is-open";
        oa.textContent = "开放获取";
        top.appendChild(oa);
      }
      const year = document.createElement("span");
      year.className = "literature-result-year";
      year.textContent = paper.year || "年份未提供";
      top.appendChild(year);

      const title = document.createElement("h3");
      const titleLink = document.createElement("a");
      titleLink.href = paper.url;
      titleLink.target = "_blank";
      titleLink.rel = "noopener noreferrer";
      titleLink.textContent = paper.title;
      title.appendChild(titleLink);

      const authors = document.createElement("p");
      authors.className = "literature-authors";
      authors.textContent = formatAuthors(paper.authors);
      const venue = document.createElement("p");
      venue.className = "literature-venue";
      venue.textContent = `${paper.venue || "期刊/来源未提供"} · 被引 ${Number.isFinite(paper.citations) ? paper.citations : "未提供"} 次`;
      const abstract = document.createElement("p");
      abstract.className = "literature-abstract";
      abstract.textContent = paper.abstract
        ? truncate(paper.abstract, 520)
        : "数据库未提供摘要。请点击标题或 DOI 前往原始题录核验研究内容。";

      const footer = document.createElement("div");
      footer.className = "literature-result-footer";
      if (paper.doi) {
        const doi = document.createElement("span");
        doi.textContent = `DOI ${paper.doi}`;
        footer.appendChild(doi);
        const doiLink = document.createElement("a");
        doiLink.href = `https://doi.org/${encodeURI(paper.doi)}`;
        doiLink.target = "_blank";
        doiLink.rel = "noopener noreferrer";
        doiLink.textContent = "核验原文";
        footer.appendChild(doiLink);
      } else {
        const noDoi = document.createElement("span");
        noDoi.textContent = "数据库未提供 DOI";
        footer.appendChild(noDoi);
      }
      const copy = document.createElement("button");
      copy.type = "button";
      copy.className = "literature-copy-button";
      copy.dataset.copyLiterature = paper.key;
      copy.textContent = "复制题录";
      footer.appendChild(copy);

      article.append(top, title, authors, venue, abstract, footer);
      el.literatureResults.appendChild(article);
    });
  }

  function openAlexAbstract(index) {
    if (!index || typeof index !== "object") return "";
    const words = [];
    Object.entries(index).forEach(([word, positions]) => {
      if (!Array.isArray(positions)) return;
      positions.forEach((position) => {
        if (Number.isInteger(position) && position >= 0) words[position] = word;
      });
    });
    return words.filter(Boolean).join(" ");
  }

  function mapOpenAlex(items) {
    return items.map((item, index) => {
      const doi = String(item.doi || "").replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "").toLowerCase();
      const location = item.primary_location || {};
      return {
        key: doi ? `doi:${doi}` : `openalex:${item.id}`,
        title: stripMarkup(item.title || "题名未提供"),
        authors: (item.authorships || []).map((authorship) => authorship.author?.display_name || authorship.raw_author_name).filter(Boolean),
        year: item.publication_year || null,
        venue: location.source?.display_name || "来源未提供",
        citations: Number.isFinite(item.cited_by_count) ? item.cited_by_count : null,
        doi,
        url: doi ? `https://doi.org/${doi}` : location.landing_page_url || item.id,
        openAccess: Boolean(item.open_access?.is_oa),
        abstract: openAlexAbstract(item.abstract_inverted_index),
        providers: ["OpenAlex"],
        bestRank: index + 1
      };
    });
  }

  function mapCrossref(items) {
    return items.map((item, index) => {
      const doi = String(item.DOI || "").toLowerCase();
      const dateParts = item.published?.["date-parts"]?.[0] || item["published-online"]?.["date-parts"]?.[0] || item["published-print"]?.["date-parts"]?.[0] || [];
      const authors = (item.author || []).map((author) => {
        const name = [author.given, author.family].filter(Boolean).join(" ");
        return name || author.name || "";
      }).filter(Boolean);
      return {
        key: doi ? `doi:${doi}` : `crossref:${index}:${stripMarkup(item.title?.[0] || "")}`,
        title: stripMarkup(item.title?.[0] || "题名未提供"),
        authors,
        year: dateParts[0] || null,
        venue: stripMarkup(item["container-title"]?.[0] || "来源未提供"),
        citations: Number.isFinite(item["is-referenced-by-count"]) ? item["is-referenced-by-count"] : null,
        doi,
        url: item.URL || (doi ? `https://doi.org/${doi}` : ""),
        openAccess: false,
        abstract: stripMarkup(item.abstract || ""),
        providers: ["Crossref"],
        bestRank: index + 1
      };
    });
  }

  function mergeLiterature(groups, sortMode) {
    const merged = new Map();
    groups.flat().forEach((paper) => {
      const key = paper.key;
      if (!merged.has(key)) {
        merged.set(key, { ...paper, providers: [...paper.providers], bestRank: paper.bestRank });
        return;
      }
      const current = merged.get(key);
      const preferred = paper.abstract.length > current.abstract.length ? paper : current;
      const secondary = preferred === paper ? current : paper;
      merged.set(key, {
        ...secondary,
        ...preferred,
        key,
        providers: [...new Set([...current.providers, ...paper.providers])],
        bestRank: Math.min(current.bestRank, paper.bestRank),
        citations: Math.max(current.citations ?? -1, paper.citations ?? -1),
        openAccess: current.openAccess || paper.openAccess,
        abstract: preferred.abstract || secondary.abstract
      });
    });
    const results = [...merged.values()];
    if (sortMode === "citations") results.sort((a, b) => (b.citations ?? -1) - (a.citations ?? -1));
    else if (sortMode === "recent") results.sort((a, b) => (b.year || 0) - (a.year || 0));
    else results.sort((a, b) => a.bestRank - b.bestRank || (b.citations ?? -1) - (a.citations ?? -1));
    return results;
  }

  async function fetchJson(url, label) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 18000);
    try {
      const response = await fetch(url, { signal: controller.signal, headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`${label} HTTP ${response.status}`);
      return await response.json();
    } finally {
      window.clearTimeout(timeout);
    }
  }

  async function searchLiterature(query, options = {}) {
    const cleanQuery = String(query || "").trim();
    if (!cleanQuery) throw new Error("请输入检索词");
    const yearFrom = clamp(Number(options.yearFrom ?? el.literatureYearFrom.value) || 1900, 1900, 2100);
    const sort = options.sort || el.literatureSort.value;
    const openAlexSort = sort === "citations" ? "cited_by_count:desc" : sort === "recent" ? "publication_date:desc" : "relevance_score:desc";
    const openAlex = new URL("https://api.openalex.org/works");
    openAlex.searchParams.set("search", cleanQuery);
    openAlex.searchParams.set("per-page", options.perPage || 8);
    openAlex.searchParams.set("sort", openAlexSort);
    openAlex.searchParams.set("filter", `from_publication_date:${yearFrom}-01-01`);
    openAlex.searchParams.set("select", "id,doi,title,publication_year,type,cited_by_count,open_access,primary_location,authorships,abstract_inverted_index");

    const crossref = new URL("https://api.crossref.org/works");
    crossref.searchParams.set("query.bibliographic", cleanQuery);
    crossref.searchParams.set("rows", String(options.perPage || 8));
    crossref.searchParams.set("select", "DOI,title,author,published,published-online,published-print,container-title,URL,is-referenced-by-count,abstract,type");
    crossref.searchParams.set("filter", `from-pub-date:${yearFrom}-01-01`);
    if (sort === "citations") {
      crossref.searchParams.set("sort", "is-referenced-by-count");
      crossref.searchParams.set("order", "desc");
    } else if (sort === "recent") {
      crossref.searchParams.set("sort", "published");
      crossref.searchParams.set("order", "desc");
    }

    el.literatureSearchButton.disabled = true;
    el.literatureSearchButton.textContent = "正在检索…";
    el.literatureStatus.textContent = "正在同时查询 OpenAlex 与 Crossref，请稍候…";
    el.literatureStatus.classList.remove("is-error");
    const failedProviders = [];
    const providerCounts = {};
    const outcomes = await Promise.allSettled([
      fetchJson(openAlex.toString(), "OpenAlex"),
      fetchJson(crossref.toString(), "Crossref")
    ]);
    const mappedGroups = [];
    if (outcomes[0].status === "fulfilled") {
      const mapped = mapOpenAlex(outcomes[0].value.results || []);
      providerCounts.openalex = mapped.length;
      mappedGroups.push(mapped);
    } else {
      failedProviders.push("OpenAlex");
      providerCounts.openalex = null;
    }
    if (outcomes[1].status === "fulfilled") {
      const mapped = mapCrossref(outcomes[1].value.message?.items || []);
      providerCounts.crossref = mapped.length;
      mappedGroups.push(mapped);
    } else {
      failedProviders.push("Crossref");
      providerCounts.crossref = null;
    }
    const results = mergeLiterature(mappedGroups, sort);
    const meta = {
      query: cleanQuery,
      yearFrom,
      sort,
      searchedAt: new Date().toLocaleString("zh-CN", { hour12: false }),
      providerCounts,
      failedProviders,
      providerSummary: Object.entries(providerCounts).map(([name, count]) => `${name}: ${count === null ? "失败" : count}`).join("；")
    };
    STATE.literature = results;
    STATE.literatureMeta = meta;
    renderLiteratureResults(results, meta);
    el.literatureSearchButton.disabled = false;
    el.literatureSearchButton.textContent = "检索文献";
    if (!mappedGroups.length) {
      el.literatureStatus.classList.add("is-error");
      el.literatureStatus.textContent = "OpenAlex 与 Crossref 均未成功返回结果。网站不会用示例或虚构论文冒充检索结果；请检查网络后重试，或直接访问数据库网站。";
    }
    return { results, meta };
  }

  function handleLiteratureSubmit(event) {
    event.preventDefault();
    const query = el.literatureQuery.value.trim();
    if (!query) return;
    searchLiterature(query).catch((error) => {
      el.literatureSearchButton.disabled = false;
      el.literatureSearchButton.textContent = "检索文献";
      el.literatureStatus.classList.add("is-error");
      el.literatureStatus.textContent = `文献检索失败：${error.message || "网络或接口异常"}。未展示任何替代或虚构题录。`;
    });
  }

  function addObservationToDataset(observation) {
    if (!observation) {
      notify("当前没有可送入的图像分析结果");
      return;
    }
    const sourceName = STATE.isDemo ? null : STATE.dataset;
    const headers = Object.keys(observation);
    const row = headers.map((header) => {
      const value = observation[header];
      return value === null || value === undefined ? "" : String(value);
    });
    let dataset;
    if (sourceName) {
      const mergedHeaders = [...sourceName.headers];
      headers.forEach((header) => {
        if (!mergedHeaders.includes(header)) mergedHeaders.push(header);
      });
      const mergedRows = sourceName.rows.map((existing) => mergedHeaders.map((header, index) => {
        const oldIndex = sourceName.headers.indexOf(header);
        return oldIndex >= 0 ? existing[oldIndex] : "";
      }));
      mergedRows.push(mergedHeaders.map((header) => {
        const index = headers.indexOf(header);
        return index >= 0 ? row[index] : "";
      }));
      dataset = {
        headers: mergedHeaders,
        rows: mergedRows,
        name: `图像计数台观测（${mergedRows.length} 行）`,
        delimiter: ",",
        isDemo: false
      };
    } else {
      dataset = {
        headers,
        rows: [row],
        name: `图像计数台观测（${observation.sample_id}）`,
        delimiter: ",",
        isDemo: false
      };
    }
    setDataset(dataset, "浏览器内图像计数台", null);
    $("research").scrollIntoView({ behavior: "smooth", block: "start" });
    notify(STATE.isDemo ? "已载入图像观测；请先运行预处理" : `已送入研究工作台，共 ${dataset.rows.length} 行`);
  }

  function clearDataset() {
    STATE.dataset = null;
    STATE.dataSource = "未载入";
    STATE.isDemo = false;
    STATE.numericDefaults = [];
    resetResultsForNewData();
    el.empty.hidden = false;
    el.datasetContent.hidden = true;
    el.notice.hidden = true;
    el.fileInput.value = "";
    el.pasteInput.value = "";
  }

  function downloadTemplate() {
    const headers = buildDemoDataset().headers;
    const csv = `${headers.map(csvCell).join(",")}\r\n`;
    downloadBlob(new Blob([`\ufeff${csv}`], { type: "text/csv;charset=utf-8" }), "油菜表型研究工作台-数据模板.csv");
  }

  function runResearchSelfTest(includeLiterature = false) {
    const demo = buildDemoDataset();
    setDataset(demo, "研究自测（合成演示数据）");
    const clean = runPreprocessing();
    const analysis = runAnalysis();
    renderChart();
    const paired = pairedNumeric(clean, "siliques_per_plant", "yield_kg_hm2");
    const correlation = pearson(paired.map((item) => item.x), paired.map((item) => item.y));
    const regression = ordinaryLeastSquares(paired.map((item) => item.x), paired.map((item) => item.y));
    const reportLength = buildReportMarkdown().length;
    const output = {
      cleanRows: clean.rows.length,
      cleanColumns: clean.headers.length,
      numericColumns: clean.numericNames.length,
      statsRows: clean.stats.length,
      chartNodes: el.chartStage.querySelectorAll("svg *").length,
      findings: analysis.length,
      correlationValid: correlation.valid,
      correlationR: correlation.valid ? correlation.r : null,
      correlationP: correlation.valid ? correlation.p : null,
      regressionValid: regression.valid,
      regressionR2: regression.valid ? regression.r2 : null,
      reportLength,
      demoLabeled: clean.isDemo,
      auditCount: clean.audit.length,
      selectedDefaults: {
        y: el.analysisY.value,
        x: el.analysisX.value,
        group: el.analysisGroup.value
      },
      layout: {
        viewportWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
      }
    };
    const finish = (literatureOutput = null) => {
      if (literatureOutput) output.literature = literatureOutput;
      document.body.dataset.researchTest = JSON.stringify(output);
      document.body.dataset.researchTestReady = "true";
    };
    if (!includeLiterature) {
      finish();
      return Promise.resolve(output);
    }
    return searchLiterature("rapeseed silique phenotyping yield", { yearFrom: 2015, sort: "relevance", perPage: 3 })
      .then(({ results, meta }) => {
        output.literature = {
          count: results.length,
          providers: meta.providerCounts,
          allHaveReturnedIdentifiers: results.every((paper) => Boolean(paper.doi || paper.url)),
          allTitlesPresent: results.every((paper) => Boolean(paper.title))
        };
        finish(output.literature);
        return output;
      })
      .catch((error) => {
        document.body.dataset.researchTestError = error.message || String(error);
        throw error;
      });
  }

  function bindResearchEvents() {
    el.uploadButton.addEventListener("click", () => el.fileInput.click());
    el.fileInput.addEventListener("change", async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      try {
        const dataset = datasetFromText(await file.text(), file.name);
        setDataset(dataset, `本地文件：${file.name}`);
        notify(`已读取 ${file.name}：${dataset.rows.length} 行`);
      } catch (error) {
        notify(`CSV 读取失败：${error.message}`);
        el.fileInput.value = "";
      }
    });
    el.sampleButton.addEventListener("click", () => {
      setDataset(buildDemoDataset(), "网站合成演示数据");
      notify("已载入 24 行合成演示数据（非真实试验）");
    });
    el.templateButton.addEventListener("click", downloadTemplate);
    el.pasteButton.addEventListener("click", () => {
      try {
        const dataset = datasetFromText(el.pasteInput.value, "粘贴 CSV");
        setDataset(dataset, "用户粘贴 CSV");
        notify(`已解析粘贴数据：${dataset.rows.length} 行`);
      } catch (error) {
        notify(`粘贴数据解析失败：${error.message}`);
      }
    });
    el.clearButton.addEventListener("click", clearDataset);
    el.prepareButton.addEventListener("click", runPreprocessing);
    el.chartType.addEventListener("change", () => {
      populateChartSelectors();
      if (STATE.clean) renderChart();
    });
    [el.chartY, el.chartX, el.chartGroup].forEach((select) => select.addEventListener("change", () => {
      if (STATE.clean) renderChart();
    }));
    el.renderChartButton.addEventListener("click", renderChart);
    el.exportChartButton.addEventListener("click", exportChartSvg);
    el.analyzeButton.addEventListener("click", runAnalysis);
    el.exportCleanButton.addEventListener("click", exportCleanCsv);
    el.exportReportButton.addEventListener("click", exportReport);
    el.copySummaryButton.addEventListener("click", async () => {
      const summary = [
        `数据指纹：${STATE.clean?.hash || "—"}`,
        STATE.clean?.isDemo ? "注意：合成演示数据，非真实试验。" : "",
        ...STATE.findings.map((finding, index) => `${index + 1}. ${finding.title}：${finding.text}`)
      ].filter(Boolean).join("\n");
      const success = await copyText(summary);
      notify(success ? "已复制结论摘要" : "复制失败，请导出 Markdown 报告");
    });

    el.sendResearchButton.addEventListener("click", () => {
      const observation = window.RapeseedCounter?.getCurrentObservation?.();
      addObservationToDataset(observation);
    });
    window.addEventListener("rapeseed:analysis-updated", () => {
      if (!el.sendResearchButton) return;
      el.sendResearchButton.disabled = !window.RapeseedCounter?.getCurrentObservation?.();
    });

    el.literatureForm.addEventListener("submit", handleLiteratureSubmit);
    document.querySelectorAll("[data-literature-query]").forEach((button) => {
      button.addEventListener("click", () => {
        el.literatureQuery.value = button.dataset.literatureQuery;
        searchLiterature(button.dataset.literatureQuery).catch((error) => {
          el.literatureStatus.classList.add("is-error");
          el.literatureStatus.textContent = `文献检索失败：${error.message || "网络或接口异常"}。未展示虚构题录。`;
        });
      });
    });
    el.literatureResults.addEventListener("click", async (event) => {
      const button = event.target.closest("[data-copy-literature]");
      if (!button) return;
      const paper = STATE.literature.find((item) => item.key === button.dataset.copyLiterature);
      if (!paper) return;
      const success = await copyText(literatureCitation(paper));
      notify(success ? "已复制数据库返回的题录信息" : "复制失败，请手动选择题录文本");
    });

    const importCard = document.querySelector(".research-import-card");
    ["dragenter", "dragover"].forEach((type) => importCard.addEventListener(type, (event) => {
      event.preventDefault();
      importCard.classList.add("is-dragging");
    }));
    ["dragleave", "drop"].forEach((type) => importCard.addEventListener(type, (event) => {
      event.preventDefault();
      importCard.classList.remove("is-dragging");
    }));
    importCard.addEventListener("drop", async (event) => {
      const file = event.dataTransfer?.files?.[0];
      if (!file) return;
      try {
        const dataset = datasetFromText(await file.text(), file.name);
        setDataset(dataset, `拖入文件：${file.name}`);
        notify(`已读取拖入的数据：${dataset.rows.length} 行`);
      } catch (error) {
        notify(`拖入文件解析失败：${error.message}`);
      }
    });
  }

  bindResearchEvents();
  populateChartSelectors.call({ clean: null });
  window.RapeseedResearch = {
    parseDelimited,
    datasetFromText,
    buildDemoDataset,
    runPreprocessing,
    runAnalysis,
    searchLiterature,
    buildReportMarkdown,
    runSelfTest: runResearchSelfTest
  };

  const query = new URLSearchParams(window.location.search);
  if (query.has("researchtest")) {
    window.addEventListener("load", () => {
      runResearchSelfTest(query.has("literature")).catch((error) => {
        document.body.dataset.researchTestError = error.message || String(error);
      });
    });
  }
})();
