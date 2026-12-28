const svg = document.getElementById('diagram');
const gridLayer = document.getElementById('grid-layer');
const regionsLayer = document.getElementById('regions-layer');
const linesLayer = document.getElementById('lines-layer');
const pointsLayer = document.getElementById('points-layer');
const labelsLayer = document.getElementById('labels-layer');
const cursorDot = document.getElementById('cursor-dot');
const readout = document.getElementById('readout');

let mode = 'point';
let pendingLineStart = null;
let pendingPoly = [];
let items = [];

let leverMix = null; // { lineIdx, t }

let isDark = true;

let dragging = null; // { itemIdx, ptIdx }
let justDragged = false;

// Escape HTML special characters before inserting user strings into innerHTML
function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Restrict colours to valid 3- or 6-digit hex codes (blocks CSS/attribute injection)
function sanitiseHexColour(colour) {
  return /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(colour) ? colour : '#2563eb';
}

// Find nearest existing vertex within `maxDist` pixels for clean snapping
function findSnapTarget(xy, maxDist = 12) {
  let best = null;
  items.forEach(item => {
    if (item.type === 'label') return;
    const pts = item.type === 'point' ? [item.data] : item.data;
    pts.forEach(p => {
      const pXY = ternToXY(p.a, p.b, p.c);
      const dist = Math.hypot(xy.x - pXY.x, xy.y - pXY.y);
      if (dist <= maxDist && (!best || dist < best.dist)) {
        best = { dist, tern: { ...p } };
      }
    });
  });
  return best ? best.tern : null;
}

svg.addEventListener('mousedown', (e) => {
  const labelHandle = e.target.closest('.draggable-label');
  const ptHandle = e.target.closest('.draggable-pt');

  // Allow dragging labels anytime, or dragging points when in 'point' mode (or holding Shift)
  const handle = labelHandle || ((mode === 'point' || e.shiftKey) ? ptHandle : null);
  if (!handle) return;

  e.stopPropagation();
  dragging = {
    itemIdx: parseInt(handle.dataset.itemIdx, 10),
    ptIdx: parseInt(handle.dataset.ptIdx, 10)
  };
  justDragged = false;
});

window.addEventListener('mouseup', () => {
  if (dragging) {
    dragging = null;
    // Prevent the release mouseup from triggering a new plot click
    setTimeout(() => { justDragged = false; }, 10);
  }
});

function toggleTheme() {
  isDark = !isDark;
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  document.getElementById('theme-toggle').textContent = isDark ? '☀️ Light Theme' : '🌙 Dark Theme';
  render();
}

function setMode(newMode) {
  mode = newMode;
  pendingLineStart = null;
  pendingPoly = [];
  ['point', 'line', 'curve', 'poly', 'label', 'lever'].forEach(m => {
    document.getElementById(`mode-${m}`).classList.toggle('active', m === mode);
  });
  const hints = {
    point: 'Click inside the triangle to plot a composition point.',
    line: 'Click a start point and an end point to draw a tie-line.',
    curve: 'Click 3+ points along the phase boundary, then click Complete Curve.',
    poly: 'Click 3+ vertices to outline a phase region, then click Complete Region.',
    label: 'Type your text below, then click anywhere on the diagram to place it.',
    lever: 'Click on or near any tie-line to place a feed mixture point (M).'
  };
  document.getElementById('mode-hint').textContent = hints[mode];
  document.getElementById('label-input-box').style.display = mode === 'label' ? 'block' : 'none';
  document.getElementById('lever-box').style.display = mode === 'lever' ? 'block' : 'none';
  const actions = document.getElementById('multi-actions');
  actions.style.display = (mode === 'poly' || mode === 'curve') ? 'block' : 'none';
  document.getElementById('finish-btn').textContent = mode === 'curve' ? 'Complete Smooth Curve' : 'Complete Shaded Region';
  render();
}

