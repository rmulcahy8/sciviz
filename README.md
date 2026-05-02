# FlowScope Lab

FlowScope Lab is a browser-based scientific visualization portfolio project built to demonstrate skills adjacent to ParaView-style workflows. It focuses on inspecting scalar and vector fields through cross-sectional views, iso-contours, probe sampling, and time-dependent particle motion.

![FlowScope Lab preview](preview.png)

## Why This Project Works For The Listing

This sample is relevant because it demonstrates:

- comfort with field-based data rather than generic UI work
- understanding of scientific visualization concepts like slicing, contour extraction, vector inspection, and time stepping
- ability to package technical visuals into a clean, reviewable digital asset

It should be positioned as adjacent scientific-visualization work, not as proof of direct professional ParaView usage unless you genuinely have that experience.

## Features

- multiple procedural simulation-style datasets
- scalar heatmap rendering
- marching-squares iso-contour extraction
- vector glyph overlays
- RK2-style particle advection
- interactive probe placement and line plot sampling
- volume stack preview across depth slices

## Files

- `index.html`: page structure and project narrative
- `styles.css`: layout, visual design, and responsive behavior
- `app.js`: field generation, rendering, interaction, and animation logic

## Run Locally

Open `index.html` in a browser.

If you want to serve it locally with Python:

```bash
cd sciviz-portfolio
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## Suggested Portfolio Description

Use a description close to this:

> Built an interactive scientific visualization demo for simulation-style scalar and vector fields, featuring slice exploration, iso-contour extraction, probe analysis, and animated particle advection. Designed as a lightweight work sample that demonstrates concepts commonly used in tools like ParaView, VisIt, and Tecplot.

## Suggested Link Text For The Form

If you host this on GitHub Pages, you can paste:

`Interactive Scientific Visualization Demo - FlowScope Lab`

## Recommended Application Wording

For the "Please provide a link to your portfolio or any work samples" field, pair the link with one short sentence:

`Interactive scientific visualization demo showing scalar fields, vector fields, contour extraction, and probe-based analysis.`

For the experience question, answer truthfully. If your direct ParaView background is limited, this project helps show adjacent capability without making a false claim.
