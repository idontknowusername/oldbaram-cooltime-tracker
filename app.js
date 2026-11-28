// ==========================================
// 1. 상수 및 프리셋 매핑 (밝기 140 고정)
// ==========================================
const FIXED_THRESHOLD = 140;

const PRESET_PATHS = {
  gumsung: './presets/gumsung.js',
  taesung: './presets/taesung.js',
  hyunja:  './presets/hyunja.js',
  jinsun:  './presets/jinsun.js'
};

const JOB_LABELS = {
  gumsung: '전사',
  taesung: '도적',
  hyunja:  '주술사',
  jinsun:  '도사',
  custom:  '사용자 설정'
};

const FALLBACK_DEFAULT_SLOTS = [
  { enabled: true,  label: '스킬1', maxCd: 10, color: '#3b82f6', iconData: '', fingerprints: [], gridRow: 0, gridCol: 0 },
  { enabled: true,  label: '스킬2', maxCd: 8,  color: '#2563eb', iconData: '', fingerprints: [], gridRow: 0, gridCol: 1 },
  { enabled: true,  label: '스킬3', maxCd: 6,  color: '#1d4ed8', iconData: '', fingerprints: [], gridRow: 0, gridCol: 2 },
  { enabled: true,  label: '스킬4', maxCd: 4,  color: '#4f46e5', iconData: '', fingerprints: [], gridRow: 0, gridCol: 3 },
  { enabled: false, label: '',      maxCd: 10, color: '#6366f1', iconData: '', fingerprints: [], gridRow: 1, gridCol: 0 },
  { enabled: false, label: '',      maxCd: 10, color: '#475569', iconData: '', fingerprints: [], gridRow: 1, gridCol: 1 },
  { enabled: false, label: '',      maxCd: 10, color: '#64748b', iconData: '', fingerprints: [], gridRow: 1, gridCol: 2 },
  { enabled: false, label: '',      maxCd: 10, color: '#334155', iconData: '', fingerprints: [], gridRow: 1, gridCol: 3 }
];

const SKILLS_STORAGE_KEY = 'pixel_cd_skills_v7';
const DIGITS_STORAGE_KEY = 'pixel_cd_digits_v7';
const OFFSET_STORAGE_KEY = 'pixel_cd_offset_v7';
const PRESET_STORAGE_KEY = 'pixel_cd_selected_preset_v7';

let currentJobKey = localStorage.getItem(PRESET_STORAGE_KEY) || '';
let skillSlots = loadJson(SKILLS_STORAGE_KEY) || JSON.parse(JSON.stringify(FALLBACK_DEFAULT_SLOTS));
let digitTemplates = loadJson(DIGITS_STORAGE_KEY) || [];
let timeOffsetMs = Number(localStorage.getItem(OFFSET_STORAGE_KEY)) || 0;

const loadedImages = {};
const cooldownState = {};
const flashEffects = {};
const subSecondLockUntil = {};

function loadJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function saveAllData() {
  try {
    localStorage.setItem(SKILLS_STORAGE_KEY, JSON.stringify(skillSlots));
    localStorage.setItem(DIGITS_STORAGE_KEY, JSON.stringify(digitTemplates));
    localStorage.setItem(OFFSET_STORAGE_KEY, String(timeOffsetMs));
    if (currentJobKey) {
      localStorage.setItem(PRESET_STORAGE_KEY, currentJobKey);
    }
    log('설정이 브라우저 로컬 스토리지에 저장되었습니다.');
  } catch (e) {
    log('저장 실패: ' + e.message);
  }
}

// 슬롯에 gridRow / gridCol 좌표가 없거나 겹칠 경우 안전하게 정규화
function ensureValidGridPositions() {
  const occupied = new Set();
  skillSlots.forEach((slot, idx) => {
    const hasCoords = typeof slot.gridRow === 'number' && typeof slot.gridCol === 'number' &&
                      slot.gridRow >= 0 && slot.gridRow < 8 && slot.gridCol >= 0 && slot.gridCol < 8;
    const key = hasCoords ? `${slot.gridRow},${slot.gridCol}` : '';

    if (!hasCoords || (slot.enabled && occupied.has(key))) {
      const free = findFirstEmptyCell(occupied);
      slot.gridRow = free.row;
      slot.gridCol = free.col;
    }
    if (slot.enabled) {
      occupied.add(`${slot.gridRow},${slot.gridCol}`);
    }
  });
}

function findFirstEmptyCell(occupiedSet = null) {
  const used = occupiedSet || new Set(
    skillSlots.filter(s => s.enabled).map(s => `${s.gridRow},${s.gridCol}`)
  );
  // 기본 4x2 그리드(0~1행, 0~3열) 우선 배치
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      if (!used.has(`${r},${c}`)) {
        return { row: r, col: c };
      }
    }
  }
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (!used.has(`${r},${c}`)) {
        return { row: r, col: c };
      }
    }
  }
  return { row: 0, col: 0 };
}

ensureValidGridPositions();

// ==========================================
// 2. 단계별 온보딩 네비게이션 (Step 1 ~ Step 5)
// ==========================================
let currentStep = 1;
let maxReachedStep = 1;

const stepTabs = document.querySelectorAll('.step-tab');
const stepPanels = {
  1: document.getElementById('step1Panel'),
  2: document.getElementById('step2Panel'),
  3: document.getElementById('step3Panel'),
  4: document.getElementById('step4Panel'),
  5: document.getElementById('step5Panel')
};

function goToStep(stepNum) {
  if (stepNum < 1 || stepNum > 5) return;
  currentStep = stepNum;
  if (stepNum > maxReachedStep) {
    maxReachedStep = stepNum;
  }

  Object.keys(stepPanels).forEach(k => {
    const num = Number(k);
    stepPanels[num].classList.toggle('active', num === currentStep);
  });

  stepTabs.forEach(tab => {
    const s = Number(tab.dataset.step);
    tab.disabled = s > maxReachedStep;
    tab.classList.toggle('active', s === currentStep);
    tab.classList.toggle('completed', s < currentStep);
  });

  if (currentStep === 3) {
    syncStep3CaptureGuardUI();
  } else if (currentStep === 4) {
    updateCropCanvas();
  } else if (currentStep === 5) {
    renderPlacementBoard();
  }
}

stepTabs.forEach(tab => {
  tab.addEventListener('click', () => {
    const target = Number(tab.dataset.step);
    if (target <= maxReachedStep) {
      goToStep(target);
    }
  });
});

document.querySelectorAll('[data-goto-step]').forEach(btn => {
  btn.addEventListener('click', () => {
    const target = Number(btn.dataset.gotoStep);
    goToStep(target);
  });
});

// ==========================================
// 3. 직업 선택 및 외부 프리셋(.js) 동적 로더
// ==========================================
const presetSourceTextEl = document.getElementById('presetSourceText');
const jobCards = document.querySelectorAll('.job-card');

function updateJobSelectionUI(jobKey) {
  jobCards.forEach(card => {
    card.classList.toggle('selected', card.dataset.job === jobKey);
  });
  presetSourceTextEl.textContent = JOB_LABELS[jobKey] || '미선택';
}

function loadExternalPreset(presetKey, onSuccess) {
  const url = PRESET_PATHS[presetKey];
  if (!url) return;

  presetSourceTextEl.textContent = `${JOB_LABELS[presetKey] || presetKey} 로딩 중...`;
  window.LOADED_PRESET = null;

  const oldScript = document.getElementById('dynamic-preset-script');
  if (oldScript) oldScript.remove();

  const script = document.createElement('script');
  script.id = 'dynamic-preset-script';
  script.src = url;

  script.onload = () => {
    if (window.LOADED_PRESET && typeof window.LOADED_PRESET === 'object') {
      currentJobKey = presetKey;
      applyImportedData(window.LOADED_PRESET, JOB_LABELS[presetKey] || presetKey);
      updateJobSelectionUI(presetKey);
      if (typeof onSuccess === 'function') onSuccess();
    } else {
      presetSourceTextEl.textContent = `형식 오류 (${url})`;
      alert(`${url} 파일 내부에 window.LOADED_PRESET = { ... } 정의가 없습니다.`);
    }
  };

  script.onerror = () => {
    presetSourceTextEl.textContent = `파일 없음 (${url})`;
    log(`프리셋 로드 실패: ${url}`);
    alert(`프리셋 파일(${url})을 찾을 수 없습니다.\npresets 폴더 안에 ${presetKey}.js 파일이 있는지 확인해 주세요.`);
  };

  document.body.appendChild(script);
}

function applyImportedData(parsed, sourceName = '프리셋') {
  if (Array.isArray(parsed.digits)) {
    digitTemplates = parsed.digits;
  }
  if (Array.isArray(parsed.slots) && parsed.slots.length === 8) {
    skillSlots = parsed.slots;
  }
  if (typeof parsed.timeOffsetMs === 'number') {
    timeOffsetMs = parsed.timeOffsetMs;
    syncOffsetSliderUI();
  }
  ensureValidGridPositions();
  syncLoadedImages();
  renderPlacementBoard();
  renderSkillEditor();
  renderRegisteredOcrList();
  updateDigitCountLabel();
  saveAllData();
  presetSourceTextEl.textContent = sourceName;
  log(`[${sourceName}] 프리셋 적용 완료 (숫자 템플릿 ${digitTemplates.length}개)`);
}

jobCards.forEach(card => {
  card.addEventListener('click', () => {
    const jobKey = card.dataset.job;
    loadExternalPreset(jobKey, () => {
      // 이미 화면 공유 중인 경우 바로 Step 3 또는 Step 5로 이동 가능하도록 설정
      if (sourceVideo.srcObject) {
        goToStep(maxReachedStep >= 5 ? 5 : 3);
      } else {
        goToStep(2);
      }
    });
  });
});

document.getElementById('reloadPresetBtn').addEventListener('click', () => {
  if (currentJobKey && PRESET_PATHS[currentJobKey]) {
    loadExternalPreset(currentJobKey);
  } else {
    alert('먼저 직업을 선택해 주세요.');
  }
});

