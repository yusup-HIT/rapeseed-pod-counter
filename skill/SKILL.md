---
name: rapeseed-pod-counter
description: Count rapeseed siliques, measure calibrated above-ground length, predict yield, and analyze multi-sample rapeseed data with auditable preprocessing, statistics, visualization, and live literature search.
---

# Rapeseed Pod Counter and Research Workbench

Use the browser-based site in this repository to count rapeseed siliques, measure calibrated plant length, predict yield from photos, and analyze multi-sample rapeseed tables.

## Image workflow

1. Open the website and upload one mature above-ground rapeseed photo.
2. Use `角果计数` mode for intact pods on a whole plant.
3. Treat automatic detections as candidates. Review and correct them with `点选补计` and `擦除标记`.
4. Complete the review checklist for occluded pods, edge pods, and calibrated seeds-per-pod assumptions.
5. Report automatic detections and manual corrections separately. Do not call the result a ground-truth biological count unless review is complete and validated against manual sampling.
6. Use `籽粒特写` only for threshed seeds that are visibly countable.
7. For calibrated length, place a known-length reference in the same plane, calibrate both reference endpoints, then measure the plant top to soil-line base.
8. Yield outputs are explanatory predictions, not measured plot harvest.

## Data research workflow

1. Export results from the image counter or open `研究工作台`.
2. Click `送入研究工作台` to append the current image observation, or upload a CSV.
3. Select numeric columns and a grouping column, then choose preprocessing rules.
4. Run `预处理与探索` and inspect the audit trail and descriptive statistics.
5. Generate a histogram, grouped box plot, scatter plot, or group mean/SD chart.
6. Run group comparison, Pearson correlation, or OLS regression. Read p values, effect sizes, confidence intervals, and caveats together.
7. Export cleaned CSV, SVG chart, or the Markdown report.

## Literature workflow

1. Open `文献检索`.
2. Search OpenAlex and Crossref with specific crop, trait, or method terms.
3. Use only returned titles, authors, years, venues, abstracts, DOIs, and links. Never invent missing metadata.
4. If a database fails or an abstract is absent, state that explicitly.
5. Treat citations as research leads, not proof of the user's data conclusion.

## Required caveats

- An intact-plant photo cannot expose every seed inside the pods. Label seed totals as estimates based on a validated average seeds per pod.
- A photo without a valid known-length reference has no absolute centimeter scale.
- Synthetic demo data is only for demonstrating workflow and is not research evidence.
- Statistical significance is not causation. Check sampling independence, study design, multiple comparisons, missingness, outliers, model assumptions, and measurement error.