svg.addEventListener('mousemove', (e) => {
  const pt = getSVGCoords(svg, e);
  const t = xyToTern(pt.x, pt.y);

  // 1. Handle active dragging
  if (dragging) {
    justDragged = true;
    const clean = clampTern(t);
    const targetItem = items[dragging.itemIdx];
    if (targetItem.type === 'point') {
      targetItem.data = clean;
    } else if (targetItem.type === 'label') {
      targetItem.data = t; // Free positioning anywhere on the canvas
    } else {
      targetItem.data[dragging.ptIdx] = clean;
    }
    readout.textContent = `Dragging -> A: ${(clean.a * 100).toFixed(1)}% | B: ${(clean.b * 100).toFixed(1)}% | C: ${(clean.c * 100).toFixed(1)}%`;
    render();
    return;
  }

  // 2. Normal hover inspection
  if (isInside(t)) {
    const clean = clampTern(t);
    const snapped = ternToXY(clean.a, clean.b, clean.c);
    cursorDot.setAttribute('cx', snapped.x);
    cursorDot.setAttribute('cy', snapped.y);
    cursorDot.setAttribute('opacity', '0.8');
    readout.textContent = `A: ${(clean.a * 100).toFixed(1)}% | B: ${(clean.b * 100).toFixed(1)}% | C: ${(clean.c * 100).toFixed(1)}%`;
  } else {
    cursorDot.setAttribute('opacity', '0');
    readout.textContent = 'Hover over the triangle to inspect composition';
  }
});

svg.addEventListener('click', (e) => {
  if (justDragged || e.target.closest('.draggable-label')) return;
  const pt = getSVGCoords(svg, e);
  const t = xyToTern(pt.x, pt.y);
  const colour = document.getElementById('activeColor').value;

  if (mode === 'label') {
    const text = document.getElementById('customLabelText').value.trim();
    if (!text) return alert('Please enter label text first.');
    items.push({ type: 'label', colour, text, data: t });
    render();
    return;
  }

  if (mode === 'lever') {
    let best = null;
    items.forEach((item, idx) => {
      if (item.type !== 'line') return;
      const proj = projectOntoTieLine(t, item.data[0], item.data[1]);
      if (!best || proj.dist < best.dist) {
        best = { lineIdx: idx, dist: proj.dist, t: proj.t };
      }
    });
    if (!best || best.dist > 35) {
      return alert('Please draw a tie-line first, then click close to it.');
    }
    leverMix = { lineIdx: best.lineIdx, t: best.t };
    render();
    return;
  }

  if (!isInside(t)) return;
  // Snap to existing point/node if clicked within 12px, otherwise use clamped click
  const snapped = findSnapTarget(pt);
  const clean = snapped || clampTern(t);

  if (mode === 'point') {
    items.push({ type: 'point', colour, data: clean });
  } else if (mode === 'line') {
    if (!pendingLineStart) {
      pendingLineStart = clean;
    } else {
      items.push({ type: 'line', colour, data: [pendingLineStart, clean] });
      pendingLineStart = null;
    }
  } else if (mode === 'poly' || mode === 'curve') {
    pendingPoly.push(clean);
  }
  render();
});

function finishMultiPoint() {
  if (pendingPoly.length < 3) return alert('Click at least 3 points.');
  items.push({ type: mode, colour: document.getElementById('activeColor').value, data: [...pendingPoly] });
  pendingPoly = [];
  render();
}

function clearAll() {
  items = [];
  pendingLineStart = null;
  pendingPoly = [];
  leverMix = null;
  render();
}

function undoLast() {
  // 1. If currently drawing a multi-point curve/region, remove the last clicked vertex
  if (pendingPoly.length > 0) {
    pendingPoly.pop();
    render();
    return;
  }
  // 2. If currently placing a tie-line, cancel the start point
  if (pendingLineStart) {
    pendingLineStart = null;
    render();
    return;
  }
  // 3. Otherwise, remove the most recently added item
  if (items.length > 0) {
    items.pop();
    render();
  }
}

// Keyboard shortcut: Ctrl+Z or Cmd+Z (ignores when typing inside text/number inputs)
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    e.preventDefault();
    undoLast();
  }
});

svg.addEventListener('mouseleave', () => cursorDot.setAttribute('opacity', '0'));