// 초기 로드 시 저장된 직업 표시만 반영 (첫 화면은 Step 1 직업 선택부터 안내)
if (currentJobKey && JOB_LABELS[currentJobKey]) {
  updateJobSelectionUI(currentJobKey);
}

// ==========================================
// 4. 자유 배치 보드 (2D Drag & Drop 개인화)
// ==========================================
const placementGridEl = document.getElementById('placementGrid');
const inactiveTrayEl = document.getElementById('inactiveTray');
let draggedSlotIdx = null;

function createSkillTileElement(slot, idx) {
  const tile = document.createElement('div');
  tile.className = 'skill-tile';
  tile.draggable = true;
  tile.dataset.slotIdx = idx;

  if (slot.iconData) {
    tile.style.backgroundImage = `url('${slot.iconData}')`;
  } else {
    tile.style.backgroundColor = slot.color || '#334155';
  }

  const labelEl = document.createElement('div');
  labelEl.className = 'skill-tile-label';
  labelEl.textContent = slot.label || `스킬${idx + 1}`;
  tile.appendChild(labelEl);

  if (slot.enabled) {
    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'skill-tile-remove';
    removeBtn.title = '오버레이에서 숨기기';
    removeBtn.textContent = '×';
    removeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      skillSlots[idx].enabled = false;
      saveAllData();
      renderPlacementBoard();
      syncPipWindowSize();
    });
    tile.appendChild(removeBtn);
  } else {
    tile.title = '보드로 드래그하거나 클릭하여 활성화';
    tile.addEventListener('click', () => {
      const free = findFirstEmptyCell();
      skillSlots[idx].enabled = true;
      skillSlots[idx].gridRow = free.row;
      skillSlots[idx].gridCol = free.col;
      saveAllData();
      renderPlacementBoard();
      syncPipWindowSize();
    });
  }

  tile.addEventListener('dragstart', (e) => {
    draggedSlotIdx = idx;
    tile.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(idx));
  });

  tile.addEventListener('dragend', () => {
    draggedSlotIdx = null;
    tile.classList.remove('dragging');
    document.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
  });

  return tile;
}

function renderPlacementBoard() {
  ensureValidGridPositions();
  placementGridEl.innerHTML = '';
  inactiveTrayEl.innerHTML = '';

  // 현재 사용 중인 최대 행을 기준으로 여유 행을 더해 동적 행 수 결정 (최소 3행, 최대 8행)
  let maxUsedRow = 0;
  skillSlots.forEach(s => {
    if (s.enabled && typeof s.gridRow === 'number' && s.gridRow > maxUsedRow) {
      maxUsedRow = s.gridRow;
    }
  });
  const totalRows = Math.min(8, Math.max(3, maxUsedRow + 2));

  // 빠른 조회를 위한 (row, col) -> slotIdx 맵
  const cellMap = new Map();
  skillSlots.forEach((slot, idx) => {
    if (slot.enabled) {
      cellMap.set(`${slot.gridRow},${slot.gridCol}`, idx);
    }
  });

  for (let r = 0; r < totalRows; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = document.createElement('div');
      cell.className = 'grid-cell';
      cell.dataset.row = r;
      cell.dataset.col = c;

      const occupantIdx = cellMap.get(`${r},${c}`);
      if (occupantIdx !== undefined) {
        cell.appendChild(createSkillTileElement(skillSlots[occupantIdx], occupantIdx));
      } else {
        const coordHint = document.createElement('span');
        coordHint.className = 'grid-cell-coord';
        coordHint.textContent = `${r + 1}-${c + 1}`;
        cell.appendChild(coordHint);
      }

      cell.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        cell.classList.add('drag-over');
      });

      cell.addEventListener('dragleave', () => {
        cell.classList.remove('drag-over');
      });

      cell.addEventListener('drop', (e) => {
        e.preventDefault();
        cell.classList.remove('drag-over');
        const idx = draggedSlotIdx !== null ? draggedSlotIdx : Number(e.dataTransfer.getData('text/plain'));
        if (isNaN(idx) || !skillSlots[idx]) return;

        const targetRow = Number(cell.dataset.row);
        const targetCol = Number(cell.dataset.col);
        const existingIdx = cellMap.get(`${targetRow},${targetCol}`);

        const draggedSlot = skillSlots[idx];
        const prevRow = draggedSlot.gridRow;
        const prevCol = draggedSlot.gridCol;
        const wasEnabled = draggedSlot.enabled;

        if (existingIdx !== undefined && existingIdx !== idx) {
          // 이미 다른 스킬이 있는 칸에 드롭하면 두 스킬의 위치를 맞교환
          if (wasEnabled) {
            skillSlots[existingIdx].gridRow = prevRow;
            skillSlots[existingIdx].gridCol = prevCol;
          } else {
            const free = findFirstEmptyCell();
            skillSlots[existingIdx].gridRow = free.row;
            skillSlots[existingIdx].gridCol = free.col;
          }
        }

        draggedSlot.enabled = true;
        draggedSlot.gridRow = targetRow;
        draggedSlot.gridCol = targetCol;

        saveAllData();
        renderPlacementBoard();
        syncPipWindowSize();
      });

      placementGridEl.appendChild(cell);
    }
  }

  // 비활성 스킬 보관함 렌더링
  const inactiveIndices = skillSlots
    .map((slot, idx) => ({ slot, idx }))
    .filter(item => !item.slot.enabled);

  if (inactiveIndices.length === 0) {
    const hint = document.createElement('span');
    hint.className = 'tray-empty-hint';
    hint.textContent = '모든 스킬이 보드에 배치되어 있습니다. 숨길 스킬을 이곳으로 드래그하세요.';
    inactiveTrayEl.appendChild(hint);
  } else {
    inactiveIndices.forEach(({ slot, idx }) => {
      inactiveTrayEl.appendChild(createSkillTileElement(slot, idx));
    });
  }
}

inactiveTrayEl.addEventListener('dragover', (e) => {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  inactiveTrayEl.classList.add('drag-over');
});

inactiveTrayEl.addEventListener('dragleave', () => {
  inactiveTrayEl.classList.remove('drag-over');
});

inactiveTrayEl.addEventListener('drop', (e) => {
  e.preventDefault();
  inactiveTrayEl.classList.remove('drag-over');
  const idx = draggedSlotIdx !== null ? draggedSlotIdx : Number(e.dataTransfer.getData('text/plain'));
  if (isNaN(idx) || !skillSlots[idx]) return;

  skillSlots[idx].enabled = false;
  saveAllData();
  renderPlacementBoard();
  syncPipWindowSize();
});

// ==========================================
// 5. 고정밀 도트 비트맵 비전 알고리즘 (밝기 140 고정)
// ==========================================
function getBinaryMatrix(canvas) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const data = ctx.getImageData(0, 0, w, h).data;
  const mat = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    mat[i] = data[i * 4] < 128 ? 1 : 0;
  }
  return { w, h, mat };
}

function segmentHorizontalRows(bin) {
  const { w, h, mat } = bin;
  const rows = [];
  let inRow = false;
  let startY = 0;

  for (let y = 0; y < h; y++) {
    let blackCount = 0;
    const rowOffset = y * w;
    for (let x = 0; x < w; x++) {
      blackCount += mat[rowOffset + x];
    }
    if (blackCount > 0 && !inRow) {
      inRow = true;
      startY = y;
    } else if (blackCount === 0 && inRow) {
      inRow = false;
      if (y - startY >= 5) rows.push({ y1: startY, y2: y - 1 });
    }
  }
  if (inRow && h - startY >= 5) rows.push({ y1: startY, y2: h - 1 });
  return rows;
}

function segmentVerticalBlobs(bin, y1, y2) {
  const { w, mat } = bin;
  const blobs = [];
  let inBlob = false;
  let startX = 0;

  for (let x = 0; x < w; x++) {
    let blackCount = 0;
    for (let y = y1; y <= y2; y++) {
      blackCount += mat[y * w + x];
    }
    if (blackCount > 0 && !inBlob) {
      inBlob = true;
      startX = x;
    } else if (blackCount === 0 && inBlob) {
      inBlob = false;
      blobs.push({ x1: startX, x2: x - 1 });
    }
  }
  if (inBlob) blobs.push({ x1: startX, x2: w - 1 });
  return blobs;
}

function extractTightPattern(bin, x1, y1, x2, y2) {
  const { w, mat } = bin;
  let minX = x2, maxX = x1, minY = y2, maxY = y1;
  let hasPixel = false;

  for (let y = y1; y <= y2; y++) {
    for (let x = x1; x <= x2; x++) {
      if (mat[y * w + x] === 1) {
        hasPixel = true;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (!hasPixel) return null;

  const pw = maxX - minX + 1;
  const ph = maxY - minY + 1;
  const bits = new Array(pw * ph);
  let idx = 0;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      bits[idx++] = mat[y * w + x];
    }
  }
  return { w: pw, h: ph, bits };
}

function splitSkillAndNumberRegion(bin, row) {
  const blobs = segmentVerticalBlobs(bin, row.y1, row.y2);
  if (blobs.length < 2) return null;

  let maxGap = -1;
  let splitIdx = -1;
  for (let i = 0; i < blobs.length - 1; i++) {
    const gap = blobs[i + 1].x1 - blobs[i].x2;
    if (gap > maxGap) {
      maxGap = gap;
      splitIdx = i;
    }
  }
  if (splitIdx < 0) return null;

  const skillBlobs = blobs.slice(0, splitIdx + 1);
  const numBlobs = blobs.slice(splitIdx + 1);

  const skillPattern = extractTightPattern(
    bin,
    skillBlobs[0].x1,
    row.y1,
    skillBlobs[skillBlobs.length - 1].x2,
    row.y2
  );

  const digitGlyphs = numBlobs
    .map(b => extractTightPattern(bin, b.x1, row.y1, b.x2, row.y2))
    .filter(Boolean);

  return { skillPattern, digitGlyphs, row };
}

function matchSkillFingerprint(patA, patB) {
  if (!patA || !patB) return 0;
  if (Math.abs(patA.w - patB.w) > 3 || Math.abs(patA.h - patB.h) > 3) return 0;

  let bestDice = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      let intersection = 0;
      let countA = 0;
      let countB = 0;

      for (let y = 0; y < patA.h; y++) {
        for (let x = 0; x < patA.w; x++) {
          const valA = patA.bits[y * patA.w + x];
          if (valA === 1) countA++;

          const bx = x + dx;
          const by = y + dy;
          if (bx >= 0 && bx < patB.w && by >= 0 && by < patB.h) {
            const valB = patB.bits[by * patB.w + bx];
            if (valA === 1 && valB === 1) intersection++;
          }
        }
      }

      for (let i = 0; i < patB.bits.length; i++) {
        if (patB.bits[i] === 1) countB++;
      }

      if (countA + countB > 0) {
        const dice = (2 * intersection) / (countA + countB);
        if (dice > bestDice) bestDice = dice;
      }
    }
  }
  return bestDice;
}

