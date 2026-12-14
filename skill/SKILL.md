---
name: rapeseed-pod-counter
description: Count rapeseed siliques and estimate seeds from an above-ground plant photo using the local browser tool. Use when the user asks to count rapeseed pods, siliques, seeds, or perform rapeseed yield phenotyping from one image.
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

## Required Caveat

An intact-plant photo cannot expose every seed inside the pods. Never present the seed number as an exact biological count. Always label it as an estimate based on the selected average seeds per pod unless the image is a threshed seed close-up.

## Outputs

The website can export:

- an annotated PNG;
- a per-marker CSV with counts, coordinates, settings, and review status.