function addManualPoint() {
  const a = parseFloat(document.getElementById('inA').value) || 0;
  const b = parseFloat(document.getElementById('inB').value) || 0;
  const c = parseFloat(document.getElementById('inC').value) || 0;
  const sum = a + b + c;

  if (a < 0 || b < 0 || c < 0 || sum <= 0) {
    return alert('Please enter valid non-negative percentages.');
  }

  // Warn if the sum is not 100% (within ±0.1% rounding tolerance)
  if (Math.abs(sum - 100) > 0.1) {
    const proceed = confirm(
      `Warning: Your fractions add up to ${sum.toFixed(2)}% instead of 100%.\n\n` +
      `Click OK to auto-normalise and plot anyway, or Cancel to edit your values.`
    );
    if (!proceed) return;
  }

  items.push({ type: 'point', colour: document.getElementById('activeColor').value, data: clampTern({ a, b, c }) });
  render();
}

function connectPointsAsCurve() {
  const pts = items.filter(item => item.type === 'point').map(item => item.data);
  if (pts.length < 3) {
    return alert('Plot at least 3 individual points first to fit a smooth curve.');
  }
  const colour = document.getElementById('activeColor').value;
  // Remove standalone points and replace them with a unified smooth curve
  items = items.filter(item => item.type !== 'point');
  items.push({ type: 'curve', colour, data: pts });
  render();
}

function deleteItem(idx) {
  items.splice(idx, 1);
  if (leverMix) {
    if (leverMix.lineIdx === idx) leverMix = null;
    else if (leverMix.lineIdx > idx) leverMix.lineIdx--;
  }
  render();
}

