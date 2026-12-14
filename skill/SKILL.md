---
name: rapeseed-pod-counter
description: Count rapeseed siliques, measure calibrated above-ground length, and predict plant and area yield from photos using the local browser tool. Use when the user asks to count rapeseed pods or seeds, measure rapeseed plant height, or predict rapeseed yield.
---

# Rapeseed Pod Counter

Use the local, browser-based tool in this workspace:

`outputs/rapeseed-pod-counter/index.html`

## Workflow

1. Open the website and ask the user to upload one mature above-ground rapeseed photo.
2. Use `角果计数` mode for intact pods on a whole plant.
3. Review the automatic candidates, then use `点选补计` and `擦除标记` to correct misses and false positives.
4. Ask for or use a validated average seed count per pod, then adjust `每角果平均籽粒数`.
5. Report the pod count, average seeds per pod, estimated seed total, and any manual correction separately.
6. For a threshed seed close-up, use `籽粒特写` mode instead.
7. To measure above-ground length, switch to `株高测量`, enter the known length of an in-frame reference (for example A4 long edge `29.7 cm`), click both reference endpoints, then click the plant top and soil-line base.
8. For yield prediction, use the user's actual thousand-seed weight, plant density, and field realization factor, then report single-plant yield, kg/亩, and kg/hm² separately from observed yield.

## Required Caveat

An intact-plant photo cannot expose every seed inside the pods. Never present the seed number as an exact biological count. Always label it as an estimate based on the selected average seeds per pod unless the image is a threshed seed close-up.

A photo without a known physical reference has no absolute centimeter scale. Do not report calibrated plant length unless the reference length and endpoints establish a valid `cm/pixel` scale. Yield is an explanatory prediction based on user inputs, not a measured plot harvest.

## Outputs

The website can export:

- an annotated PNG;
- a per-marker CSV with counts, coordinates, settings, and review status.
