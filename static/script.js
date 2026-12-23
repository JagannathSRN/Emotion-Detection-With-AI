const $ = (id) => document.getElementById(id);
const text = $("text"), go = $("go"), errorBox = $("error");

// Each emotion has its own colour and way of moving
const MOODS = {
  idle:     { color: [217, 214, 202], speed: .5,  amp: .04, lobes: 3, jitter: 0,   lift: 0,  bounce: 0 },
  sadness:  { color: [106, 155, 204], speed: .35, amp: .07, lobes: 2, jitter: 0,   lift: 34, bounce: 3 },
  joy:      { color: [232, 180, 76],  speed: 1.6, amp: .09, lobes: 6, jitter: 0,   lift: -8, bounce: 18 },
  love:     { color: [212, 122, 143], speed: .9,  amp: .05, lobes: 2, jitter: 0,   lift: 0,  bounce: 0, pulse: .07 },
  anger:    { color: [201, 90, 60],   speed: 3,   amp: .12, lobes: 9, jitter: 3,   lift: 0,  bounce: 0 },
  fear:     { color: [140, 127, 176], speed: 2.2, amp: .06, lobes: 7, jitter: 7,   lift: 0,  bounce: 0 },
  surprise: { color: [120, 140, 93],  speed: 1.3, amp: .15, lobes: 5, jitter: 0,   lift: -18, bounce: 6, pulse: .04 },
};
const LABELS = Object.keys(MOODS).slice(1);
const rgb = (c) => `rgb(${c.map(Math.round).join(",")})`;

/* Bars */
const bars = {};
LABELS.forEach((label) => {
  const li = document.createElement("li");
  li.innerHTML = `<span>${label}</span><span class="track"><span class="fill"></span></span><span class="pct">0%</span>`;
  li.querySelector(".fill").style.background = rgb(MOODS[label].color);
  $("bars").append(li);
  bars[label] = li;
});

/* Orb */
const ctx = $("orb").getContext("2d");
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const now = { ...MOODS.idle, color: [...MOODS.idle.color], pulse: 0 };
let target = MOODS.idle, phase = 0, last = 0, thinking = false;

function draw(time) {
  const dt = Math.min((time - last) / 1000, .05);
  last = time;
  const ease = still ? 1 : 1 - Math.exp(-dt * 4);
  for (const k of ["speed", "amp", "jitter", "lift", "bounce", "pulse"]) {
    now[k] += ((target[k] || 0) - now[k]) * ease;
  }
  now.color = now.color.map((v, i) => v + (target.color[i] - v) * ease);
  now.lobes = target.lobes;
  if (!still) phase += dt * (thinking ? 5 : now.speed);
  const t = still ? 0 : time / 1000;
  const shake = () => (still ? 0 : (Math.random() - .5) * now.jitter);
  const cx = 320 + shake();
  const cy = 320 + now.lift - Math.abs(Math.sin(phase * 2)) * now.bounce + shake();
  const base = 200 * (1 + Math.sin(t * 6) * now.pulse);

  ctx.clearRect(0, 0, 640, 640);
  // three translucent layers give the shape depth
  [[1.18, .18], [1.07, .35], [.94, 1]].forEach(([scale, alpha], layer) => {
    ctx.beginPath();
    for (let i = 0; i <= 180; i++) {
      const a = (i / 180) * Math.PI * 2;
      const wave = Math.sin(a * now.lobes + phase * 2 + layer) * now.amp
                 + Math.sin(a * 3 - phase + layer * 2) * .035;
      const r = base * scale * (1 + wave);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = rgb(now.color);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);

/* Show a result */
function show({ predicted_emotion: emotion, confidence, all_probabilites }) {
  target = MOODS[emotion];
  $("emotion").textContent = emotion;
  $("confidence").textContent = `${(confidence * 100).toFixed(1)}% confident` +
    (confidence < .5 ? ", so this one is a mixed reading" : "");
  LABELS.forEach((label) => {
    const p = all_probabilites[label] || 0;
    bars[label].classList.toggle("top", label === emotion);
    bars[label].querySelector(".fill").style.transform = `scaleX(${p})`;
    bars[label].querySelector(".pct").textContent = `${(p * 100).toFixed(1)}%`;
  });
}

function remember(data) {
  const li = document.createElement("li");
  const button = document.createElement("button");
  const sentence = document.createElement("span"), mood = document.createElement("span");
  sentence.textContent = data.text;
  mood.textContent = data.predicted_emotion;
  mood.style.color = rgb(MOODS[data.predicted_emotion].color.map((v) => v * .7));
  button.append(sentence, mood);
  button.onclick = () => { text.value = data.text; sync(); show(data); scrollTo({ top: 0, behavior: "smooth" }); };
  li.append(button);
  $("history").prepend(li);
  if ($("history").children.length > 5) $("history").lastChild.remove();
  $("historyWrap").hidden = false;
}

async function analyze() {
  const value = text.value.trim();
  if (!value || thinking) return;
  thinking = true;
  errorBox.textContent = "";
  go.disabled = true;
  go.textContent = "Reading…";
  try {
    const res = await fetch("/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: value }),
    });
    if (!res.ok) throw new Error(res.status === 503
      ? "The model is still loading. Try again in a few seconds."
      : `The server couldn’t read that (error ${res.status}). Try again.`);
    const data = await res.json();
    show(data);
    remember(data);
  } catch (err) {
    errorBox.textContent = err instanceof TypeError
      ? "Can’t reach the server. Check your connection and try again."
      : err.message;
  } finally {
    thinking = false;
    go.textContent = "Read emotion";
    sync();
  }
}

function sync() {
  $("count").textContent = `${text.value.length} / 2000`;
  go.disabled = thinking || !text.value.trim();
}

text.addEventListener("input", sync);
text.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); analyze(); }
});
go.addEventListener("click", analyze);
document.querySelectorAll(".examples button").forEach((b) => {
  b.onclick = () => { if (thinking) return; text.value = b.textContent; sync(); analyze(); };
});

fetch("/health")
  .then((r) => r.json())
  .then((h) => {
    $("status").textContent = h.model_loaded ? "Model ready" : "Model not loaded";
    $("status").className = h.model_loaded ? "ok" : "down";
  })
  .catch(() => { $("status").textContent = "Server offline"; $("status").className = "down"; });