function render() {
  [gridLayer, regionsLayer, linesLayer, pointsLayer, labelsLayer].forEach(l => l.innerHTML = '');

  const styles = getComputedStyle(document.documentElement);
  const gridColour = styles.getPropertyValue('--grid-stroke').trim() || '#334155';
  const borderColour = styles.getPropertyValue('--diag-border').trim() || '#e2e8f0';
  const tickColour = styles.getPropertyValue('--tick-fill').trim() || '#94a3b8';
  const scale = parseFloat(document.getElementById('fontScale')?.value) || 1;

  if (document.getElementById('showGrid').checked) {
    for (let i = 1; i < 10; i++) {
      const f = i / 10;
      const pct = `${i * 10}`;

      // Constant A (horizontal lines) -> Left edge ticks
      const pA1 = ternToXY(f, 1 - f, 0), pA2 = ternToXY(f, 0, 1 - f);
      gridLayer.appendChild(createSVGEl('line', { x1: pA1.x, y1: pA1.y, x2: pA2.x, y2: pA2.y, stroke: gridColour, 'stroke-width': 1 }));
      const lblA = createSVGEl('text', { x: pA1.x - 8, y: pA1.y + 4, 'text-anchor': 'end', 'font-size': Math.round(10 * scale), fill: tickColour });
      lblA.textContent = pct;
      labelsLayer.appendChild(lblA);

      // Constant B (parallel to right edge) -> Base edge ticks
      const pB1 = ternToXY(1 - f, f, 0), pB2 = ternToXY(0, f, 1 - f);
      gridLayer.appendChild(createSVGEl('line', { x1: pB1.x, y1: pB1.y, x2: pB2.x, y2: pB2.y, stroke: gridColour, 'stroke-width': 1 }));
      const lblB = createSVGEl('text', { x: pB2.x, y: pB2.y + 14, 'text-anchor': 'middle', 'font-size': Math.round(10 * scale), fill: tickColour });
      lblB.textContent = pct;
      labelsLayer.appendChild(lblB);

      // Constant C (parallel to left edge) -> Right edge ticks
      const pC1 = ternToXY(1 - f, 0, f), pC2 = ternToXY(0, 1 - f, f);
      gridLayer.appendChild(createSVGEl('line', { x1: pC1.x, y1: pC1.y, x2: pC2.x, y2: pC2.y, stroke: gridColour, 'stroke-width': 1 }));
      const lblC = createSVGEl('text', { x: pC1.x + 8, y: pC1.y + 4, 'text-anchor': 'start', 'font-size': Math.round(10 * scale), fill: tickColour });
      lblC.textContent = pct;
      labelsLayer.appendChild(lblC);
    }
  }

  // Main Triangle Border
  gridLayer.appendChild(createSVGEl('polygon', {
    points: `${vA.x},${vA.y} ${vB.x},${vB.y} ${vC.x},${vC.y}`,
    fill: 'none', stroke: borderColour, 'stroke-width': 2
  }));

/*  // Diagram Title
  const titleVal = document.getElementById('diagTitle').value.trim();
  if (titleVal) {
    const titleEl = createSVGEl('text', {
      x: 300, y: 28, 'text-anchor': 'middle', 'font-weight': 'bold', 'font-size': Math.round(16 * scale), fill: borderColour
    });
    titleEl.textContent = titleVal;
    labelsLayer.appendChild(titleEl);
  } */

  // Diagram Title (Top-Left aligned)
  const titleVal = document.getElementById('diagTitle').value.trim();
  if (titleVal) {
    const titleEl = createSVGEl('text', {
      x: 0, y: 20, 'text-anchor': 'start', 'font-weight': 'bold',
      'font-size': Math.round(16 * scale), fill: borderColour
    });
    titleEl.textContent = titleVal;
    labelsLayer.appendChild(titleEl);
  }

  // Vertex Labels
  const addLbl = (x, y, anchor, id) => {
    const el = createSVGEl('text', { x, y, 'text-anchor': anchor, 'font-weight': 'bold', 'font-size': Math.round(13 * scale), fill: borderColour });
    el.textContent = document.getElementById(id).value;
    labelsLayer.appendChild(el);
  };
  addLbl(vA.x, vA.y - 14, 'middle', 'lblA');
  addLbl(vB.x - 10, vB.y + 30, 'start', 'lblB');
  addLbl(vC.x + 10, vC.y + 30, 'end', 'lblC');

  // Render Stored Items with Draggable Handles
  const makeHandle = (xy, colour, itemIdx, ptIdx = 0, radius = 4.5) => {
    pointsLayer.appendChild(createSVGEl('circle', {
      cx: xy.x, cy: xy.y, r: radius, fill: colour, stroke: '#fff', 'stroke-width': 1.5,
      class: 'draggable-pt', 'data-item-idx': itemIdx, 'data-pt-idx': ptIdx
    }));
  };

  items.forEach((item, itemIdx) => {
    if (item.type === 'poly') {
      const xyPts = item.data.map(p => ternToXY(p.a, p.b, p.c));
      const pts = xyPts.map(xy => `${xy.x},${xy.y}`).join(' ');
      regionsLayer.appendChild(createSVGEl('polygon', {
        points: pts, fill: item.colour, 'fill-opacity': 0.22, stroke: item.colour, 'stroke-width': 1.5
      }));
      xyPts.forEach((xy, ptIdx) => makeHandle(xy, item.colour, itemIdx, ptIdx, 4));
    } else if (item.type === 'curve') {
      const xyPts = item.data.map(p => ternToXY(p.a, p.b, p.c));
      linesLayer.appendChild(createSVGEl('path', {
        d: pointsToSmoothPath(xyPts), fill: 'none', stroke: item.colour, 'stroke-width': 2.5, 'stroke-linecap': 'round'
      }));
      xyPts.forEach((xy, ptIdx) => makeHandle(xy, item.colour, itemIdx, ptIdx, 4));
    } else if (item.type === 'line') {
      const p1 = ternToXY(item.data[0].a, item.data[0].b, item.data[0].c);
      const p2 = ternToXY(item.data[1].a, item.data[1].b, item.data[1].c);
      linesLayer.appendChild(createSVGEl('line', {
        x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, stroke: item.colour, 'stroke-width': 2, 'stroke-dasharray': '5,3'
      }));
      makeHandle(p1, item.colour, itemIdx, 0, 4.5);
      makeHandle(p2, item.colour, itemIdx, 1, 4.5);
    } else if (item.type === 'point') {
      const p = ternToXY(item.data.a, item.data.b, item.data.c);
      makeHandle(p, item.colour, itemIdx, 0, 5.5);
    } else if (item.type === 'label') {
      const p = ternToXY(item.data.a, item.data.b, item.data.c);
      const txt = createSVGEl('text', {
        x: p.x, y: p.y, 'text-anchor': 'middle', 'dominant-baseline': 'middle',
        'font-size': Math.round(13 * scale), 'font-weight': '600', fill: item.colour,
        class: 'draggable-label', 'data-item-idx': itemIdx, 'data-pt-idx': 0
      });
      txt.textContent = item.text;
      labelsLayer.appendChild(txt);
    }
  });

  // Render Pending Shapes (live smooth curve preview when in 'curve' mode)
  if (pendingLineStart) {
    const p = ternToXY(pendingLineStart.a, pendingLineStart.b, pendingLineStart.c);
    pointsLayer.appendChild(createSVGEl('circle', { cx: p.x, cy: p.y, r: 5, fill: '#f59e0b' }));
  }
  if (pendingPoly.length > 0) {
    const xyPts = pendingPoly.map(p => {
      const xy = ternToXY(p.a, p.b, p.c);
      pointsLayer.appendChild(createSVGEl('circle', { cx: xy.x, cy: xy.y, r: 4, fill: '#10b981' }));
      return xy;
    });
    if (mode === 'curve' && xyPts.length >= 2) {
      regionsLayer.appendChild(createSVGEl('path', {
        d: pointsToSmoothPath(xyPts), fill: 'none', stroke: '#10b981', 'stroke-width': 2, 'stroke-dasharray': '4,4'
      }));
    } else {
      const pts = xyPts.map(xy => `${xy.x},${xy.y}`).join(' ');
      regionsLayer.appendChild(createSVGEl('polyline', {
        points: pts, fill: 'none', stroke: '#10b981', 'stroke-width': 2, 'stroke-dasharray': '4,4'
      }));
    }
  }

  // Render Lever-Rule Feed Mixture Point (M) & Phase Split Readout
  const leverBox = document.getElementById('lever-box');
  if (leverMix && items[leverMix.lineIdx] && items[leverMix.lineIdx].type === 'line') {
    const [p1, p2] = items[leverMix.lineIdx].data;
    const t = leverMix.t;
    const mix = {
      a: p1.a * (1 - t) + p2.a * t,
      b: p1.b * (1 - t) + p2.b * t,
      c: p1.c * (1 - t) + p2.c * t
    };
    const xy = ternToXY(mix.a, mix.b, mix.c);

    // Draw diamond marker for Feed M
    pointsLayer.appendChild(createSVGEl('polygon', {
      points: `${xy.x},${xy.y - 7} ${xy.x + 7},${xy.y} ${xy.x},${xy.y + 7} ${xy.x - 7},${xy.y}`,
      fill: '#f59e0b', stroke: '#fff', 'stroke-width': 1.5
    }));
    const mLbl = createSVGEl('text', { x: xy.x, y: xy.y - 11, 'text-anchor': 'middle', 'font-size': Math.round(11 * scale), 'font-weight': 'bold', fill: '#f59e0b' });
    mLbl.textContent = 'M';
    labelsLayer.appendChild(mLbl);

    const fP1 = ((1 - t) * 100).toFixed(1);
    const fP2 = (t * 100).toFixed(1);
    const fmt = (p) => `(${(p.a*100).toFixed(1)}, ${(p.b*100).toFixed(1)}, ${(p.c*100).toFixed(1)})`;

    leverBox.innerHTML = `
      <strong>Feed M:</strong> ${fmt(mix)}<br>
      <strong>Phase 1 (P1):</strong> ${fP1}% &nbsp;${fmt(p1)}<br>
      <strong>Phase 2 (P2):</strong> ${fP2}% &nbsp;${fmt(p2)}
    `;
  } else {
    leverMix = null;
    leverBox.textContent = 'Click near any existing tie-line to place a feed mixture (M) and compute phase fractions.';
  }

  // Update Plotted Elements Sidebar List
  const list = document.getElementById('data-list');
  const fmtPt = (p) => `(${(p.a * 100).toFixed(1)}, ${(p.b * 100).toFixed(1)}, ${(p.c * 100).toFixed(1)})`;

  list.innerHTML = items.length === 0
    ? '<div class="empty-msg">No elements plotted yet</div>'
    : items.map((item, idx) => {
        const d = item.data;
        const delBtn = `<button class="danger" style="padding:2px 6px; font-size:0.75rem;" onclick="deleteItem(${idx})">✕</button>`;

        if (item.type === 'point') {
          return `<div class="data-item">
            <span><span class="badge badge-pt">PT</span> ${fmtPt(d)}</span>
            ${delBtn}
          </div>`;
        }

        if (item.type === 'label') {
          return `<div class="data-item">
            <span><span class="badge badge-label">TXT</span> "${escapeHTML(item.text)}"</span>
            ${delBtn}
          </div>`;
        }

        const badge = item.type === 'line'
          ? `<span class="badge badge-line">LINE</span> Tie-line (${idx + 1})`
          : item.type === 'curve'
          ? `<span class="badge badge-curve">CURVE</span> ${d.length}-pt binodal`
          : `<span class="badge badge-poly">AREA</span> ${d.length}-vertex region`;

        const subCoords = d.map((p, i) => `<div>P${i + 1}: ${fmtPt(p)}</div>`).join('');

        return `<div class="data-item-col">
          <div class="data-item-header"><span>${badge}</span>${delBtn}</div>
          <div class="coord-sublist">${subCoords}</div>
        </div>`;
      }).join('');
}