function matchDigitStrict(glyph, tmpl) {
  if (!glyph || !tmpl) return 0;
  if (Math.abs(glyph.w - tmpl.w) > 1 || Math.abs(glyph.h - tmpl.h) > 1) return 0;

  const w = Math.min(glyph.w, tmpl.w);
  const h = Math.min(glyph.h, tmpl.h);

  let weightedMatch = 0;
  let weightedTotal = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = glyph.bits[y * glyph.w + x];
      const b = tmpl.bits[y * tmpl.w + x];

      let weight = (a === 1 || b === 1) ? 3.0 : 0.5;
      if (x >= Math.floor(w * 0.5) && y < Math.ceil(h * 0.5)) {
        weight *= 2.0;
      }

      weightedTotal += weight;
      if (a === b) weightedMatch += weight;
    }
  }
  return weightedTotal > 0 ? (weightedMatch / weightedTotal) : 0;
}

function patternToCanvas(pat) {
  const c = document.createElement('canvas');
  c.width = pat.w;
  c.height = pat.h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(pat.w, pat.h);
  for (let i = 0; i < pat.bits.length; i++) {
    const v = pat.bits[i] === 1 ? 0 : 255;
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// ==========================================
// 6. 실시간 비전 분석 및 1초 이하 순수 JS 타이머 엔진
// ==========================================
const perfTextEl = document.getElementById('perfText');

function getSlotFingerprints(slot) {
  if (Array.isArray(slot.fingerprints)) return slot.fingerprints;
  if (slot.fingerprint) return [slot.fingerprint];
  return [];
}

function processFrameVision() {
  if (!sourceVideo.srcObject || roi.w < 10 || roi.h < 10) return;

  const t0 = performance.now();
  const bin = getBinaryMatrix(cropCanvas);
  const rows = segmentHorizontalRows(bin);

  const detectedSlots = new Set();
  const now = Date.now();

  for (const row of rows) {
    const parsed = splitSkillAndNumberRegion(bin, row);
    if (!parsed || !parsed.skillPattern) continue;

    let bestSlotIdx = -1;
    let bestScore = 0.84;

    skillSlots.forEach((slot, idx) => {
      if (!slot.enabled) return;
      const fpList = getSlotFingerprints(slot);
      for (const fp of fpList) {
        const score = matchSkillFingerprint(parsed.skillPattern, fp);
        if (score >= bestScore) {
          bestScore = score;
          bestSlotIdx = idx;
        }
      }
    });

    if (bestSlotIdx === -1) continue;

    let numStr = '';
    for (const glyph of parsed.digitGlyphs) {
      let bestChar = '';
      let bestDigitScore = 0.91;
      for (const tmpl of digitTemplates) {
        const s = matchDigitStrict(glyph, tmpl);
        if (s >= bestDigitScore) {
          bestDigitScore = s;
          bestChar = tmpl.char;
        }
      }
      if (bestChar >= '0' && bestChar <= '9') {
        numStr += bestChar;
      }
    }

    if (numStr.length > 0) {
      const sec = parseInt(numStr, 10);
      if (sec > 0 && sec <= 999) {
        detectedSlots.add(bestSlotIdx);
        syncCooldownSmoothly(bestSlotIdx, sec, now);
      }
    }
  }

  updateCooldownTimers(now);

  Object.keys(cooldownState).forEach(key => {
    const idx = Number(key);
    const state = cooldownState[idx];
    if (!state) return;

    // 1초 이하(isSubSecond) 구간에서는 OCR 감지 여부에 의존하지 않고 순수 JS 연산으로만 카운트다운 및 종료
    if (state.isSubSecond) return;

    const remainMs = (state.baseEndTime + timeOffsetMs) - now;
    if (remainMs <= 1000) {
      state.isSubSecond = true;
      return;
    }

    if (!detectedSlots.has(idx) && now - state.lastSeen > 250) {
      delete cooldownState[idx];
      flashEffects[idx] = now + 320;
    }
  });

  const dt = performance.now() - t0;
  perfTextEl.textContent = `${dt.toFixed(2)} ms`;
}

// 1초 이하 구간 진입 판정 및 타이밍 보정 기반 순수 JS 쿨타임 종료/애니메이션 처리
function updateCooldownTimers(now = Date.now()) {
  Object.keys(cooldownState).forEach(key => {
    const idx = Number(key);
    const state = cooldownState[idx];
    if (!state) return;

    const adjustedEndTime = state.baseEndTime + timeOffsetMs;
    const remainMs = adjustedEndTime - now;

    if (remainMs <= 1000 && !state.isSubSecond) {
      state.isSubSecond = true;
    }

    if (remainMs <= 0) {
      subSecondLockUntil[idx] = Math.max(state.baseEndTime + 300, now + 300);
      delete cooldownState[idx];
      flashEffects[idx] = now + 320;
      log(`[완료] ${skillSlots[idx]?.label || '슬롯' + (idx + 1)} 쿨타임 종료`);
    }
  });
}

function syncCooldownSmoothly(slotIdx, reportedSec, now) {
  const slot = skillSlots[slotIdx];
  if (!slot) return;

  if (reportedSec > 1 && subSecondLockUntil[slotIdx]) {
    delete subSecondLockUntil[slotIdx];
  }

  const prev = cooldownState[slotIdx];

  // 타이밍 보정이 반영된 JS 연산으로 쿨타임이 종료된 직후 화면에 남아있는 '1초' 잔상 재인식 방지
  if (!prev && reportedSec <= 1 && subSecondLockUntil[slotIdx] && now < subSecondLockUntil[slotIdx]) {
    return;
  }

  // 이미 1초 이하 순수 JS 타이머 모드에 진입한 경우 OCR 개입 차단 (새 쿨타임 > 2초 재시작 제외)
  if (prev && prev.isSubSecond) {
    if (reportedSec > 2 && reportedSec > prev.lastReportedSec) {
      // 스킬 재사용으로 인한 신규 쿨타임 시작으로 진행
    } else {
      if (reportedSec === 1 && prev.lastReportedSec > 1) {
        prev.lastReportedSec = 1;
        prev.baseEndTime = now + 1000;
      }
      return;
    }
  }

  if (prev && reportedSec > prev.lastReportedSec && (reportedSec - prev.lastReportedSec) <= 2) {
    prev.lastSeen = now;
    return;
  }

  if (!prev || reportedSec > prev.lastReportedSec) {
    const totalDuration = Math.max(slot.maxCd, reportedSec) * 1000;
    cooldownState[slotIdx] = {
      lastReportedSec: reportedSec,
      baseEndTime: now + reportedSec * 1000,
      duration: totalDuration,
      lastSeen: now,
      isSubSecond: reportedSec <= 1
    };
    log(`[시작] ${slot.label || '슬롯' + (slotIdx + 1)} → ${reportedSec}초`);
    return;
  }

  if (reportedSec < prev.lastReportedSec) {
    prev.lastReportedSec = reportedSec;
    prev.baseEndTime = now + reportedSec * 1000;
    prev.lastSeen = now;
    if (reportedSec <= 1) prev.isSubSecond = true;
    return;
  }

  prev.lastSeen = now;
}

// ==========================================
// 7. OCR 설정 모달(단일 화면) 및 스킬 슬롯 세부 설정 모달 제어
// ==========================================
const ocrModal = document.getElementById('ocrModal');
const slotModal = document.getElementById('slotModal');
const modalCropCanvas = document.getElementById('modalCropPreview');
const modalCropCtx = modalCropCanvas.getContext('2d');

function openOcrModal() {
  ocrModal.classList.add('open');
  syncModalCropPreview();
  updateDetectedRowsUI();
  renderRegisteredOcrList();
  renderUnlearnedGlyphEmptyState();
}

function closeOcrModal() {
  ocrModal.classList.remove('open');
  stopDigitScanMode();
}

function openSlotModal() {
  renderSkillEditor();
  slotModal.classList.add('open');
}

function closeSlotModal() {
  slotModal.classList.remove('open');
}

document.getElementById('openOcrModalBtn').addEventListener('click', openOcrModal);
document.getElementById('closeOcrModalBtn').addEventListener('click', closeOcrModal);
document.getElementById('openSlotModalBtn').addEventListener('click', openSlotModal);
document.getElementById('closeSlotModalBtn').addEventListener('click', closeSlotModal);

ocrModal.addEventListener('click', (e) => {
  if (e.target === ocrModal) closeOcrModal();
});

slotModal.addEventListener('click', (e) => {
  if (e.target === slotModal) closeSlotModal();
});

document.getElementById('modalGoToCropBtn').addEventListener('click', () => {
  closeOcrModal();
  goToStep(3);
});

function syncModalCropPreview() {
  if (!ocrModal.classList.contains('open')) return;
  if (cropCanvas.width > 0 && cropCanvas.height > 0) {
    modalCropCanvas.width = cropCanvas.width;
    modalCropCanvas.height = cropCanvas.height;
    modalCropCtx.drawImage(cropCanvas, 0, 0);
  }
}

// 감지된 줄 스캔 및 멀티 스킬 OCR 등록
const detectedRowsBox = document.getElementById('detectedRowsBox');

function updateDetectedRowsUI() {
  if (!sourceVideo.srcObject || roi.w < 10 || roi.h < 10) return;

  const bin = getBinaryMatrix(cropCanvas);
  const rows = segmentHorizontalRows(bin);
  detectedRowsBox.innerHTML = '';

  if (rows.length === 0) {
    detectedRowsBox.innerHTML = '<div style="color:var(--text-muted); font-size:12px; padding:8px;">감지된 텍스트 줄이 없습니다. 게임에서 쿨타임 텍스트가 떠 있을 때 다시 스캔해 주세요.</div>';
    return;
  }

  rows.forEach((row, rIdx) => {
    const parsed = splitSkillAndNumberRegion(bin, row);
    if (!parsed || !parsed.skillPattern) return;

    const item = document.createElement('div');
    item.className = 'row-item';

    const preview = document.createElement('div');
    preview.className = 'row-item-preview';
    preview.innerHTML = `<span>줄 #${rIdx + 1} (${parsed.skillPattern.w}×${parsed.skillPattern.h})</span>`;
    preview.appendChild(patternToCanvas(parsed.skillPattern));

    const actions = document.createElement('div');
    actions.className = 'row-item-actions';

    const select = document.createElement('select');
    skillSlots.forEach((slot, sIdx) => {
      const opt = document.createElement('option');
      opt.value = sIdx;
      const cnt = getSlotFingerprints(slot).length;
      opt.textContent = `슬롯 ${sIdx + 1}: ${slot.label || '(이름없음)'} [OCR ${cnt}개]`;
      select.appendChild(opt);
    });

    skillSlots.forEach((slot, sIdx) => {
      const fpList = getSlotFingerprints(slot);
      if (fpList.some(fp => matchSkillFingerprint(parsed.skillPattern, fp) >= 0.84)) {
        select.value = sIdx;
      }
    });

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-primary btn-xs';
    btn.textContent = 'OCR 추가 등록';
    btn.onclick = () => {
      const targetIdx = Number(select.value);
      const slot = skillSlots[targetIdx];
      if (!Array.isArray(slot.fingerprints)) {
        slot.fingerprints = slot.fingerprint ? [slot.fingerprint] : [];
        delete slot.fingerprint;
      }
      const isDup = slot.fingerprints.some(fp => matchSkillFingerprint(parsed.skillPattern, fp) >= 0.96);
      if (!isDup) {
        if (slot.fingerprints.length >= 3) slot.fingerprints.shift();
        slot.fingerprints.push(parsed.skillPattern);
      }
      saveAllData();
      renderSkillEditor();
      updateDetectedRowsUI();
      renderRegisteredOcrList();
      log(`슬롯 ${targetIdx + 1}(${slot.label}) OCR 등록 완료 (총 ${slot.fingerprints.length}개)`);
    };

    actions.appendChild(select);
    actions.appendChild(btn);
    item.appendChild(preview);
    item.appendChild(actions);
    detectedRowsBox.appendChild(item);
  });
}

document.getElementById('scanRowsBtn').addEventListener('click', updateDetectedRowsUI);

// ==========================================
// 7-1. 이미 등록된 OCR(스킬 & 숫자) 확인 및 선택 삭제
// ==========================================
const registeredOcrListEl = document.getElementById('registeredOcrList');
const selectAllOcrBtn = document.getElementById('selectAllOcrBtn');
const deleteSelectedOcrBtn = document.getElementById('deleteSelectedOcrBtn');

function updateDeleteSelectedOcrBtnState() {
  const checkedCount = registeredOcrListEl.querySelectorAll('input[type="checkbox"]:checked').length;
  deleteSelectedOcrBtn.disabled = checkedCount === 0;
  deleteSelectedOcrBtn.textContent = checkedCount > 0 ? `선택 삭제 (${checkedCount}개)` : '선택 삭제';
}

function renderRegisteredOcrList() {
  if (!registeredOcrListEl) return;
  registeredOcrListEl.innerHTML = '';

  const entries = [];

  // 스킬 슬롯별 등록된 OCR만 수집 (숫자는 하단 ⑤에서 관리/초기화)
  skillSlots.forEach((slot, slotIdx) => {
    const fpList = getSlotFingerprints(slot);
    fpList.forEach((fp, fpIdx) => {
      entries.push({
        slotIdx,
        fpIdx,
        title: `${slot.label || '슬롯' + (slotIdx + 1)}`,
        pattern: fp
      });
    });
  });

  if (entries.length === 0) {
    registeredOcrListEl.innerHTML = '<div style="color:var(--text-muted); font-size:12px; padding:6px; grid-column: 1 / -1;">현재 등록된 스킬 OCR 데이터가 없습니다.</div>';
    updateDeleteSelectedOcrBtnState();
    return;
  }

  entries.forEach((entry) => {
    const card = document.createElement('label');
    card.className = 'registered-ocr-card';

    const left = document.createElement('div');
    left.className = 'registered-ocr-left';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.dataset.slotIdx = entry.slotIdx;
    cb.dataset.fpIdx = entry.fpIdx;

    cb.addEventListener('change', () => {
      card.classList.toggle('checked', cb.checked);
      updateDeleteSelectedOcrBtnState();
    });

    const titleEl = document.createElement('span');
    titleEl.className = 'registered-ocr-title';
    titleEl.textContent = entry.title;

    left.appendChild(cb);
    left.appendChild(titleEl);
    card.appendChild(left);
    card.appendChild(patternToCanvas(entry.pattern));

    registeredOcrListEl.appendChild(card);
  });

  updateDeleteSelectedOcrBtnState();
}

selectAllOcrBtn.addEventListener('click', () => {
  const boxes = Array.from(registeredOcrListEl.querySelectorAll('input[type="checkbox"]'));
  if (boxes.length === 0) return;
  const allChecked = boxes.every(cb => cb.checked);
  boxes.forEach(cb => {
    cb.checked = !allChecked;
    cb.closest('.registered-ocr-card')?.classList.toggle('checked', cb.checked);
  });
  updateDeleteSelectedOcrBtnState();
});

deleteSelectedOcrBtn.addEventListener('click', () => {
  const checkedBoxes = Array.from(registeredOcrListEl.querySelectorAll('input[type="checkbox"]:checked'));
  if (checkedBoxes.length === 0) return;

  const skillToRemove = new Map();

  checkedBoxes.forEach(cb => {
    const sIdx = Number(cb.dataset.slotIdx);
    const fIdx = Number(cb.dataset.fpIdx);
    if (!skillToRemove.has(sIdx)) skillToRemove.set(sIdx, new Set());
    skillToRemove.get(sIdx).add(fIdx);
  });

  skillToRemove.forEach((fpSet, sIdx) => {
    const slot = skillSlots[sIdx];
    const currentList = getSlotFingerprints(slot);
    slot.fingerprints = currentList.filter((_, i) => !fpSet.has(i));
    delete slot.fingerprint;
  });

  saveAllData();
  renderSkillEditor();
  updateDetectedRowsUI();
  renderRegisteredOcrList();
  log(`선택한 스킬 OCR 데이터 ${checkedBoxes.length}개를 삭제했습니다.`);
});

// ==========================================
// 7-2. 숫자(0~9) 10초 스캔모드 학습기
// ==========================================
const glyphListEl = document.getElementById('glyphList');
const digitCountTextEl = document.getElementById('digitCountText');
const startDigitScanBtn = document.getElementById('startDigitScanBtn');
let extractedCandidateGlyphs = [];
let digitScanIntervalId = null;
let digitScanRemainSec = 0;

function updateDigitCountLabel() {
  const chars = digitTemplates.map(t => t.char).join(', ');
  digitCountTextEl.textContent = `${digitTemplates.length}개 (${chars || '없음'})`;
}
updateDigitCountLabel();

function renderUnlearnedGlyphEmptyState() {
  if (extractedCandidateGlyphs.length === 0) {
    glyphListEl.innerHTML = '<span style="color:var(--text-muted); font-size:12px;">[스캔모드 시작]을 누른 뒤 게임에서 스킬을 사용하면 학습되지 않은 숫자 템플릿이 이곳에 자동으로 표시됩니다.</span>';
  }
}

function appendUnlearnedGlyphCard(g, idx) {
  // 안내 문구가 있다면 제거
  if (extractedCandidateGlyphs.length === 1) {
    glyphListEl.innerHTML = '';
  }

  const card = document.createElement('div');
  card.className = 'glyph-card';
  card.appendChild(patternToCanvas(g));

  const inp = document.createElement('input');
  inp.type = 'text';
  inp.maxLength = 1;
  inp.placeholder = '?';
  inp.dataset.gidx = idx;

  card.appendChild(inp);
  glyphListEl.appendChild(card);
}

function scanOnceForUnlearnedDigits() {
  if (!sourceVideo.srcObject || roi.w < 10 || roi.h < 10) return;
  updateCropCanvas();

  const bin = getBinaryMatrix(cropCanvas);
  const rows = segmentHorizontalRows(bin);

  rows.forEach(row => {
    const parsed = splitSkillAndNumberRegion(bin, row);
    if (!parsed) return;
    parsed.digitGlyphs.forEach(g => {
      // 이미 학습된 숫자 템플릿에 존재하는지 확인
      const alreadyLearned = digitTemplates.some(tmpl => matchDigitStrict(g, tmpl) >= 0.94);
      if (alreadyLearned) return;

      // 현재 스캔 목록에 이미 추가된 미학습 템플릿인지 확인
      const alreadyQueued = extractedCandidateGlyphs.some(ex => matchDigitStrict(ex, g) >= 0.96);
      if (alreadyQueued) return;

      extractedCandidateGlyphs.push(g);
      appendUnlearnedGlyphCard(g, extractedCandidateGlyphs.length - 1);
    });
  });
}

function stopDigitScanMode() {
  if (digitScanIntervalId) {
    clearInterval(digitScanIntervalId);
    digitScanIntervalId = null;
  }
  digitScanRemainSec = 0;
  startDigitScanBtn.disabled = false;
  startDigitScanBtn.textContent = '스캔모드 시작';
}

startDigitScanBtn.addEventListener('click', () => {
  if (digitScanIntervalId) return;

  digitScanRemainSec = 10;
  startDigitScanBtn.disabled = true;
  startDigitScanBtn.textContent = `스캔모드(${digitScanRemainSec}sec)`;

  // 시작 즉시 1회 스캔 수행
  scanOnceForUnlearnedDigits();

  digitScanIntervalId = setInterval(() => {
    digitScanRemainSec--;
    if (digitScanRemainSec > 0) {
      startDigitScanBtn.textContent = `스캔모드(${digitScanRemainSec}sec)`;
      scanOnceForUnlearnedDigits();
    } else {
      scanOnceForUnlearnedDigits();
      stopDigitScanMode();
      renderUnlearnedGlyphEmptyState();
    }
  }, 1000);
});

document.getElementById('saveGlyphsBtn').addEventListener('click', () => {
  let added = 0;
  const savedIndices = new Set();

  glyphListEl.querySelectorAll('input').forEach(inp => {
    const val = inp.value.trim();
    const idx = Number(inp.dataset.gidx);
    if (val >= '0' && val <= '9' && extractedCandidateGlyphs[idx]) {
      const pat = extractedCandidateGlyphs[idx];
      const isDup = digitTemplates.some(t => t.char === val && matchDigitStrict(t, pat) >= 0.97);
      if (!isDup) {
        digitTemplates.push({ char: val, w: pat.w, h: pat.h, bits: pat.bits });
        added++;
      }
      savedIndices.add(idx);
    }
  });

  // 저장 완료된 후보들은 미학습 목록에서 제거하고 남은 미입력 카드만 재구성
  extractedCandidateGlyphs = extractedCandidateGlyphs.filter((_, i) => !savedIndices.has(i));
  glyphListEl.innerHTML = '';
  if (extractedCandidateGlyphs.length === 0) {
    renderUnlearnedGlyphEmptyState();
  } else {
    const copy = [...extractedCandidateGlyphs];
    extractedCandidateGlyphs = [];
    copy.forEach((g) => {
      extractedCandidateGlyphs.push(g);
      appendUnlearnedGlyphCard(g, extractedCandidateGlyphs.length - 1);
    });
  }

  saveAllData();
  updateDigitCountLabel();
  renderRegisteredOcrList();
  log(`신규 숫자 OCR 템플릿 ${added}개 추가 저장 완료 (총 ${digitTemplates.length}개)`);
});

document.getElementById('clearGlyphsBtn').addEventListener('click', () => {
  digitTemplates = [];
  extractedCandidateGlyphs = [];
  glyphListEl.innerHTML = '';
  renderUnlearnedGlyphEmptyState();
  saveAllData();
  updateDigitCountLabel();
  renderRegisteredOcrList();
  log('숫자 OCR 템플릿 전체 초기화됨');
});

// 스킬 슬롯 세부 에디터 (전용 모달)
function syncLoadedImages() {
  skillSlots.forEach((slot, idx) => {
    if (slot.iconData) {
      const img = new Image();
      img.src = slot.iconData;
      loadedImages[idx] = img;
    } else {
      delete loadedImages[idx];
    }
  });
}
syncLoadedImages();

const iconFileInput = document.getElementById('iconFileInput');
let uploadingSlotIdx = -1;

iconFileInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file || uploadingSlotIdx < 0) return;

  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      const off = document.createElement('canvas');
      off.width = 96;
      off.height = 96;
      off.getContext('2d').drawImage(img, 0, 0, 96, 96);
      skillSlots[uploadingSlotIdx].iconData = off.toDataURL('image/png');
      syncLoadedImages();
      renderSkillEditor();
      renderPlacementBoard();
      saveAllData();
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
  iconFileInput.value = '';
});

