const fa = new Intl.NumberFormat("fa-IR");

const minInput = document.querySelector("#min-input");
const maxInput = document.querySelector("#max-input");
const rangeError = document.querySelector("#range-error");
const rangeMeta = document.querySelector("#range-meta");
const lockHint = document.querySelector("#lock-hint");
const ball = document.querySelector("#ball");
const ballLabel = document.querySelector("#ball-label");
const ballNumber = document.querySelector("#ball-number");
const remainingEl = document.querySelector("#remaining");
const drawBtn = document.querySelector("#draw-btn");
const restartBtn = document.querySelector("#restart-btn");
const completeBanner = document.querySelector("#complete-banner");
const historyList = document.querySelector("#history-list");
const historyEmpty = document.querySelector("#history-empty");
const historyCount = document.querySelector("#history-count");

const state = {
  min: 1,
  max: 400,
  drawn: [],
  locked: false,
  drawing: false,
};

function toFa(n) {
  return fa.format(n);
}

function randomIndex(length) {
  if (length <= 0) {
    throw new Error("empty range");
  }
  const maxUint = 0x100000000;
  const limit = maxUint - (maxUint % length);
  const buf = new Uint32Array(1);
  let value;
  do {
    crypto.getRandomValues(buf);
    value = buf[0];
  } while (value >= limit);
  return value % length;
}

function parseRange() {
  const minRaw = minInput.value.trim();
  const maxRaw = maxInput.value.trim();

  if (minRaw === "" || maxRaw === "") {
    return { ok: false, message: "هر دو مقدار حداقل و حداکثر را وارد کنید." };
  }

  const min = Number(minRaw);
  const max = Number(maxRaw);

  if (!Number.isInteger(min) || !Number.isInteger(max)) {
    return { ok: false, message: "حداقل و حداکثر باید عدد صحیح معتبر باشند." };
  }

  if (min > max) {
    return { ok: false, message: "حداقل باید کوچک‌تر یا مساوی حداکثر باشد." };
  }

  const size = max - min + 1;
  if (size > 1_000_000) {
    return { ok: false, message: "بازه خیلی بزرگ است. حداکثر یک میلیون عدد انتخاب کنید." };
  }

  return { ok: true, min, max };
}

function remainingCount() {
  return state.max - state.min + 1 - state.drawn.length;
}

function remainingNumbers() {
  const drawn = new Set(state.drawn);
  const leftover = [];
  for (let n = state.min; n <= state.max; n += 1) {
    if (!drawn.has(n)) leftover.push(n);
  }
  return leftover;
}

function setError(message) {
  if (!message) {
    rangeError.hidden = true;
    rangeError.textContent = "";
    minInput.removeAttribute("aria-invalid");
    maxInput.removeAttribute("aria-invalid");
    return;
  }
  rangeError.hidden = false;
  rangeError.textContent = message;
  minInput.setAttribute("aria-invalid", "true");
  maxInput.setAttribute("aria-invalid", "true");
}

function updateMeta() {
  const left = remainingCount();
  rangeMeta.textContent = `بازه فعلی: ${toFa(state.min)} تا ${toFa(state.max)}`;
  remainingEl.textContent = `باقی‌مانده: ${toFa(left)} عدد`;
  historyCount.textContent = `${toFa(state.drawn.length)} عدد`;
  lockHint.hidden = !state.locked;
  minInput.disabled = state.locked;
  maxInput.disabled = state.locked;

  const complete = state.locked && left === 0;
  completeBanner.hidden = !complete;
  drawBtn.disabled = state.drawing || complete || (!state.locked && !parseRange().ok);

  if (!state.locked) {
    ballLabel.textContent = "آماده قرعه‌کشی";
    if (state.drawn.length === 0) ballNumber.textContent = "؟";
  } else if (complete) {
    ballLabel.textContent = "پایان دور";
  } else {
    ballLabel.textContent = "عدد انتخاب‌شده";
  }
}

function renderHistory() {
  historyList.replaceChildren();
  if (state.drawn.length === 0) {
    historyEmpty.hidden = false;
    return;
  }
  historyEmpty.hidden = true;
  const newest = state.drawn[state.drawn.length - 1];
  const items = [...state.drawn].reverse();
  items.forEach((value, reversedIndex) => {
    const order = state.drawn.length - reversedIndex;
    const li = document.createElement("li");
    li.className = value === newest ? "chip newest" : "chip";
    li.setAttribute("aria-label", `انتخاب ${toFa(order)}: ${toFa(value)}`);
    li.innerHTML = `<span class="ord">انتخاب ${toFa(order)}</span><strong class="val">${toFa(value)}</strong>`;
    historyList.append(li);
  });
}

function preferReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function sleep(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function revealNumber(picked) {
  ball.classList.remove("reveal");
  ball.classList.add("drawing");
  ballLabel.textContent = "در حال انتخاب…";
  drawBtn.disabled = true;

  if (!preferReducedMotion()) {
    const leftover = remainingNumbers();
    const pool = leftover.length > 0 ? leftover : [picked];
    const end = performance.now() + 720;
    while (performance.now() < end) {
      const preview = pool[randomIndex(pool.length)];
      ballNumber.textContent = toFa(preview);
      await sleep(55);
    }
  }

  ball.classList.remove("drawing");
  ball.classList.add("reveal");
  ballLabel.textContent = "عدد انتخاب‌شده";
  ballNumber.textContent = toFa(picked);
}

function applyValidPreview() {
  if (state.locked) return;
  const parsed = parseRange();
  if (!parsed.ok) {
    setError(parsed.message);
    remainingEl.textContent = "باقی‌مانده: —";
    rangeMeta.textContent = "بازه فعلی: نامعتبر";
    drawBtn.disabled = true;
    return;
  }
  setError("");
  state.min = parsed.min;
  state.max = parsed.max;
  updateMeta();
}

async function drawNumber() {
  if (state.drawing) return;

  if (!state.locked) {
    const parsed = parseRange();
    if (!parsed.ok) {
      setError(parsed.message);
      drawBtn.disabled = true;
      return;
    }
    setError("");
    state.min = parsed.min;
    state.max = parsed.max;
    state.locked = true;
  }

  const leftover = remainingNumbers();
  if (leftover.length === 0) {
    updateMeta();
    return;
  }

  const picked = leftover[randomIndex(leftover.length)];
  state.drawing = true;
  updateMeta();
  await revealNumber(picked);
  state.drawn.push(picked);
  state.drawing = false;
  renderHistory();
  updateMeta();
}

function restart() {
  state.drawn = [];
  state.locked = false;
  state.drawing = false;
  ball.classList.remove("drawing", "reveal");
  ballNumber.textContent = "؟";
  setError("");
  applyValidPreview();
  renderHistory();
  minInput.focus();
}

minInput.addEventListener("input", applyValidPreview);
maxInput.addEventListener("input", applyValidPreview);
drawBtn.addEventListener("click", () => {
  void drawNumber();
});
restartBtn.addEventListener("click", restart);

applyValidPreview();
renderHistory();