function downloadFile(content, filename, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = filename;
  a.click();
}

function exportCSV() {
  let csv = 'Type,A_pct,B_pct,C_pct\n';
  items.forEach(item => {
    const pts = item.type === 'point' ? [item.data] : item.data;
    pts.forEach(pt => csv += `${item.type},${(pt.a * 100).toFixed(2)},${(pt.b * 100).toFixed(2)},${(pt.c * 100).toFixed(2)}\n`);
  });
  downloadFile(csv, 'ternary_phase_data.csv', 'text/csv');
}

function exportSVG() {
  downloadFile(new XMLSerializer().serializeToString(svg), 'ternary_diagram.svg', 'image/svg+xml;charset=utf-8');
}

function exportPNG() {
  // Clone SVG and hide the interactive hover dot before exporting
  const clone = svg.cloneNode(true);
  const dot = clone.getElementById('cursor-dot');
  if (dot) dot.remove();

  // Ensure explicit width/height and system font on the serialized SVG
  const width = 600;
  const height = 560;
  clone.setAttribute('width', width);
  clone.setAttribute('height', height);
  clone.style.fontFamily = 'system-ui, -apple-system, sans-serif';

  const svgData = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  const img = new Image();
  img.onload = () => {
    const scale = 2; // 2x resolution (1200x1120) for sharp reports/slides
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;

    const ctx = canvas.getContext('2d');
    // Paint active panel background so dark/light text stays legible
    const bgColour = getComputedStyle(document.documentElement).getPropertyValue('--panel').trim() || '#1e293b';
    ctx.fillStyle = bgColour;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);
    URL.revokeObjectURL(url);

    canvas.toBlob((blob) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'ternary_diagram.png';
      a.click();
    }, 'image/png');
  };
  img.src = url;
}