function renderSkillEditor() {
  const grid = document.getElementById('skillGrid');
  if (!grid) return;
  grid.innerHTML = '';

  skillSlots.forEach((slot, idx) => {
    const row = document.createElement('div');
    row.className = 'slot-edit-row';
    const thumbStyle = slot.iconData ? `background-image: url('${slot.iconData}');` : `background-color: ${slot.color};`;
    const thumbText = slot.iconData ? '' : (slot.label || 'IMG');
    const fpCount = getSlotFingerprints(slot).length;

    row.innerHTML = `
      <div class="icon-thumb" data-idx="${idx}" style="${thumbStyle}" title="클릭하여 아이콘 이미지 변경">${thumbText}</div>
      <input type="text" data-idx="${idx}" data-field="label" value="${slot.label}" placeholder="표시명" maxlength="6" />
      <div class="fp-badge ${fpCount > 0 ? 'learned' : ''}">${fpCount > 0 ? `OCR ${fpCount}개` : 'OCR 없음'}</div>
      <input type="number" data-idx="${idx}" data-field="maxCd" value="${slot.maxCd}" min="1" max="999" title="기본 쿨타임(초)" />
      <input type="color" data-idx="${idx}" data-field="color" value="${slot.color}" title="대체 색상" />
      <button type="button" class="btn-ghost btn-xs reset-slot-btn" data-idx="${idx}">OCR 초기화</button>
    `;
    grid.appendChild(row);
  });

  grid.querySelectorAll('input').forEach(inp => {
    inp.addEventListener('change', (e) => {
      const idx = Number(e.target.dataset.idx);
      const field = e.target.dataset.field;
      if (field === 'maxCd') {
        skillSlots[idx].maxCd = Math.max(1, Number(e.target.value) || 10);
      } else {
        skillSlots[idx][field] = e.target.value.trim();
      }
      saveAllData();
      renderSkillEditor();
      renderPlacementBoard();
      renderRegisteredOcrList();
    });
  });

  grid.querySelectorAll('.icon-thumb').forEach(thumb => {
    thumb.addEventListener('click', (e) => {
      uploadingSlotIdx = Number(e.currentTarget.dataset.idx);
      iconFileInput.click();
    });
  });

  grid.querySelectorAll('.reset-slot-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const idx = Number(e.currentTarget.dataset.idx);
      skillSlots[idx].fingerprints = [];
      delete skillSlots[idx].fingerprint;
      saveAllData();
      renderSkillEditor();
      renderRegisteredOcrList();
    });
  });
}

