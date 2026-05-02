const GRID_SIZE = 96;
const PARTICLE_LIFE = 160;
const STACK_SLICE_COUNT = 5;

const mainCanvas = document.getElementById("mainCanvas");
const mainCtx = mainCanvas.getContext("2d");
const stackCanvas = document.getElementById("stackCanvas");
const stackCtx = stackCanvas.getContext("2d");
const plotCanvas = document.getElementById("plotCanvas");
const plotCtx = plotCanvas.getContext("2d");

const controls = {
  datasetSelect: document.getElementById("datasetSelect"),
  viewMode: document.getElementById("viewMode"),
  sliceDepth: document.getElementById("sliceDepth"),
  timeStep: document.getElementById("timeStep"),
  isoLevel: document.getElementById("isoLevel"),
  vectorDensity: document.getElementById("vectorDensity"),
  particleCount: document.getElementById("particleCount"),
  showContours: document.getElementById("showContours"),
  showVectors: document.getElementById("showVectors"),
  showParticles: document.getElementById("showParticles"),
  playToggle: document.getElementById("playToggle"),
  datasetLabel: document.getElementById("datasetLabel"),
  probeLabel: document.getElementById("probeLabel"),
  metricGrid: document.getElementById("metricGrid"),
};

const DATASET_NAMES = {
  vortex: "Vortex Shedding",
  plume: "Thermal Plume",
  chamber: "Pressure Chamber",
};

const state = {
  dataset: controls.datasetSelect.value,
  viewMode: controls.viewMode.value,
  sliceDepth: Number(controls.sliceDepth.value) / 100,
  timeStep: Number(controls.timeStep.value) / 100,
  isoLevel: Number(controls.isoLevel.value) / 100,
  vectorDensity: Number(controls.vectorDensity.value),
  particleCount: Number(controls.particleCount.value),
  showContours: controls.showContours.checked,
  showVectors: controls.showVectors.checked,
  showParticles: controls.showParticles.checked,
  running: true,
  probe: { x: 0.5, y: 0.5 },
  tick: 0,
  lastTime: performance.now(),
  particles: [],
};