function importCSV(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    const lines = e.target.result.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const colour = document.getElementById('activeColor').value;
    let lineBuffer = [];
    let polyBuffer = [];

    const flushBuffers = () => {
      if (lineBuffer.length === 2) {
        items.push({ type: 'line', colour, data: [...lineBuffer] });
      } else {
        lineBuffer.forEach(pt => items.push({ type: 'point', colour, data: pt }));
      }
      lineBuffer = [];

      if (polyBuffer.length >= 3) {
        items.push({ type: 'poly', colour, data: [...polyBuffer] });
      } else {
        polyBuffer.forEach(pt => items.push({ type: 'point', colour, data: pt }));
      }
      polyBuffer = [];
    };

    lines.forEach(row => {
      const cols = row.split(',').map(c => c.trim());
      if (cols.length < 3) return;

      // Detect whether first column is a shape type or a number
      const isTyped = isNaN(parseFloat(cols[0]));
      const type = isTyped ? cols[0].toLowerCase() : 'point';
      const offset = isTyped ? 1 : 0;

      const a = parseFloat(cols[offset]);
      const b = parseFloat(cols[offset + 1]);
      const c = parseFloat(cols[offset + 2]);

      // Skip header rows or invalid numbers
      if (isNaN(a) || isNaN(b) || isNaN(c) || (a + b + c <= 0)) return;
      const pt = clampTern({ a, b, c });

      if (type.startsWith('line') || type.startsWith('tieline')) {
        if (polyBuffer.length) flushBuffers();
        lineBuffer.push(pt);
        if (lineBuffer.length === 2) flushBuffers();
      } else if (type.startsWith('poly') || type.startsWith('region')) {
        if (lineBuffer.length) flushBuffers();
        polyBuffer.push(pt);
      } else {
        flushBuffers();
        items.push({ type: 'point', colour, data: pt });
      }
    });

    flushBuffers();
    event.target.value = ''; // Reset input so the same file can be re-imported
    render();
  };
  reader.readAsText(file);
}