document.getElementById('saveAllBtn').addEventListener('click', saveAllData);
renderSkillEditor();
renderPlacementBoard();
renderRegisteredOcrList();

// ==========================================
// 8. 타이밍 보정 슬라이더 & 화면 캡처 / 크롭 제어
// ==========================================
const captureBtn = document.getElementById('captureBtn');
const freezeBtn = document.getElementById('freezeBtn');
const pipBtn = document.getElementById('pipBtn');
const offsetRange = document.getElementById('offsetRange');
const offsetVal = document.getElementById('offsetVal');
const resetOffsetBtn = document.getElementById('resetOffsetBtn');
const roiTextEl = document.getElementById('roiText');
const logBox = document.getElementById('logBox');
const captureStatusDot = document.getElementById('captureStatusDot');
const captureStatusText = document.getElementById('captureStatusText');
const step2NextBtn = document.getElementById('step2NextBtn');
const step3NextBtn = document.getElementById('step3NextBtn');

const sourceVideo = document.getElementById('sourceVideo');
const setupCanvas = document.getElementById('setupCanvas');
const setupCtx = setupCanvas.getContext('2d');
const cropCanvas = document.getElementById('cropPreview');
const cropCtx = cropCanvas.getContext('2d', { willReadFrequently: true });

const frameBufferCanvas = document.createElement('canvas');
const frameBufferCtx = frameBufferCanvas.getContext('2d');

function syncOffsetSliderUI() {
  offsetRange.value = timeOffsetMs;
  offsetVal.textContent = `${timeOffsetMs > 0 ? '+' : ''}${timeOffsetMs} ms`;
}
syncOffsetSliderUI();

offsetRange.addEventListener('input', () => {
  timeOffsetMs = Number(offsetRange.value);
  syncOffsetSliderUI();
  localStorage.setItem(OFFSET_STORAGE_KEY, String(timeOffsetMs));
});

resetOffsetBtn.addEventListener('click', () => {
  timeOffsetMs = 0;
  syncOffsetSliderUI();
  localStorage.setItem(OFFSET_STORAGE_KEY, '0');
});

let isFrozen = false;
let pipWindow = null;
let hudCanvas = null;
let roi = { x: 0, y: 0, w: 0, h: 0 };
let isDragging = false;
let dragStart = { x: 0, y: 0 };

function log(msg) {
  if (!logBox) return;
  const time = new Date().toTimeString().split(' ')[0];
  logBox.textContent = `[${time}] ${msg}\n` + logBox.textContent;
}

const step3NoCaptureGuard = document.getElementById('step3NoCaptureGuard');
const step3CaptureWorkspace = document.getElementById('step3CaptureWorkspace');
const step3StartCaptureBtn = document.getElementById('step3StartCaptureBtn');

function isWindowCaptureActive() {
  const stream = sourceVideo.srcObject;
  if (!stream) return false;
  const tracks = stream.getVideoTracks();
  return tracks.length > 0 && tracks[0].readyState === 'live';
}

function syncStep3CaptureGuardUI() {
  const active = isWindowCaptureActive();
  if (step3NoCaptureGuard && step3CaptureWorkspace) {
    step3NoCaptureGuard.style.display = active ? 'none' : 'flex';
    step3CaptureWorkspace.style.display = active ? 'flex' : 'none';
  }
  step3NextBtn.disabled = !active || !(roi.w >= 15 && roi.h >= 15);
}