function fract(value) {
  return value - Math.floor(value);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function swirledNoise(x, y, z, t) {
  return (
    Math.sin((x + z * 0.3 + t * 0.7) * 7.1) * 0.5 +
    Math.cos((y * 0.9 - z * 0.2 - t * 0.4) * 6.4) * 0.35 +
    Math.sin((x + y + z + t * 0.5) * 12.2) * 0.15
  );
}

function sampleField(dataset, x, y, z, time) {
  if (dataset === "plume") {
    const plumeCore = Math.exp(-((x - 0.5) ** 2) / 0.02 - ((y - 0.78) ** 2) / 0.11);
    const waviness = 0.14 * Math.sin(18 * x + time * 4 + z * 7);
    const lift = 1.15 * (1 - y);
    const swirl = 0.3 * swirledNoise(x * 0.8, y, z, time);
    const scalar = clamp(0.18 + plumeCore * (0.9 + waviness) + lift * 0.22 + swirl, 0, 1.25);
    const dx = x - 0.5;
    const vx = 0.13 * Math.sin(time * 2 + y * 6) - dx * 0.55 + 0.08 * Math.sin(z * 11);
    const vy = -0.34 - 0.18 * plumeCore + 0.12 * Math.cos(x * 8 + time * 2.5);
    return { scalar, vx, vy };
  }

  if (dataset === "chamber") {
    const dx = x - 0.5;
    const dy = y - 0.5;
    const radius = Math.sqrt(dx * dx + dy * dy);
    const rings = 0.18 * Math.sin(28 * radius - time * 7 + z * 5);
    const lobes = 0.24 * Math.cos(Math.atan2(dy, dx) * 4 + time * 2.3);
    const cavity = Math.exp(-(radius * radius) / 0.035);
    const scalar = clamp(0.35 + cavity * 0.72 + rings + lobes * 0.16 + 0.08 * Math.sin(z * 13), 0, 1.3);
    const vx = -dy * (0.9 - radius) + 0.09 * Math.sin(time * 3 + z * 6);
    const vy = dx * (0.9 - radius) + 0.09 * Math.cos(time * 3 + z * 6);
    return { scalar, vx, vy };
  }

  const shedA = Math.exp(-((x - 0.36) ** 2 + (y - 0.52) ** 2) / 0.012);
  const shedB = Math.exp(-((x - 0.62) ** 2 + (y - 0.43) ** 2) / 0.02);
  const shear = 0.22 * Math.sin((x * 11 - time * 6.2) + z * 4.8) * Math.cos(y * 8);
  const wake = 0.16 * swirledNoise(x, y, z, time);
  const scalar = clamp(0.2 + shedA * 0.95 - shedB * 0.38 + shear + wake + 0.22 * x, 0, 1.25);
  const cx = x - 0.4;
  const cy = y - 0.5;
  const vortex = 1 / (0.08 + cx * cx + cy * cy);
  const vx = 0.25 + (-cy * 0.12) * vortex + 0.05 * Math.sin(time * 5 + y * 10);
  const vy = (cx * 0.16) * vortex + 0.1 * Math.cos(x * 10 - time * 5) - 0.05 * Math.sin(z * 10);
  return { scalar, vx, vy };
}

function sampleScalar(dataset, x, y, z, time) {
  return sampleField(dataset, x, y, z, time).scalar;
}

function colorMap(value) {
  const t = clamp(value, 0, 1);
  const stops = [
    [9, 18, 28],
    [24, 75, 120],
    [61, 147, 196],
    [102, 231, 216],
    [255, 207, 97],
    [255, 111, 93],
  ];

  const scaled = t * (stops.length - 1);
  const index = Math.min(stops.length - 2, Math.floor(scaled));
  const local = scaled - index;
  const [r1, g1, b1] = stops[index];
  const [r2, g2, b2] = stops[index + 1];
  return [
    Math.round(lerp(r1, r2, local)),
    Math.round(lerp(g1, g2, local)),
    Math.round(lerp(b1, b2, local)),
  ];
}

function buildGrid(dataset, z, time) {
  const values = [];
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  let vectorSum = 0;
  let gradientSum = 0;

  for (let y = 0; y < GRID_SIZE; y += 1) {
    const row = [];
    const ny = y / (GRID_SIZE - 1);
    for (let x = 0; x < GRID_SIZE; x += 1) {
      const nx = x / (GRID_SIZE - 1);
      const sample = sampleField(dataset, nx, ny, z, time);
      row.push(sample);
      min = Math.min(min, sample.scalar);
      max = Math.max(max, sample.scalar);
      sum += sample.scalar;
      vectorSum += Math.hypot(sample.vx, sample.vy);
    }
    values.push(row);
  }

  for (let y = 1; y < GRID_SIZE - 1; y += 1) {
    for (let x = 1; x < GRID_SIZE - 1; x += 1) {
      const left = values[y][x - 1].scalar;
      const right = values[y][x + 1].scalar;
      const top = values[y - 1][x].scalar;
      const bottom = values[y + 1][x].scalar;
      gradientSum += Math.hypot((right - left) * 0.5, (bottom - top) * 0.5);
    }
  }

  const mean = sum / (GRID_SIZE * GRID_SIZE);
  const avgVector = vectorSum / (GRID_SIZE * GRID_SIZE);
  const avgGradient = gradientSum / ((GRID_SIZE - 2) * (GRID_SIZE - 2));

  return { values, min, max, mean, avgVector, avgGradient };
}

function bilinearSample(grid, x, y) {
  const px = clamp(x, 0, 0.9999) * (GRID_SIZE - 1);
  const py = clamp(y, 0, 0.9999) * (GRID_SIZE - 1);
  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const x1 = Math.min(GRID_SIZE - 1, x0 + 1);
  const y1 = Math.min(GRID_SIZE - 1, y0 + 1);
  const tx = px - x0;
  const ty = py - y0;
  const a = grid.values[y0][x0];
  const b = grid.values[y0][x1];
  const c = grid.values[y1][x0];
  const d = grid.values[y1][x1];

  return {
    scalar:
      lerp(lerp(a.scalar, b.scalar, tx), lerp(c.scalar, d.scalar, tx), ty),
    vx: lerp(lerp(a.vx, b.vx, tx), lerp(c.vx, d.vx, tx), ty),
    vy: lerp(lerp(a.vy, b.vy, tx), lerp(c.vy, d.vy, tx), ty),
  };
}

function ensureParticles() {
  while (state.particles.length < state.particleCount) {
    state.particles.push({
      x: Math.random(),
      y: Math.random(),
      age: Math.floor(Math.random() * PARTICLE_LIFE),
    });
  }

  if (state.particles.length > state.particleCount) {
    state.particles.length = state.particleCount;
  }
}

function resetParticles() {
  state.particles = [];
  ensureParticles();
}

function updateParticles(grid, delta) {
  if (!state.showParticles) {
    return;
  }

  ensureParticles();

  for (const particle of state.particles) {
    const sample1 = bilinearSample(grid, particle.x, particle.y);
    const midX = particle.x + sample1.vx * delta * 0.24;
    const midY = particle.y + sample1.vy * delta * 0.24;
    const sample2 = bilinearSample(grid, midX, midY);
    particle.x += sample2.vx * delta * 0.42;
    particle.y += sample2.vy * delta * 0.42;
    particle.age += 1;

    if (
      particle.x < 0 ||
      particle.x > 1 ||
      particle.y < 0 ||
      particle.y > 1 ||
      particle.age > PARTICLE_LIFE
    ) {
      particle.x = Math.random();
      particle.y = Math.random();
      particle.age = 0;
    }
  }
}

function drawScalarField(grid) {
  const image = mainCtx.createImageData(mainCanvas.width, mainCanvas.height);
  const cellWidth = mainCanvas.width / GRID_SIZE;
  const cellHeight = mainCanvas.height / GRID_SIZE;

  for (let py = 0; py < mainCanvas.height; py += 1) {
    const gy = clamp(Math.floor(py / cellHeight), 0, GRID_SIZE - 1);
    for (let px = 0; px < mainCanvas.width; px += 1) {
      const gx = clamp(Math.floor(px / cellWidth), 0, GRID_SIZE - 1);
      const normalized = smoothstep(grid.min, grid.max, grid.values[gy][gx].scalar);
      const [r, g, b] = colorMap(normalized);
      const index = (py * mainCanvas.width + px) * 4;
      image.data[index] = r;
      image.data[index + 1] = g;
      image.data[index + 2] = b;
      image.data[index + 3] = 255;
    }
  }

  mainCtx.putImageData(image, 0, 0);
}

function drawGridFrame() {
  mainCtx.save();
  mainCtx.strokeStyle = "rgba(255,255,255,0.1)";
  mainCtx.lineWidth = 1;
  mainCtx.strokeRect(18, 18, mainCanvas.width - 36, mainCanvas.height - 36);
  mainCtx.restore();
}

function marchingSquaresSegments(grid, iso) {
  const segments = [];
  const w = mainCanvas.width / (GRID_SIZE - 1);
  const h = mainCanvas.height / (GRID_SIZE - 1);

  function interp(x1, y1, v1, x2, y2, v2) {
    const t = (iso - v1) / ((v2 - v1) || 1e-6);
    return {
      x: lerp(x1, x2, t),
      y: lerp(y1, y2, t),
    };
  }

  for (let y = 0; y < GRID_SIZE - 1; y += 1) {
    for (let x = 0; x < GRID_SIZE - 1; x += 1) {
      const tl = grid.values[y][x].scalar;
      const tr = grid.values[y][x + 1].scalar;
      const br = grid.values[y + 1][x + 1].scalar;
      const bl = grid.values[y + 1][x].scalar;
      const index =
        (tl > iso ? 8 : 0) |
        (tr > iso ? 4 : 0) |
        (br > iso ? 2 : 0) |
        (bl > iso ? 1 : 0);

      if (index === 0 || index === 15) {
        continue;
      }

      const x0 = x * w;
      const y0 = y * h;
      const x1 = (x + 1) * w;
      const y1 = (y + 1) * h;
      const top = interp(x0, y0, tl, x1, y0, tr);
      const right = interp(x1, y0, tr, x1, y1, br);
      const bottom = interp(x0, y1, bl, x1, y1, br);
      const left = interp(x0, y0, tl, x0, y1, bl);

      const lookup = {
        1: [[left, bottom]],
        2: [[bottom, right]],
        3: [[left, right]],
        4: [[top, right]],
        5: [[top, left], [bottom, right]],
        6: [[top, bottom]],
        7: [[top, left]],
        8: [[top, left]],
        9: [[top, bottom]],
        10: [[top, right], [left, bottom]],
        11: [[top, right]],
        12: [[left, right]],
        13: [[bottom, right]],
        14: [[left, bottom]],
      };

      for (const segment of lookup[index] || []) {
        segments.push(segment);
      }
    }
  }

  return segments;
}

function drawContours(grid) {
  const iso = lerp(grid.min, grid.max, state.isoLevel);
  const segments = marchingSquaresSegments(grid, iso);
  mainCtx.save();
  mainCtx.strokeStyle = "rgba(255, 236, 173, 0.95)";
  mainCtx.lineWidth = 2;
  mainCtx.beginPath();
  for (const [a, b] of segments) {
    mainCtx.moveTo(a.x, a.y);
    mainCtx.lineTo(b.x, b.y);
  }
  mainCtx.stroke();
  mainCtx.restore();
}

function drawVectors(grid) {
  const step = state.vectorDensity;
  mainCtx.save();
  mainCtx.strokeStyle = "rgba(232, 244, 251, 0.72)";
  mainCtx.fillStyle = "rgba(232, 244, 251, 0.72)";
  mainCtx.lineWidth = 1.1;

  for (let y = step; y < GRID_SIZE - step; y += step) {
    for (let x = step; x < GRID_SIZE - step; x += step) {
      const sample = grid.values[y][x];
      const px = (x / (GRID_SIZE - 1)) * mainCanvas.width;
      const py = (y / (GRID_SIZE - 1)) * mainCanvas.height;
      const magnitude = Math.hypot(sample.vx, sample.vy);
      const scale = 30 * clamp(magnitude, 0.05, 0.9);
      const ex = px + sample.vx * scale;
      const ey = py + sample.vy * scale;
      const angle = Math.atan2(sample.vy, sample.vx);

      mainCtx.beginPath();
      mainCtx.moveTo(px, py);
      mainCtx.lineTo(ex, ey);
      mainCtx.stroke();

      mainCtx.beginPath();
      mainCtx.moveTo(ex, ey);
      mainCtx.lineTo(ex - Math.cos(angle - 0.35) * 7, ey - Math.sin(angle - 0.35) * 7);
      mainCtx.lineTo(ex - Math.cos(angle + 0.35) * 7, ey - Math.sin(angle + 0.35) * 7);
      mainCtx.closePath();
      mainCtx.fill();
    }
  }

  mainCtx.restore();
}

function drawParticles() {
  mainCtx.save();
  mainCtx.fillStyle = "rgba(104, 240, 214, 0.85)";
  for (const particle of state.particles) {
    const alpha = 1 - particle.age / PARTICLE_LIFE;
    mainCtx.globalAlpha = clamp(alpha, 0.1, 0.9);
    mainCtx.beginPath();
    mainCtx.arc(
      particle.x * mainCanvas.width,
      particle.y * mainCanvas.height,
      1.8,
      0,
      Math.PI * 2
    );
    mainCtx.fill();
  }
  mainCtx.restore();
}

function drawProbe(grid) {
  const px = state.probe.x * mainCanvas.width;
  const py = state.probe.y * mainCanvas.height;
  const sample = bilinearSample(grid, state.probe.x, state.probe.y);

  mainCtx.save();
  mainCtx.strokeStyle = "rgba(255,255,255,0.9)";
  mainCtx.lineWidth = 1.2;
  mainCtx.setLineDash([6, 6]);
  mainCtx.beginPath();
  mainCtx.moveTo(px, 0);
  mainCtx.lineTo(px, mainCanvas.height);
  mainCtx.moveTo(0, py);
  mainCtx.lineTo(mainCanvas.width, py);
  mainCtx.stroke();
  mainCtx.setLineDash([]);
  mainCtx.fillStyle = "rgba(255,255,255,0.9)";
  mainCtx.beginPath();
  mainCtx.arc(px, py, 5, 0, Math.PI * 2);
  mainCtx.fill();
  mainCtx.restore();

  controls.probeLabel.textContent = `Probe x: ${state.probe.x.toFixed(2)}, y: ${state.probe.y.toFixed(2)} | scalar ${sample.scalar.toFixed(3)}`;
  return sample;
}

function drawStackPreview(dataset, time) {
  stackCtx.clearRect(0, 0, stackCanvas.width, stackCanvas.height);
  const sliceWidth = stackCanvas.width / STACK_SLICE_COUNT;
  const sampleWidth = 84;
  const sampleHeight = 84;

  for (let i = 0; i < STACK_SLICE_COUNT; i += 1) {
    const depth = i / (STACK_SLICE_COUNT - 1);
    const offsetX = i * sliceWidth + 18;
    const offsetY = 34 + i * 3;
    const image = stackCtx.createImageData(sampleWidth, sampleHeight);

    for (let py = 0; py < sampleHeight; py += 1) {
      for (let px = 0; px < sampleWidth; px += 1) {
        const sample = sampleScalar(dataset, px / sampleWidth, py / sampleHeight, depth, time);
        const normalized = clamp(sample / 1.2, 0, 1);
        const [r, g, b] = colorMap(normalized);
        const index = (py * sampleWidth + px) * 4;
        image.data[index] = r;
        image.data[index + 1] = g;
        image.data[index + 2] = b;
        image.data[index + 3] = 255;
      }
    }

    stackCtx.save();
    stackCtx.translate(offsetX, offsetY);
    stackCtx.fillStyle = "rgba(255,255,255,0.03)";
    stackCtx.strokeStyle = "rgba(255,255,255,0.1)";
    stackCtx.lineWidth = 1;
    stackCtx.fillRect(0, 0, sampleWidth, sampleHeight);
    stackCtx.putImageData(image, 0, 0);
    stackCtx.strokeRect(0, 0, sampleWidth, sampleHeight);
    stackCtx.fillStyle = "rgba(232, 244, 251, 0.8)";
    stackCtx.font = '12px "IBM Plex Mono", monospace';
    stackCtx.fillText(`z=${depth.toFixed(2)}`, 4, sampleHeight + 18);
    stackCtx.restore();
  }
}

function drawProbePlot(dataset, z, time) {
  plotCtx.clearRect(0, 0, plotCanvas.width, plotCanvas.height);
  const values = [];
  let min = Infinity;
  let max = -Infinity;

  for (let i = 0; i < 120; i += 1) {
    const x = i / 119;
    const scalar = sampleScalar(dataset, x, state.probe.y, z, time);
    values.push(scalar);
    min = Math.min(min, scalar);
    max = Math.max(max, scalar);
  }

  plotCtx.save();
  plotCtx.fillStyle = "rgba(255,255,255,0.02)";
  plotCtx.fillRect(0, 0, plotCanvas.width, plotCanvas.height);
  plotCtx.strokeStyle = "rgba(255,255,255,0.08)";
  plotCtx.lineWidth = 1;

  for (let i = 0; i <= 4; i += 1) {
    const y = 20 + (i / 4) * (plotCanvas.height - 40);
    plotCtx.beginPath();
    plotCtx.moveTo(20, y);
    plotCtx.lineTo(plotCanvas.width - 20, y);
    plotCtx.stroke();
  }

  plotCtx.strokeStyle = "rgba(104, 240, 214, 0.95)";
  plotCtx.lineWidth = 2.4;
  plotCtx.beginPath();

  values.forEach((value, index) => {
    const x = 20 + (index / (values.length - 1)) * (plotCanvas.width - 40);
    const y =
      plotCanvas.height -
      20 -
      ((value - min) / ((max - min) || 1e-6)) * (plotCanvas.height - 40);
    if (index === 0) {
      plotCtx.moveTo(x, y);
    } else {
      plotCtx.lineTo(x, y);
    }
  });

  plotCtx.stroke();

  const probeX = 20 + state.probe.x * (plotCanvas.width - 40);
  plotCtx.strokeStyle = "rgba(255, 211, 105, 0.9)";
  plotCtx.beginPath();
  plotCtx.moveTo(probeX, 16);
  plotCtx.lineTo(probeX, plotCanvas.height - 16);
  plotCtx.stroke();

  plotCtx.fillStyle = "rgba(232,244,251,0.78)";
  plotCtx.font = '12px "IBM Plex Mono", monospace';
  plotCtx.fillText(`line sample at y=${state.probe.y.toFixed(2)}`, 20, 16);
  plotCtx.restore();
}

function renderMetrics(grid, probeSample) {
  const metrics = [
    ["Range", `${grid.min.toFixed(3)} - ${grid.max.toFixed(3)}`],
    ["Mean Scalar", grid.mean.toFixed(3)],
    ["Avg Gradient", grid.avgGradient.toFixed(3)],
    ["Avg Velocity", grid.avgVector.toFixed(3)],
    ["Probe Scalar", probeSample.scalar.toFixed(3)],
    ["Probe Speed", Math.hypot(probeSample.vx, probeSample.vy).toFixed(3)],
    ["Slice Depth", state.sliceDepth.toFixed(2)],
    ["Time Step", state.timeStep.toFixed(2)],
  ];

  controls.metricGrid.innerHTML = metrics
    .map(
      ([name, value]) => `
        <div class="metric-tile">
          <div class="metric-name">${name}</div>
          <div class="metric-value">${value}</div>
        </div>
      `
    )
    .join("");
}

function renderFrame(now) {
  const elapsed = Math.min((now - state.lastTime) / 1000, 0.05);
  state.lastTime = now;
  if (state.running) {
    state.tick += elapsed;
    const autoStep = (state.timeStep + elapsed * 0.08) % 1;
    state.timeStep = autoStep;
    controls.timeStep.value = String(Math.round(autoStep * 100));
  }

  controls.datasetLabel.textContent = DATASET_NAMES[state.dataset];
  const grid = buildGrid(state.dataset, state.sliceDepth, state.timeStep + state.tick * 0.08);
  updateParticles(grid, elapsed * 60);

  mainCtx.clearRect(0, 0, mainCanvas.width, mainCanvas.height);
  if (state.viewMode === "combined" || state.viewMode === "scalar") {
    drawScalarField(grid);
  } else {
    mainCtx.fillStyle = "#051018";
    mainCtx.fillRect(0, 0, mainCanvas.width, mainCanvas.height);
  }

  if ((state.viewMode === "combined" || state.viewMode === "contours") && state.showContours) {
    drawContours(grid);
  }

  if ((state.viewMode === "combined" || state.viewMode === "vectors") && state.showVectors) {
    drawVectors(grid);
  }

  if (state.showParticles && state.viewMode !== "contours") {
    drawParticles();
  }

  drawGridFrame();
  const probeSample = drawProbe(grid);
  drawStackPreview(state.dataset, state.timeStep + state.tick * 0.08);
  drawProbePlot(state.dataset, state.sliceDepth, state.timeStep + state.tick * 0.08);
  renderMetrics(grid, probeSample);
  requestAnimationFrame(renderFrame);
}

function syncStateFromControls() {
  state.dataset = controls.datasetSelect.value;
  state.viewMode = controls.viewMode.value;
  state.sliceDepth = Number(controls.sliceDepth.value) / 100;
  state.timeStep = Number(controls.timeStep.value) / 100;
  state.isoLevel = Number(controls.isoLevel.value) / 100;
  state.vectorDensity = Number(controls.vectorDensity.value);
  state.particleCount = Number(controls.particleCount.value);
  state.showContours = controls.showContours.checked;
  state.showVectors = controls.showVectors.checked;
  state.showParticles = controls.showParticles.checked;
}

for (const control of Object.values(controls)) {
  if (!(control instanceof HTMLElement) || control === controls.metricGrid || control === controls.datasetLabel || control === controls.probeLabel) {
    continue;
  }

  if (control === controls.playToggle) {
    continue;
  }

  control.addEventListener("input", () => {
    syncStateFromControls();
    if (control === controls.datasetSelect || control === controls.particleCount) {
      resetParticles();
    }
  });

  control.addEventListener("change", () => {
    syncStateFromControls();
    if (control === controls.datasetSelect || control === controls.particleCount) {
      resetParticles();
    }
  });
}

controls.playToggle.addEventListener("click", () => {
  state.running = !state.running;
  controls.playToggle.textContent = state.running ? "Pause" : "Play";
});

mainCanvas.addEventListener("click", (event) => {
  const rect = mainCanvas.getBoundingClientRect();
  state.probe.x = clamp((event.clientX - rect.left) / rect.width, 0, 1);
  state.probe.y = clamp((event.clientY - rect.top) / rect.height, 0, 1);
});

resetParticles();
requestAnimationFrame(renderFrame);