function applyDiagramState(state) {
  if (!state || typeof state !== 'object' || !Array.isArray(state.items)) {
    return alert('Invalid diagram project file.');
  }

  const cleanStr = (val, fallback, maxLen = 80) =>
    typeof val === 'string' ? val.trim().slice(0, maxLen) : fallback;

  const isValidCoord = (p) =>
    p && typeof p === 'object' &&
    Number.isFinite(p.a) && Number.isFinite(p.b) && Number.isFinite(p.c);

  // Sanitise all imported items
  const allowedTypes = new Set(['point', 'line', 'curve', 'poly', 'label']);
  const sanitisedItems = [];

  for (const raw of state.items.slice(0, 500)) { // Cap max items to prevent DoS freeze
    if (!raw || !allowedTypes.has(raw.type)) continue;
    const colour = sanitiseHexColour(raw.colour);

    if (raw.type === 'point' && isValidCoord(raw.data)) {
      sanitisedItems.push({ type: 'point', colour, data: clampTern(raw.data) });
    } else if (raw.type === 'label' && isValidCoord(raw.data)) {
      const text = cleanStr(raw.text, 'Label', 100);
      sanitisedItems.push({ type: 'label', colour, text, data: { a: raw.data.a, b: raw.data.b, c: raw.data.c } });
    } else if (['line', 'curve', 'poly'].includes(raw.type) && Array.isArray(raw.data)) {
      const pts = raw.data.filter(isValidCoord).map(clampTern);
      const minPts = raw.type === 'line' ? 2 : 3;
      if (pts.length >= minPts) {
        sanitisedItems.push({ type: raw.type, colour, data: raw.type === 'line' ? pts.slice(0, 2) : pts });
      }
    }
  }

  if (typeof state.title === 'string') {
    document.getElementById('diagTitle').value = cleanStr(state.title, '', 100);
  }
  if (state.labels && typeof state.labels === 'object') {
    document.getElementById('lblA').value = cleanStr(state.labels.A, 'Component A (Top)', 50);
    document.getElementById('lblB').value = cleanStr(state.labels.B, 'Component B (Left)', 50);
    document.getElementById('lblC').value = cleanStr(state.labels.C, 'Component C (Right)', 50);
  }
  if (typeof state.showGrid === 'boolean') {
    document.getElementById('showGrid').checked = state.showGrid;
  }
  if (['0.85', '1', '1.2'].includes(String(state.fontScale))) {
    document.getElementById('fontScale').value = String(state.fontScale);
  }

  items = sanitisedItems;
  if (
    state.leverMix &&
    Number.isInteger(state.leverMix.lineIdx) &&
    items[state.leverMix.lineIdx]?.type === 'line' &&
    Number.isFinite(state.leverMix.t)
  ) {
    leverMix = {
      lineIdx: state.leverMix.lineIdx,
      t: Math.max(0, Math.min(1, state.leverMix.t))
    };
  } else {
    leverMix = null;
  }

  pendingLineStart = null;
  pendingPoly = [];
  render();
}