async function startScreenCapture() {
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 30 },
      audio: false
    });
    sourceVideo.srcObject = stream;
    await sourceVideo.play();

    const vw = sourceVideo.videoWidth;
    const vh = sourceVideo.videoHeight;
    setupCanvas.width = vw;
    setupCanvas.height = vh;
    frameBufferCanvas.width = vw;
    frameBufferCanvas.height = vh;

    isFrozen = false;
    freezeBtn.disabled = false;
    freezeBtn.textContent = '화면 일시정지';
    step2NextBtn.disabled = false;

    captureStatusDot.classList.add('active');
    captureStatusText.textContent = '실행중';
    syncStep3CaptureGuardUI();

    stream.getVideoTracks()[0].addEventListener('ended', () => {
      sourceVideo.srcObject = null;
      captureStatusDot.classList.remove('active');
      captureStatusText.textContent = '실행중지';
      step2NextBtn.disabled = true;
      syncStep3CaptureGuardUI();
    });

    log(`화면 캡처 시작 (${vw}×${vh})`);
    requestAnimationFrame(mainLoop);

    // 화면 공유 완료 즉시 Step 3(영역 드래그) 단계로 전환
    goToStep(3);
  } catch (err) {
    log('화면 공유 취소/실패: ' + err.message);
    syncStep3CaptureGuardUI();
  }
}

captureBtn.addEventListener('click', startScreenCapture);
if (step3StartCaptureBtn) {
  step3StartCaptureBtn.addEventListener('click', startScreenCapture);
}

freezeBtn.addEventListener('click', () => {
  isFrozen = !isFrozen;
  freezeBtn.textContent = isFrozen ? '일시정지 해제' : '화면 일시정지';
  if (isFrozen) updateDetectedRowsUI();
});

function getExactCanvasCoords(e) {
  const rect = setupCanvas.getBoundingClientRect();
  const videoRatio = setupCanvas.width / setupCanvas.height;
  const rectRatio = rect.width / rect.height;

  let renderW = rect.width, renderH = rect.height, offsetX = 0, offsetY = 0;
  if (rectRatio > videoRatio) {
    renderW = rect.height * videoRatio;
    offsetX = (rect.width - renderW) / 2;
  } else {
    renderH = rect.width / videoRatio;
    offsetY = (rect.height - renderH) / 2;
  }

  const relX = Math.max(0, Math.min(renderW, e.clientX - rect.left - offsetX));
  const relY = Math.max(0, Math.min(renderH, e.clientY - rect.top - offsetY));

  return {
    x: Math.round((relX / renderW) * setupCanvas.width),
    y: Math.round((relY / renderH) * setupCanvas.height)
  };
}

setupCanvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (!sourceVideo.srcObject) return;
  setupCanvas.setPointerCapture(e.pointerId);
  isDragging = true;
  dragStart = getExactCanvasCoords(e);
});

setupCanvas.addEventListener('pointermove', (e) => {
  if (!isDragging) return;
  e.preventDefault();
  const curr = getExactCanvasCoords(e);
  roi = {
    x: Math.min(dragStart.x, curr.x),
    y: Math.min(dragStart.y, curr.y),
    w: Math.max(10, Math.abs(curr.x - dragStart.x)),
    h: Math.max(10, Math.abs(curr.y - dragStart.y))
  };
  updateRoiLabel();
});

setupCanvas.addEventListener('pointerup', (e) => {
  if (!isDragging) return;
  isDragging = false;
  setupCanvas.releasePointerCapture(e.pointerId);

  if (roi.w >= 15 && roi.h >= 15) {
    step3NextBtn.disabled = false;
    updateCropCanvas();
    updateDetectedRowsUI();
    // 최초 드래그 완료 시 크롭 미리보기 확인 단계(Step 4)로 자연스럽게 이동
    goToStep(4);
  }
});

function updateRoiLabel(prefix = '') {
  const tag = prefix ? `${prefix} ` : '';
  roiTextEl.textContent = `${tag}X:${roi.x}, Y:${roi.y} (${roi.w}×${roi.h})`;
}

// ==========================================
// 8-1. 150x150 px 이상 검은색 사각형(쿨타임 박스) 자동 감지 엔진
// ==========================================
function detectBlackBoxRoi() {
  if (!sourceVideo.srcObject || frameBufferCanvas.width < 150 || frameBufferCanvas.height < 150) {
    return null;
  }

  const vw = frameBufferCanvas.width;
  const vh = frameBufferCanvas.height;
  const imgData = frameBufferCtx.getImageData(0, 0, vw, vh).data;

  // 1단계: 6x6 픽셀 셀 단위로 검은 배경(+내부 흰색 텍스트 허용) 마스크 생성
  const CELL = 6;
  const gw = Math.floor(vw / CELL);
  const gh = Math.floor(vh / CELL);
  const cellArea = CELL * CELL;
  const grid = new Uint8Array(gw * gh);
  const darkRatioGrid = new Float32Array(gw * gh);

  for (let gy = 0; gy < gh; gy++) {
    const py0 = gy * CELL;
    for (let gx = 0; gx < gw; gx++) {
      const px0 = gx * CELL;
      let darkCount = 0;
      let textCount = 0;

      for (let dy = 0; dy < CELL; dy++) {
        const rowOffset = ((py0 + dy) * vw + px0) * 4;
        for (let dx = 0; dx < CELL; dx++) {
          const idx = rowOffset + dx * 4;
          const r = imgData[idx];
          const g = imgData[idx + 1];
          const b = imgData[idx + 2];

          if (r <= 38 && g <= 38 && b <= 38) {
            darkCount++;
          } else {
            const avg = (r + g + b) / 3;
            const sat = Math.max(r, g, b) - Math.min(r, g, b);
            if (avg > 120 && sat <= 45) {
              textCount++;
            }
          }
        }
      }

      darkRatioGrid[gy * gw + gx] = darkCount / cellArea;
      // 좌측 첫 글자 획이 밀집된 셀도 누락되지 않도록 (검은 배경 + 흰 글자) 합산 비중 중심으로 판정
      if (darkCount >= 2 && (darkCount + textCount) >= Math.floor(cellArea * 0.80)) {
        grid[gy * gw + gx] = 1;
      }
    }
  }

  // 글자 획이 밀집된 내부 및 좌측 가장자리 셀 구멍(Hole) 보정
  const filledGrid = new Uint8Array(grid);
  for (let gy = 1; gy < gh - 1; gy++) {
    for (let gx = 1; gx < gw - 1; gx++) {
      const i = gy * gw + gx;
      if (filledGrid[i] === 0) {
        const neighbors = grid[i - 1] + grid[i + 1] + grid[i - gw] + grid[i + gw];
        if (neighbors >= 2 && (grid[i + 1] === 1 || grid[i - 1] === 1)) {
          filledGrid[i] = 1;
        }
      }
    }
  }

  // 2단계: 2D 히스토그램 모노토닉 스택으로 150x150 px 이상의 극대 직사각형 후보 추출
  const minCellsW = Math.ceil(150 / CELL);
  const minCellsH = Math.ceil(150 / CELL);
  const heights = new Int32Array(gw);
  const candidates = [];

  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      heights[gx] = filledGrid[gy * gw + gx] ? heights[gx] + 1 : 0;
    }

    const stack = [];
    for (let gx = 0; gx <= gw; gx++) {
      const curH = gx === gw ? 0 : heights[gx];
      let startX = gx;

      while (stack.length > 0 && stack[stack.length - 1].h > curH) {
        const top = stack.pop();
        const rectW = gx - top.x;
        const rectH = top.h;

        if (rectW >= minCellsW && rectH >= minCellsH) {
          candidates.push({
            gx1: top.x,
            gy1: gy - rectH + 1,
            gx2: gx - 1,
            gy2: gy
          });
        }
        startX = top.x;
      }
      if (curH > 0 && (stack.length === 0 || stack[stack.length - 1].h < curH)) {
        stack.push({ x: startX, h: curH });
      }
    }
  }

  if (candidates.length === 0) return null;

  // 3단계: 후보 사각형 점수 평가 및 최적의 검은 사각형 선정
  let bestRect = null;
  let bestScore = -1;

  for (const cand of candidates) {
    const pxW = (cand.gx2 - cand.gx1 + 1) * CELL;
    const pxH = (cand.gy2 - cand.gy1 + 1) * CELL;

    if (pxW < 150 || pxH < 150) continue;
    // 전체 모니터 배경처럼 지나치게 큰 영역(화면의 82% 초과)은 제외
    if (pxW > vw * 0.82 && pxH > vh * 0.82) continue;

    let darkSum = 0;
    let textPresentCells = 0;
    const totalCells = (cand.gx2 - cand.gx1 + 1) * (cand.gy2 - cand.gy1 + 1);

    for (let y = cand.gy1; y <= cand.gy2; y++) {
      for (let x = cand.gx1; x <= cand.gx2; x++) {
        const dr = darkRatioGrid[y * gw + x];
        darkSum += dr;
        if (dr >= 0.25 && dr < 0.9) textPresentCells++;
      }
    }

    const avgDarkRatio = darkSum / totalCells;
    if (avgDarkRatio < 0.72) continue;

    let score = avgDarkRatio * 100 + Math.min(40, (pxW * pxH) / 4000);
    if (textPresentCells >= 2 && textPresentCells <= totalCells * 0.45) {
      score += 35;
    }
    if (pxW >= 150 && pxW <= 700 && pxH >= 150 && pxH <= 600) {
      score += 25;
    }

    if (score > bestScore) {
      bestScore = score;
      bestRect = {
        x: cand.gx1 * CELL,
        y: cand.gy1 * CELL,
        w: pxW,
        h: pxH
      };
    }
  }

  if (!bestRect) return null;
  return refineBlackBoxEdges(imgData, vw, vh, bestRect);
}