function exportJSON() {
  const state = {
    version: 1,
    title: document.getElementById('diagTitle').value,
    fontScale: document.getElementById('fontScale').value,
    labels: {
      A: document.getElementById('lblA').value,
      B: document.getElementById('lblB').value,
      C: document.getElementById('lblC').value
    },
    showGrid: document.getElementById('showGrid').checked,
    items,
    leverMix
  };
  downloadFile(JSON.stringify(state, null, 2), 'ternary_project.json', 'application/json');
}

function importJSON(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const state = JSON.parse(e.target.result);
      applyDiagramState(state);
    } catch (err) {
      alert('Could not read JSON file: ' + err.message);
    }
    event.target.value = '';
  };
  reader.readAsText(file);
}

const BUILTIN_PRESETS = {
  lle: {
    title: 'Water – Acetic Acid – Chloroform (25 °C)', 
    labels: { A: 'Acetic Acid', B: 'Water', C: 'Chloroform' },
    showGrid: true,
    items: [
      {
        type: 'curve', colour: '#3b82f6',
        data: [
          { a: 0.00, b: 0.98, c: 0.02 },
          { a: 0.25, b: 0.65, c: 0.10 },
          { a: 0.42, b: 0.33, c: 0.25 },
          { a: 0.22, b: 0.08, c: 0.70 },
          { a: 0.00, b: 0.01, c: 0.99 }
        ]
      },
      { type: 'line', colour: '#10b981', data: [{ a: 0.25, b: 0.65, c: 0.10 }, { a: 0.22, b: 0.08, c: 0.70 }] },
      { type: 'line', colour: '#10b981', data: [{ a: 0.12, b: 0.82, c: 0.06 }, { a: 0.10, b: 0.04, c: 0.86 }] },
      { type: 'label', colour: '#94a3b8', text: '1-Phase Homogeneous', data: { a: 0.62, b: 0.19, c: 0.19 } },
      { type: 'label', colour: '#3b82f6', text: '2-Phase (L1 + L2)', data: { a: 0.17, b: 0.42, c: 0.41 } }
    ],
    leverMix: { lineIdx: 1, t: 0.45 }
  },
  eutectic: {
    title: 'Simple Ternary Eutectic System', 
    labels: { A: 'Component A', B: 'Component B', C: 'Component C' },
    showGrid: true,
    items: [
      { type: 'curve', colour: '#f59e0b', data: [{ a: 0.60, b: 0.40, c: 0.00 }, { a: 0.45, b: 0.35, c: 0.20 }, { a: 0.33, b: 0.34, c: 0.33 }] },
      { type: 'curve', colour: '#f59e0b', data: [{ a: 0.55, b: 0.00, c: 0.45 }, { a: 0.42, b: 0.18, c: 0.40 }, { a: 0.33, b: 0.34, c: 0.33 }] },
      { type: 'curve', colour: '#f59e0b', data: [{ a: 0.00, b: 0.52, c: 0.48 }, { a: 0.18, b: 0.42, c: 0.40 }, { a: 0.33, b: 0.34, c: 0.33 }] },
      { type: 'point', colour: '#ef4444', data: { a: 0.33, b: 0.34, c: 0.33 } },
      { type: 'label', colour: '#ef4444', text: 'Ternary Eutectic (E)', data: { a: 0.25, b: 0.38, c: 0.37 } },
      { type: 'label', colour: '#f59e0b', text: 'Primary A', data: { a: 0.72, b: 0.14, c: 0.14 } },
      { type: 'label', colour: '#f59e0b', text: 'Primary B', data: { a: 0.14, b: 0.72, c: 0.14 } },
      { type: 'label', colour: '#f59e0b', text: 'Primary C', data: { a: 0.14, b: 0.14, c: 0.72 } }
    ],
    leverMix: null
  }
};

function loadPreset(key) {
  if (!key || !BUILTIN_PRESETS[key]) return;
  // Deep-clone preset so dragging points doesn't mutate the built-in template
  const clone = JSON.parse(JSON.stringify(BUILTIN_PRESETS[key]));
  applyDiagramState(clone);
  document.getElementById('presetSelect').value = '';
}

render();