function refineBlackBoxEdges(imgData, vw, vh, rect) {
  let x1 = Math.max(0, rect.x);
  let y1 = Math.max(0, rect.y);
  let x2 = Math.min(vw - 1, rect.x + rect.w - 1);
  let y2 = Math.min(vh - 1, rect.y + rect.h - 1);

  // 원본 화면에서 순수 검은색 배경 픽셀인지 판별
  const isPureBlack = (x, y) => {
    const i = (y * vw + x) * 4;
    return imgData[i] <= 38 && imgData[i + 1] <= 38 && imgData[i + 2] <= 38;
  };

  // 흑백 이진화(FIXED_THRESHOLD = 140) 전환 시 '하얀색 배경(255)'이 되는 어두운 픽셀인지 판별
  const isBinarizedWhite = (x, y) => {
    const i = (y * vw + x) * 4;
    const avg = (imgData[i] + imgData[i + 1] + imgData[i + 2]) / 3;
    return avg <= FIXED_THRESHOLD;
  };

  // 검은색 배경 또는 박스 내부의 흰색 텍스트 픽셀인지 판별
  const isBoxPixel = (x, y) => {
    if (isPureBlack(x, y)) return true;
    const i = (y * vw + x) * 4;
    const r = imgData[i], g = imgData[i + 1], b = imgData[i + 2];
    const avg = (r + g + b) / 3;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    return avg > 115 && sat <= 48;
  };

  // 1단계: 박스 내부에서 글자가 없는 '순수 검은색 배경 줄(행)'을 찾아 좌·우 끝(x1, x2)을 1px 단위로 정확히 측정
  const cx = Math.floor((x1 + x2) / 2);
  const cy = Math.floor((y1 + y2) / 2);
  const midLeft = Math.max(0, Math.floor(x1 + (x2 - x1) * 0.2));
  const midRight = Math.min(vw - 1, Math.ceil(x1 + (x2 - x1) * 0.8));
  const leftEdges = [];
  const rightEdges = [];

  for (let y = Math.max(0, y1 + 4); y <= Math.min(vh - 1, y2 - 4); y++) {
    let pureCnt = 0;
    const span = midRight - midLeft + 1;
    for (let x = midLeft; x <= midRight; x++) {
      if (isPureBlack(x, y)) pureCnt++;
    }
    // 텍스트가 걸리지 않은 순수 검은 배경 행인 경우, 중심에서 좌/우로 순수 검은색이 끝나는 정확한 경계 측정
    if (pureCnt / span >= 0.96) {
      let lx = midLeft;
      while (lx > 0 && isPureBlack(lx - 1, y)) lx--;
      while (lx < cx && !isPureBlack(lx, y)) lx++;

      let rx = midRight;
      while (rx < vw - 1 && isPureBlack(rx + 1, y)) rx++;
      while (rx > cx && !isPureBlack(rx, y)) rx--;

      if (rx - lx >= 145) {
        leftEdges.push(lx);
        rightEdges.push(rx);
      }
    }
  }

  if (leftEdges.length >= 3) {
    leftEdges.sort((a, b) => a - b);
    rightEdges.sort((a, b) => a - b);
    // 중앙값(Median)을 취해 노이즈 없이 검은 사각형의 정확한 좌·우 벽 좌표 획득
    x1 = leftEdges[Math.floor(leftEdges.length * 0.5)];
    x2 = rightEdges[Math.floor(rightEdges.length * 0.5)];
  }

  const rowDarkRatio = (y, left, right) => {
    let cnt = 0;
    const len = right - left + 1;
    for (let x = left; x <= right; x++) {
      if (isPureBlack(x, y)) cnt++;
    }
    return cnt / len;
  };

  const rowBoxRatio = (y, left, right) => {
    let cnt = 0;
    const len = right - left + 1;
    for (let x = left; x <= right; x++) {
      if (isBoxPixel(x, y)) cnt++;
    }
    return cnt / len;
  };

  const rowBinWhiteRatio = (y, left, right) => {
    let cnt = 0;
    const len = right - left + 1;
    for (let x = left; x <= right; x++) {
      if (isBinarizedWhite(x, y)) cnt++;
    }
    return cnt / len;
  };

  const colBinWhiteRatio = (x, top, bottom) => {
    let cnt = 0;
    const len = bottom - top + 1;
    for (let y = top; y <= bottom; y++) {
      if (isBinarizedWhite(x, y)) cnt++;
    }
    return cnt / len;
  };

  // 2단계: 확정된 [x1..x2] 범위 내에서 상·하 경계(y1, y2)를 검은 사각형 끝까지 1px 단위로 맞춤
  const innerL = Math.min(vw - 1, x1 + 2);
  const innerR = Math.max(innerL, x2 - 2);
  for (let i = 0; i < 24 && y1 > 0 && rowBoxRatio(y1 - 1, innerL, innerR) >= 0.90 && rowDarkRatio(y1 - 1, innerL, innerR) >= 0.40; i++) y1--;
  for (let i = 0; i < 24 && y2 < vh - 1 && rowBoxRatio(y2 + 1, innerL, innerR) >= 0.90 && rowDarkRatio(y2 + 1, innerL, innerR) >= 0.40; i++) y2++;

  // 3단계: 테두리 바깥의 밝은 픽셀(이진화 시 검은 노이즈가 되는 픽셀)이 1px이라도 포함되지 않도록 엄격하게 안쪽으로 스냅
  while (y2 - y1 > 145 && (rowBinWhiteRatio(y1, x1, x2) < 0.98 || rowDarkRatio(y1, x1, x2) < 0.85)) y1++;
  while (y2 - y1 > 145 && (rowBinWhiteRatio(y2, x1, x2) < 0.98 || rowDarkRatio(y2, x1, x2) < 0.85)) y2--;
  while (x2 - x1 > 145 && colBinWhiteRatio(x1, y1, y2) < 0.98) x1++;
  while (x2 - x1 > 145 && colBinWhiteRatio(x2, y1, y2) < 0.98) x2--;

  const finalW = x2 - x1 + 1;
  const finalH = y2 - y1 + 1;
  if (finalW < 145 || finalH < 145) return null;

  return { x: x1, y: y1, w: finalW, h: finalH };
}

function tryAutoDetectRoi(advanceOnSuccess = false) {
  if (!sourceVideo.srcObject || sourceVideo.readyState < 2) return false;
  if (!isFrozen) frameBufferCtx.drawImage(sourceVideo, 0, 0);

  const detected = detectBlackBoxRoi();
  if (!detected) return false;

  roi = detected;
  step3NextBtn.disabled = false;
  updateRoiLabel('[자동 감지됨]');
  updateCropCanvas();
  updateDetectedRowsUI();
  log(`검은색 사각형 자동 감지 성공: X:${roi.x}, Y:${roi.y} (${roi.w}×${roi.h})`);

  if (advanceOnSuccess) {
    goToStep(4);
  }
  return true;
}

document.getElementById('autoDetectRoiBtn').addEventListener('click', () => {
  const ok = tryAutoDetectRoi(true);
  if (!ok) {
    alert('화면에서 150×150px 이상의 검은색 사각형을 찾지 못했습니다.\n\n게임 내 쿨타임 박스의 배경 투명도를 가장 왼쪽으로 슬라이딩했는지 확인하거나, 마우스로 직접 드래그해 주세요.');
  }
});

function updateCropCanvas() {
  if (!sourceVideo.srcObject || roi.w < 10 || roi.h < 10) return;
  cropCanvas.width = roi.w;
  cropCanvas.height = roi.h;
  cropCtx.drawImage(frameBufferCanvas, roi.x, roi.y, roi.w, roi.h, 0, 0, roi.w, roi.h);

  const imgData = cropCtx.getImageData(0, 0, roi.w, roi.h);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const avg = (data[i] + data[i + 1] + data[i + 2]) / 3;
    const val = avg > FIXED_THRESHOLD ? 0 : 255;
    data[i] = data[i + 1] = data[i + 2] = val;
  }
  cropCtx.putImageData(imgData, 0, 0);
  syncModalCropPreview();
}

let lastVisionTime = 0;
let lastAutoDetectTime = 0;

function mainLoop(timestamp) {
  if (sourceVideo.readyState >= 2) {
    if (!isFrozen) frameBufferCtx.drawImage(sourceVideo, 0, 0);
    setupCtx.drawImage(frameBufferCanvas, 0, 0);

    // Step 3에서 아직 영역이 지정되지 않은 상태라면 400ms 간격으로 150x150px 이상 검은 사각형을 자동 탐색
    if (currentStep === 3 && !isDragging && roi.w < 15 && timestamp - lastAutoDetectTime > 400) {
      lastAutoDetectTime = timestamp;
      tryAutoDetectRoi(false);
    }

    if (roi.w >= 10 && roi.h >= 10) {
      // 선택된 영역을 RGB(0,255,0)과 RGB(255,0,255)가 번갈아가며 색칠 및 테두리 강조
      const isGreenPhase = Math.floor(timestamp / 260) % 2 === 0;
      setupCtx.save();
      setupCtx.fillStyle = isGreenPhase ? 'rgba(0, 255, 0, 0.28)' : 'rgba(255, 0, 255, 0.28)';
      setupCtx.fillRect(roi.x, roi.y, roi.w, roi.h);
      setupCtx.strokeStyle = isGreenPhase ? 'rgb(0, 255, 0)' : 'rgb(255, 0, 255)';
      setupCtx.lineWidth = Math.max(3, Math.round(setupCanvas.width / 320));
      setupCtx.strokeRect(roi.x, roi.y, roi.w, roi.h);
      setupCtx.restore();

      updateCropCanvas();

      if (!pipWindow || pipWindow.closed) {
        if (timestamp - lastVisionTime > 50) {
          lastVisionTime = timestamp;
          processFrameVision();
        } else {
          updateCooldownTimers();
        }
      }
    }
  }
  requestAnimationFrame(mainLoop);
}

// ==========================================
// 9. Document PiP 오버레이 렌더링 (자유 배치 보드 연동)
// ==========================================
const ICON_SIZE = 58;
const ICON_GAP = 8;
const HUD_PADDING = 10;

function computeBoardMetrics() {
  ensureValidGridPositions();
  const activeEntries = skillSlots
    .map((slot, idx) => ({ slot, idx }))
    .filter(item => item.slot.enabled);

  if (activeEntries.length === 0) {
    return { activeEntries: [], minRow: 0, minCol: 0, cols: 1, rows: 1, canvasW: 80, canvasH: 80 };
  }

  const rowsList = activeEntries.map(item => item.slot.gridRow);
  const colsList = activeEntries.map(item => item.slot.gridCol);
  const minRow = Math.min(...rowsList);
  const maxRow = Math.max(...rowsList);
  const minCol = Math.min(...colsList);
  const maxCol = Math.max(...colsList);

  const cols = Math.max(1, maxCol - minCol + 1);
  const rows = Math.max(1, maxRow - minRow + 1);

  const canvasW = HUD_PADDING * 2 + cols * ICON_SIZE + (cols - 1) * ICON_GAP;
  const canvasH = HUD_PADDING * 2 + rows * ICON_SIZE + (rows - 1) * ICON_GAP;

  return { activeEntries, minRow, minCol, cols, rows, canvasW, canvasH };
}

function syncPipWindowSize() {
  if (!pipWindow || pipWindow.closed || !hudCanvas) return;
  const { canvasW, canvasH } = computeBoardMetrics();
  hudCanvas.width = canvasW;
  hudCanvas.height = canvasH;
}

pipBtn.addEventListener('click', async () => {
  if (!('documentPictureInPicture' in window)) {
    alert('Document PiP를 지원하는 최신 Chrome 또는 Edge 브라우저를 사용해 주세요.');
    return;
  }

  const metrics = computeBoardMetrics();
  if (metrics.activeEntries.length === 0) {
    alert('HUD 배치 보드에 최소 1개 이상의 스킬을 배치해 주세요.');
    return;
  }

  pipWindow = await documentPictureInPicture.requestWindow({
    width: metrics.canvasW,
    height: metrics.canvasH
  });

  pipWindow.document.body.style.margin = '0';
  pipWindow.document.body.style.overflow = 'hidden';
  pipWindow.document.body.style.background = '#0b0d10';
  pipWindow.document.body.style.display = 'flex';
  pipWindow.document.body.style.alignItems = 'center';
  pipWindow.document.body.style.justifyContent = 'center';

  hudCanvas = pipWindow.document.createElement('canvas');
  hudCanvas.width = metrics.canvasW;
  hudCanvas.height = metrics.canvasH;
  pipWindow.document.body.appendChild(hudCanvas);

  const ctx = hudCanvas.getContext('2d');
  let lastPipVisionTime = 0;

  function pipRenderLoop(timestamp) {
    if (!pipWindow || pipWindow.closed) return;

    if (timestamp - lastPipVisionTime > 50) {
      lastPipVisionTime = timestamp;
      updateCropCanvas();
      processFrameVision();
    }

    const { activeEntries, minRow, minCol, canvasW, canvasH } = computeBoardMetrics();
    if (hudCanvas.width !== canvasW || hudCanvas.height !== canvasH) {
      hudCanvas.width = canvasW;
      hudCanvas.height = canvasH;
    }

    ctx.fillStyle = '#0b0d10';
    ctx.fillRect(0, 0, canvasW, canvasH);

    const now = Date.now();
    updateCooldownTimers(now);

    activeEntries.forEach(({ slot, idx }) => {
      const col = slot.gridCol - minCol;
      const row = slot.gridRow - minRow;
      const x = HUD_PADDING + col * (ICON_SIZE + ICON_GAP);
      const y = HUD_PADDING + row * (ICON_SIZE + ICON_GAP);
      const state = cooldownState[idx];

      ctx.save();
      roundRect(ctx, x, y, ICON_SIZE, ICON_SIZE, 8);
      ctx.clip();

      // 1. 기본 아이콘 이미지 또는 대체 단색 컬러
      const img = loadedImages[idx];
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, x, y, ICON_SIZE, ICON_SIZE);
        if (slot.label) {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
          ctx.fillRect(x, y + ICON_SIZE - 15, ICON_SIZE, 15);
          ctx.fillStyle = '#f3f4f6';
          ctx.font = 'bold 10px Malgun Gothic, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(slot.label, x + ICON_SIZE / 2, y + ICON_SIZE - 7.5);
        }
      } else {
        ctx.fillStyle = slot.color || '#334155';
        ctx.fillRect(x, y, ICON_SIZE, ICON_SIZE);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.font = 'bold 13px Malgun Gothic, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(slot.label || `S${idx + 1}`, x + ICON_SIZE / 2, y + ICON_SIZE / 2);
      }

      // 2. 쿨타임 진행 중 (10ms 오프셋 보정 반영, 1초 이하 순수 JS 연산)
      if (state) {
        const adjustedEndTime = state.baseEndTime + timeOffsetMs;
        const remainMs = Math.max(0, adjustedEndTime - now);
        const ratio = Math.min(1, Math.max(0, remainMs / state.duration));

        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.fillRect(x, y, ICON_SIZE, ICON_SIZE);

        const cx = x + ICON_SIZE / 2;
        const cy = y + ICON_SIZE / 2;
        const radius = ICON_SIZE * 0.85;
        const startAngle = -Math.PI / 2;
        const endAngle = startAngle - (Math.PI * 2 * ratio);

        ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radius, startAngle, endAngle, true);
        ctx.closePath();
        ctx.fill();

        let displaySec = '';
        if (remainMs <= 1000) {
          const subVal = Math.max(0.1, Math.min(1.0, remainMs / 1000));
          displaySec = subVal.toFixed(1);
        } else if (state.isSubSecond) {
          displaySec = '1';
        } else {
          displaySec = Math.ceil(remainMs / 1000).toString();
        }

        ctx.font = 'bold 20px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.88)';
        ctx.lineWidth = 4;
        ctx.strokeText(displaySec, cx, cy);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(displaySec, cx, cy);
      }

      // 3. 쿨타임 완료 순간 플래시 애니메이션
      const flashEnd = flashEffects[idx];
      if (flashEnd && flashEnd > now) {
        const flashRatio = (flashEnd - now) / 320;
        ctx.fillStyle = `rgba(255, 255, 255, ${flashRatio * 0.85})`;
        ctx.fillRect(x, y, ICON_SIZE, ICON_SIZE);
      } else if (flashEnd) {
        delete flashEffects[idx];
      }

      ctx.restore();

      // 4. 상태 테두리
      const isReady = !state;
      ctx.strokeStyle = isReady ? '#e5e7eb' : '#333842';
      ctx.lineWidth = isReady ? 1.8 : 1.2;
      roundRect(ctx, x, y, ICON_SIZE, ICON_SIZE, 8);
      ctx.stroke();
    });

    pipWindow.requestAnimationFrame(pipRenderLoop);
  }

  pipWindow.requestAnimationFrame(pipRenderLoop);
});

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ==========================================
// 10. 개발자 모드 ("dev" 타이핑 감지 및 메뉴 제어)
// ==========================================
const devFabBtn = document.getElementById('devFabBtn');
const devMenuPanel = document.getElementById('devMenuPanel');
const jsonTextarea = document.getElementById('jsonTextarea');
let keySeqBuffer = '';

window.addEventListener('keydown', (e) => {
  const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
  if (e.key.length !== 1) return;

  keySeqBuffer = (keySeqBuffer + e.key.toLowerCase()).slice(-3);
  if (keySeqBuffer === 'dev') {
    devFabBtn.classList.toggle('visible');
    if (!devFabBtn.classList.contains('visible')) {
      devMenuPanel.classList.remove('open');
    } else {
      log('개발자 모드 버튼이 활성화되었습니다.');
    }
    keySeqBuffer = '';
  }
});

devFabBtn.addEventListener('click', () => {
  devMenuPanel.classList.toggle('open');
  if (devMenuPanel.classList.contains('open')) {
    exportToTextarea();
  }
});

function buildExportObject() {
  return {
    version: 'v7',
    job: currentJobKey || 'custom',
    exportedAt: new Date().toISOString(),
    threshold: FIXED_THRESHOLD,
    timeOffsetMs: timeOffsetMs,
    digits: digitTemplates,
    slots: skillSlots
  };
}

function exportToTextarea() {
  jsonTextarea.value = JSON.stringify(buildExportObject(), null, 2);
}

document.getElementById('exportJsonBtn').addEventListener('click', () => {
  exportToTextarea();
  log('현재 데이터가 JSON 텍스트로 추출되었습니다.');
});

document.getElementById('copyJsonBtn').addEventListener('click', async () => {
  exportToTextarea();
  await navigator.clipboard.writeText(jsonTextarea.value);
  log('데이터가 클립보드에 복사되었습니다.');
});

document.getElementById('downloadJsonBtn').addEventListener('click', () => {
  const obj = buildExportObject();
  const jobKey = currentJobKey && PRESET_PATHS[currentJobKey] ? currentJobKey : 'hyunja';
  const jsContent = `window.LOADED_PRESET = ${JSON.stringify(obj, null, 2)};\n`;
  const blob = new Blob([jsContent], { type: 'application/javascript;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${jobKey}.js`;
  a.click();
  URL.revokeObjectURL(url);
  log(`${jobKey}.js 프리셋 파일이 다운로드되었습니다.`);
});

document.getElementById('importJsonBtn').addEventListener('click', () => {
  try {
    let raw = jsonTextarea.value.trim();
    raw = raw.replace(/^window\.LOADED_PRESET\s*=\s*/, '').replace(/;\s*$/, '');
    const parsed = JSON.parse(raw);
    applyImportedData(parsed, '수동 가져온 데이터');
  } catch (err) {
    alert('올바른 JSON/JS 프리셋 형식이 아닙니다: ' + err.message);
  }
});
