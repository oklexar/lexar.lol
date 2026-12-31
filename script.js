const customBanner = document.querySelector('#custom-banner');
const customBannerMessage = document.querySelector('#custom-banner-message');
const welcome = document.querySelector('#welcome');
const welcomeLamp = document.querySelector('.welcome__lamp');
const tileLamp = document.querySelector('.room__lamp');
const enterSiteButton = document.querySelector('#enter-site');
const portfolio = document.querySelector('#portfolio');
const portfolioTitle = document.querySelector('#portfolio-title');
const secret = document.querySelector('#secret');
const lightCode = document.querySelector('#light-code');
const lightControls = document.querySelector('#light-controls');
const lightControlsTitle = document.querySelector('#light-controls-title');
const leaveLightControlsButton = document.querySelector('#leave-light-controls');
const controlLightButton = document.querySelector('#control-light');
const backToPortfolioButton = document.querySelector('#back-to-portfolio');
const enterLightCodeButton = document.querySelector('#enter-light-code');
const codeMessage = document.querySelector('#code-message');
const codeInputs = [...document.querySelectorAll('.code-input')];
const turnOnLightButton = document.querySelector('#turn-on-light');
const turnOffLightButton = document.querySelector('#turn-off-light');
const snapshotLightButton = document.querySelector('#snapshot-light');
const lightControlMessage = document.querySelector('#light-control-message');
const lightSnapshotFrame = document.querySelector('#light-snapshot-frame');
const lightSnapshot = document.querySelector('#light-snapshot');
const lightAgentStatus = document.querySelector('#light-agent-status');
const lightAgentStatusText = document.querySelector('#light-agent-status-text');
const backdrop = document.querySelector('#backdrop');
const ceilingLamp = document.querySelector('.ceiling-lamp');
const letters = [...document.querySelectorAll('.letter')];
const scopeCanvas = document.querySelector('#scope');
const sparksCanvas = document.querySelector('#sparks');
const snowman = document.querySelector('#snowman');
const weather = document.querySelector('#weather');
const weatherName = document.querySelector('.weather__now');
const snowfallSlider = document.querySelector('#snowfall');
const soundToggle = document.querySelector('#sound-toggle');

const WORKER_URL = 'https://discord-relay.rogo57157.workers.dev';
let lightAccessCode = '';
let lightAgentStatusInterval;
let lightAgentWorking = false;
let lightSnapshotObjectUrl = '';
const lightControlButtons = [turnOnLightButton, turnOffLightButton, snapshotLightButton];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const prefersDark = window.matchMedia('(prefers-color-scheme: dark)');
const prefersStill = window.matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const isNight = () => document.body.dataset.view === 'light' || prefersDark.matches;
function svgPart(tag, attributes) {
  const part = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.entries(attributes).forEach(([name, value]) => part.setAttribute(name, value));
  return part;
}

// ---------- Sound ----------
// Every sound is made here from tones and noise, so there are no audio files to upload.
// Browsers keep a page silent until the first click or key press, so nothing plays before that.
const VOLUME = .8;
const SCALE = [0, 2, 4, 7, 9]; // Notes that sound good together in any order.
let audio = null;
let speakers = null; // Everything goes through this one dial, so muting is simple.
let echo = null;
let ear = null; // Lets the wave next to the title draw what is playing.
let noise = null;
let wind = null;
let soundOn = true;
try { soundOn = localStorage.getItem('sound') !== 'off'; } catch { /* Storage is blocked; start with sound on. */ }

function note(step) {
  return 261.63 * 2 ** ((SCALE[step % 5] + 12 * Math.floor(step / 5)) / 12);
}

function noiseBuffer(seconds, fades) {
  const buffer = audio.createBuffer(2, Math.round(audio.sampleRate * seconds), audio.sampleRate);
  for (let side = 0; side < 2; side += 1) {
    const samples = buffer.getChannelData(side);
    for (let i = 0; i < samples.length; i += 1) samples[i] = between(-1, 1) * (fades ? (1 - i / samples.length) ** 3 : 1);
  }
  return buffer;
}

function buildSound() {
  const Engine = window.AudioContext || window.webkitAudioContext;
  if (!Engine) return;
  audio = new Engine();
  noise = noiseBuffer(4, false);
  speakers = audio.createGain();
  speakers.gain.value = VOLUME;
  const limiter = audio.createDynamicsCompressor(); // Keeps many sounds at once from crackling.
  limiter.threshold.value = -12;
  ear = audio.createAnalyser();
  ear.fftSize = 1024;
  speakers.connect(limiter).connect(ear).connect(audio.destination);
  const hall = audio.createConvolver();
  hall.buffer = noiseBuffer(2.2, true);
  echo = audio.createGain();
  echo.gain.value = .5;
  echo.connect(hall).connect(speakers);

  const air = audio.createBufferSource();
  air.buffer = noise;
  air.loop = true;
  const pitch = audio.createBiquadFilter();
  pitch.type = 'bandpass';
  const level = audio.createGain();
  level.gain.value = 0;
  const gust = audio.createOscillator();
  gust.frequency.value = .13;
  const sweep = audio.createGain();
  sweep.gain.value = 140;
  gust.connect(sweep).connect(pitch.frequency);
  air.connect(pitch).connect(level).connect(speakers);
  air.start();
  gust.start();
  wind = { pitch, level };
  blowWind();
}

// Call from a click or key press.
function wakeSound() {
  if (!soundOn) return;
  if (!audio) buildSound();
  if (audio && audio.state !== 'running') audio.resume().catch(() => {});
}

// The wind follows the snowfall slider, and is muffled inside the dark room.
function blowWind() {
  if (!wind) return;
  const indoors = document.body.dataset.view === 'light';
  wind.level.gain.setTargetAtTime((snowfall && .03 + .5 * snowfall ** 2) * (indoors ? .3 : 1), audio.currentTime, .5);
  wind.pitch.frequency.setTargetAtTime((indoors ? 220 : 340) + 500 * snowfall, audio.currentTime, .5);
}

function shapeSound(source, { length, volume, attack = .005, after = 0, pan = 0, wet = .3 }) {
  const start = audio.currentTime + after;
  const level = audio.createGain();
  level.gain.setValueAtTime(.0001, start);
  level.gain.exponentialRampToValueAtTime(volume, start + attack);
  level.gain.exponentialRampToValueAtTime(.0001, start + length);
  const side = audio.createStereoPanner();
  side.pan.value = clamp(pan, -1, 1);
  const share = audio.createGain();
  share.gain.value = wet;
  source.connect(level).connect(side).connect(speakers);
  side.connect(share).connect(echo);
  return { start, stop: start + length + .02 };
}

function tone({ from, to = from, type = 'sine', ...shape }) {
  if (!audio || !soundOn) return;
  const voice = audio.createOscillator();
  const { start, stop } = shapeSound(voice, shape);
  voice.type = type;
  voice.frequency.setValueAtTime(from, start);
  voice.frequency.exponentialRampToValueAtTime(to, stop);
  voice.start(start);
  voice.stop(stop);
}

function hiss({ from, to = from, type = 'bandpass', ...shape }) {
  if (!audio || !soundOn) return;
  const voice = audio.createBufferSource();
  voice.buffer = noise;
  voice.loop = true;
  const filter = audio.createBiquadFilter();
  const { start, stop } = shapeSound(voice.connect(filter), shape);
  filter.type = type;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, stop);
  voice.start(start, between(0, 3));
  voice.stop(stop);
}

// A small bell. The stretched overtones are what make it sound like ice.
function bell(pitch, { length = .9, volume = .15, wet = .6, ...rest } = {}) {
  tone({ from: pitch, length, volume, wet, ...rest });
  tone({ from: pitch * 2.756, length: length * .4, volume: volume * .3, wet, ...rest });
  tone({ from: pitch * 5.404, length: length * .15, volume: volume * .12, wet, ...rest });
}
const run = (steps, gap, options) => steps.forEach((step, index) => bell(note(step), { after: index * gap, ...options }));

// "x" is how far across the screen it happens, from 0 to 1.
const play = {
  click(x) {
    const step = 5 + Math.round(x * 9);
    const pan = x * 1.6 - .8;
    hiss({ from: 6000, type: 'highpass', length: .04, volume: .2, pan });
    bell(note(step), { volume: .17, length: .8, pan });
    bell(note(step + 3), { volume: .07, length: .6, after: .06, pan });
  },
  shatter(x) {
    for (let i = 0; i < 6; i += 1) bell(note(13 + Math.floor(between(0, 7))), { volume: between(.02, .05), length: .25, after: i * .03, pan: x * 1.6 - .8, wet: 1 });
  },
  crack(x) {
    hiss({ from: 3500, type: 'highpass', length: .09, volume: .35, pan: x * 1.6 - .8 });
    tone({ from: 1900, to: 700, length: .5, volume: .05, attack: .05, pan: x * 1.6 - .8 });
  },
  hover(step) { bell(note(step), { volume: .06, length: .35 }); },
  letter(step) { bell(note(step), { volume: .22, length: 1.3 }); },
  slide(x) {
    hiss({ from: 1000, to: 220, type: 'lowpass', length: .32, volume: .35, pan: x * 1.6 - .8 });
    tone({ from: 110, to: 55, length: .18, volume: .3, after: .14, pan: x * 1.6 - .8 });
  },
  enter() {
    hiss({ from: 250, to: 3200, length: 1.3, attack: .7, volume: .4 });
    run([0, 2, 4, 5, 7, 9], .11, { volume: .13, length: 1.6 });
  },
  land() {
    tone({ from: 120, to: 45, length: .4, volume: .5 });
    run([5, 7, 9, 12], .05, { volume: .1, length: 1.6 });
  },
  door(opening) { hiss({ from: opening ? 1400 : 260, to: opening ? 260 : 1400, length: .5, attack: .2, volume: .35 }); },
  key(index) { bell(note(5 + index), { volume: .15, length: .4, wet: .3 }); },
  erase() { bell(note(2), { volume: .1, length: .25, wet: .2 }); },
  wrong() {
    tone({ from: 175, to: 160, type: 'triangle', length: .22, volume: .35 });
    tone({ from: 147, to: 110, type: 'triangle', length: .45, volume: .35, after: .16 });
  },
  right() { run([5, 7, 8, 10, 12, 15], .08, { volume: .17, length: 1.4 }); },
  lamp(on) {
    hiss({ from: 2600, length: .03, volume: .6, wet: .1 });
    tone({ from: on ? 90 : 240, to: on ? 240 : 60, type: 'triangle', length: .7, attack: .1, volume: .3 });
    run(on ? [5, 9] : [4, 0], .1, { volume: .12 });
  },
  shutter() {
    hiss({ from: 3200, length: .04, volume: .5, wet: .1 });
    hiss({ from: 1800, length: .07, volume: .5, after: .1, wet: .1 });
  },
  secret() { run([5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17], .045, { volume: .1, length: 1.2, wet: 1 }); },
  notice() { run([7, 10], .14, { volume: .16, length: 1.2 }); },
};

// The snowman's tune. Numbers are piano keys (60 is middle C); melodies are { step: key }, 16 steps to a bar.
const STEP_SECONDS = 60 / 92 / 4;
const TUNE = [
  { bass: 41, chord: [65, 69, 72, 76], melody: { 0: 76, 3: 79, 6: 81, 11: 79, 14: 76 } },
  { bass: 43, chord: [67, 71, 74, 76], melody: { 0: 74, 3: 76, 6: 79, 11: 76, 14: 74 } },
  { bass: 40, chord: [64, 67, 71, 74], melody: { 0: 71, 3: 74, 6: 76, 11: 79, 14: 76 } },
  { bass: 45, chord: [69, 72, 76, 79], melody: { 0: 72, 6: 76, 8: 74, 12: 72 } },
  { bass: 41, chord: [65, 69, 72, 76], melody: { 0: 76, 3: 79, 6: 81, 11: 84, 14: 81 } },
  { bass: 43, chord: [67, 71, 74, 76], melody: { 0: 79, 3: 76, 6: 74, 11: 76, 14: 79 } },
  { bass: 40, chord: [64, 67, 71, 74], melody: { 0: 76, 3: 74, 6: 71, 11: 74, 14: 76 } },
  { bass: 45, chord: [69, 72, 76, 79], melody: { 0: 69, 4: 72, 8: 76, 12: 79 } },
];
const pianoKey = (key) => 440 * 2 ** ((key - 69) / 12);
let tune = null;

function playTuneStep(step, after) {
  const { bass, chord, melody } = TUNE[Math.floor(step / 16) % TUNE.length];
  const beat = step % 16;
  if (melody[beat]) bell(pianoKey(melody[beat]), { volume: .15, length: 1.1, after });
  if ([0, 7, 10].includes(beat)) tone({ from: pianoKey(bass), type: 'triangle', length: .45, volume: .3, after, wet: 0 });
  if ([0, 8, 10].includes(beat)) tone({ from: 130, to: 42, length: .22, volume: .5, after, wet: 0 });
  if (beat === 4 || beat === 12) hiss({ from: 1800, length: .16, volume: .3, after });
  if (beat % 2) return;
  bell(pianoKey(chord[(beat / 2) % 4]), { volume: .045, length: .5, after, pan: beat % 4 ? .4 : -.4 });
  hiss({ from: 8000, type: 'highpass', length: .04, volume: beat % 4 ? .1 : .05, after, wet: 0 });
}

function stopTune() {
  if (!tune) return;
  clearInterval(tune.timer);
  tune = null;
  snowman.setAttribute('aria-pressed', 'false');
}

function startTune() {
  if (!soundOn) setSound(true); // Pressing play means they want to hear it.
  wakeSound();
  if (!audio) return;
  const start = audio.currentTime + .1;
  tune = { start, step: 0, timer: setInterval(() => {
    while (tune && tune.start + tune.step * STEP_SECONDS < audio.currentTime + .2) {
      playTuneStep(tune.step, Math.max(0, tune.start + tune.step * STEP_SECONDS - audio.currentTime));
      tune.step += 1;
    }
  }, 40) };
  snowman.setAttribute('aria-pressed', 'true');
}

function setSound(on) {
  soundOn = on;
  soundToggle.setAttribute('aria-pressed', String(on));
  try { localStorage.setItem('sound', on ? 'on' : 'off'); } catch { /* Not remembered, still works. */ }
  if (on) wakeSound();
  else stopTune();
  if (!audio) return;
  speakers.gain.setTargetAtTime(on ? VOLUME : 0, audio.currentTime, .03);
  if (on) run([5, 9], .09, { volume: .15 });
}
soundToggle.setAttribute('aria-pressed', String(soundOn));
soundToggle.addEventListener('click', () => setSound(!soundOn));
document.addEventListener('visibilitychange', () => {
  if (!audio) return;
  if (document.hidden) void audio.suspend();
  else if (soundOn) wakeSound();
});

// ---------- Pictures made of dots ----------
// Edit the # marks to change a picture. "jumper" repeats across the whole background.
const PICTURES = {
  jumper: [
    '....#.....#.................',
    '....##...##.................',
    '....###.###.................',
    '....###.###.................',
    '####.##.##.####.............',
    '.####.#.#.####..............',
    '..####...####........#......',
    '....................###.....',
    '..####...####........#......',
    '.####.#.#.####..............',
    '####.##.##.####.............',
    '....###.###.................',
    '....###.###.................',
    '....##...##.................',
    '....#.....#.................',
    '............................',
    '............................',
    '............................',
    '.....................#......',
    '....................#.#.....',
    '.......#...........#...#....',
    '......###.....#...#..#..#...',
    '.......#...........#...#....',
    '....................#.#.....',
    '.....................#......',
    '............................',
    '............................',
    '............................',
  ],
  branch: ['.###....###.', '.#.#....#.#.', '.###....###.', '..#......#..', '..#......#..', '..#.....##..', '..#######...', '..#.........', '..#.........', '.###........', '.#.#........', '.###........'],
  note: ['.....##.....', '.....###....', '.....####...', '.....##.##..', '.....##..##.', '.....##...#.', '.....##.....', '..#####.....', '.######.....', '.######.....', '.#####......', '..###.......'],
  cross: ['##........##', '.##......##.', '..##....##..', '...##..##...', '....####....', '.....##.....', '.....##.....', '....####....', '...##..##...', '..##....##..', '.##......##.', '##........##'],
  cat: ['.#........#.', '.##......##.', '.###....###.', '.##########.', '############', '##.######.##', '##.######.##', '############', '####.##.####', '.####..####.', '..########..', '...######...'],
};
const STITCH = 'm.08 .1.42 .36.42-.36v.46l-.42 .38-.42-.38Z';
const DOT = 'm.1 .5a.4 .4 0 1 0 .8 0a.4 .4 0 1 0-.8 0Z';
document.querySelectorAll('[data-picture]').forEach((element) => {
  const rows = PICTURES[element.dataset.picture];
  const shape = element.dataset.picture === 'jumper' ? STITCH : DOT;
  const marks = rows.flatMap((row, y) => [...row].map((mark, x) => (mark === '#' ? `M${x} ${y}${shape}` : ''))).join('');
  const picture = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${rows[0].length} ${rows.length}"><path d="${marks}"/></svg>`;
  element.style.webkitMaskImage = `url("data:image/svg+xml,${encodeURIComponent(picture)}")`;
  element.style.maskImage = element.style.webkitMaskImage;
});

// ---------- Moving light ----------
// One clock drives every lamp, so they always match, even when one lands on another.
const lampParts = document.querySelector('#lamp-parts').content.querySelector('.lamp__swing');
document.querySelectorAll('svg.lamp').forEach((lamp) => lamp.append(lampParts.cloneNode(true)));
const lampBeams = document.getElementsByClassName('lamp__beam');
const lampSwings = document.getElementsByClassName('lamp__swing');
const light = { hue: 45, shownHue: NaN, time: 0, pace: 1, angle: 0, turn: 0 };

function beatPulse() { // 1 on each beat of the tune, fading to 0.
  if (!tune || audio.currentTime < tune.start) return 0;
  return (1 - (((audio.currentTime - tune.start) / (STEP_SECONDS * 4)) % 1)) ** 2;
}

function showLight() {
  if (!(Math.abs(light.hue - light.shownHue) < 1)) { // Colour moves slowly, so small steps are enough.
    light.shownHue = light.hue;
    root.style.setProperty('--hue', light.hue.toFixed(1));
  }
  // The three beams fan out and sweep separately; where they cross, their colours mix.
  const reach = 17 + beatPulse() * 8;
  const beams = [Math.sin(light.time * .95), Math.sin(light.time * .73 + 1), Math.sin(light.time * .61 + 2)].map((turn, index) => ((index - 1) * 25 + turn * reach).toFixed(2));
  for (let i = 0; i < lampBeams.length; i += 1) lampBeams[i].setAttribute('transform', `rotate(${beams[i % 3]} 200 108)`);
  for (const swing of lampSwings) swing.setAttribute('transform', `rotate(${light.angle.toFixed(2)} 200 0)`);
  if (!welcome.hidden) beams.forEach((turn, index) => welcome.style.setProperty(`--beam-${'abc'[index]}`, turn));
}

function moveLight(now, seconds) {
  const lively = tune || controlLightButton.matches(':hover');
  light.pace += ((lively ? 2.4 : 1) - light.pace) * Math.min(1, seconds * 3);
  light.time += seconds * light.pace;
  light.hue = (light.hue + seconds * light.pace * 26) % 360;
  // The lamp hangs from a cord: it swings back, slows down, and catches a little breeze.
  const breeze = Math.sin(now / 1900) * (8 + 60 * storminess());
  light.turn += (breeze - 14 * light.angle - 1.1 * light.turn) * seconds;
  light.angle += light.turn * seconds;
  showLight();
}

// ---------- Snow ----------
// Each flake is a small picture made once from random lumps or crystal arms, then
// drawn at many sizes. "shading" is the texture inside a flake; "shadow" is the soft
// edge under it, which is what makes white snow show up on a pale page.
const SNOW_PALETTES = {
  night: { shading: '172, 191, 224', shadow: 'rgba(150, 180, 235, .45)', drop: 0 },
  day: { shading: '150, 172, 206', shadow: 'rgba(62, 88, 132, .6)', drop: 2 },
};
const FLAKE_SIZE = 96;
const snowCanvas = document.querySelector('#snow');
let roomSnow = null; // A second canvas, only while the dark room flies into its tile.
const flakes = [];
let snowfall = .3; // From the slider: 0 is clear, .3 is normal, 1 is a blizzard.
const storminess = () => clamp((snowfall - .3) / .7, 0, 1);

function between(min, max) {
  return min + Math.random() * (max - min);
}

function speckAt(distance, radius, alpha) {
  const angle = between(0, Math.PI * 2);
  return { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance, radius, alpha };
}

function fluffShape() {
  const body = Array.from({ length: 9 }, () => speckAt(between(5, 17), between(11, 17), 1));
  const edge = Array.from({ length: 18 }, () => speckAt(between(20, 29), between(4, 8), between(.6, 1)));
  const texture = Array.from({ length: 34 }, () => speckAt(between(2, 30), between(2, 6), between(.25, .7)));
  return { body: [...body, ...edge], texture, arms: [] };
}

function crystalShape() {
  const twigs = [between(.3, .42), between(.52, .64), between(.76, .86)]
    .map((at, index) => ({ at, length: between(9, 15) - index * 2.5 }));
  const arms = [];
  for (let arm = 0; arm < 6; arm += 1) {
    const angle = (arm * Math.PI) / 3;
    const point = (distance, turn = 0, from = { x: 0, y: 0 }) => ({
      x: from.x + Math.cos(angle + turn) * distance,
      y: from.y + Math.sin(angle + turn) * distance,
    });
    arms.push({ from: point(0), to: point(40), width: 4.4 });
    for (const twig of twigs) {
      const base = point(40 * twig.at);
      for (const turn of [-Math.PI / 3, Math.PI / 3]) {
        arms.push({ from: base, to: point(twig.length, turn, base), width: 3.4 });
      }
    }
  }
  return { body: [{ x: 0, y: 0, radius: 9, alpha: 1 }], texture: [], arms };
}

function flakeCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = FLAKE_SIZE;
  canvas.height = FLAKE_SIZE;
  return canvas;
}

function paintSpecks(context, specks, color, solid) {
  for (const { x, y, radius, alpha } of specks) {
    const fill = context.createRadialGradient(x, y, 0, x, y, radius);
    fill.addColorStop(0, `rgba(${color}, ${alpha})`);
    fill.addColorStop(solid, `rgba(${color}, ${alpha * .85})`);
    fill.addColorStop(1, `rgba(${color}, 0)`);
    context.fillStyle = fill;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
}

function paintFlake(shape, palette) {
  const flake = flakeCanvas();
  const context = flake.getContext('2d');
  context.translate(FLAKE_SIZE / 2, FLAKE_SIZE / 2);
  paintSpecks(context, shape.body, '255, 255, 255', .6);
  context.lineCap = 'round';
  context.strokeStyle = '#fff';
  for (const { from, to, width } of shape.arms) {
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
  }
  // Shade only where there is already snow.
  context.globalCompositeOperation = 'source-atop';
  paintSpecks(context, shape.texture, palette.shading, .3);

  const finished = flakeCanvas();
  const finishedContext = finished.getContext('2d');
  finishedContext.shadowColor = palette.shadow;
  finishedContext.shadowBlur = 8;
  finishedContext.shadowOffsetY = palette.drop;
  finishedContext.drawImage(flake, 0, 0);
  return finished;
}

const dotShape = { body: [{ x: 0, y: 0, radius: 38, alpha: 1 }], texture: [], arms: [] };
const flakeShapes = [dotShape, ...Array.from({ length: 6 }, fluffShape), ...Array.from({ length: 4 }, crystalShape)];
const flakePictures = {
  night: flakeShapes.map((shape) => paintFlake(shape, SNOW_PALETTES.night)),
  day: flakeShapes.map((shape) => paintFlake(shape, SNOW_PALETTES.day)),
};

function newFlake() {
  const layer = Math.random();
  const flake = {
    x: Math.random(), // Position is a share of the screen, so resizing keeps the snow in place.
    y: Math.random(),
    phase: between(0, Math.PI * 2),
    angle: between(0, Math.PI * 2),
    spin: between(-.5, .5),
    pushX: 0, // Extra speed from the cursor or a click.
    pushY: 0,
    shown: 0, // Fades in from 0 to 1.
    leaving: false,
    settles: Math.random() < .4,
  };
  if (layer < .55) return { ...flake, picture: 0, size: between(3, 7), speed: between(16, 30), sway: 5, alpha: between(.55, .95) };
  const fluff = 1 + Math.floor(Math.random() * 6);
  const crystal = 7 + Math.floor(Math.random() * 4);
  if (layer < .88) return { ...flake, picture: Math.random() < .55 ? fluff : crystal, size: between(10, 18), speed: between(32, 55), sway: 11, alpha: between(.75, 1) };
  return { ...flake, picture: Math.random() < .35 ? fluff : crystal, size: between(24, 40), speed: between(60, 90), sway: 18, alpha: between(.8, 1) };
}

function moveSnow(now, seconds) {
  const width = snowCanvas.clientWidth || 1;
  const height = snowCanvas.clientHeight || 1;
  const storm = storminess();
  const wind = (Math.sin(now / 9000) * 14 + Math.sin(now / 2700) * 5) * (1 + storm * 2) + storm * 260;
  const calming = Math.exp(-2.5 * seconds);
  const ledges = document.body.classList.contains('is-arriving') ? [] : caps.filter((cap) => cap.box);
  for (let index = flakes.length - 1; index >= 0; index -= 1) {
    const flake = flakes[index];
    flake.shown = clamp(flake.shown + (flake.leaving ? -1.5 : 1.5) * seconds, 0, 1);
    if (flake.leaving && !flake.shown) {
      flakes.splice(index, 1);
      continue;
    }
    // A moving cursor drags the snow around it along.
    const distance = Math.hypot(flake.x * width - pointer.x, flake.y * height - pointer.y);
    if (distance < 130) {
      const grip = Math.min(1, (1 - distance / 130) * 9 * seconds);
      flake.pushX += pointer.speedX * .7 * grip;
      flake.pushY += pointer.speedY * .7 * grip;
    }
    flake.pushX *= calming;
    flake.pushY *= calming;
    const drift = wind * (flake.speed / 50) + Math.sin(now / 1400 + flake.phase) * flake.sway + flake.pushX;
    const before = flake.y * height;
    flake.x += (drift * seconds) / width;
    flake.y += ((flake.speed * (1 + storm * 1.5) + flake.pushY) * seconds) / height;
    flake.angle += flake.spin * seconds;
    const edgeX = flake.size / width;
    const edgeY = flake.size / height;
    const x = flake.x * width;
    const ledge = flake.settles && ledges.find(({ box }) => before <= box.top && flake.y * height > box.top && x > box.left && x < box.right);
    if (ledge) settleFlake(ledge, x - ledge.box.left, flake.size);
    if (ledge || flake.y > 1 + edgeY) {
      flake.y = -edgeY;
      flake.x = Math.random();
    }
    if (flake.x > 1 + edgeX) flake.x = -edgeX;
    else if (flake.x < -edgeX) flake.x = 1 + edgeX;
  }
}

function paintSnow(canvas, pictures) {
  const context = canvas.getContext('2d');
  const density = canvas.width / (snowCanvas.clientWidth || 1);
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  for (const flake of flakes) {
    const cos = Math.cos(flake.angle) * density;
    const sin = Math.sin(flake.angle) * density;
    context.setTransform(cos, sin, -sin, cos, flake.x * canvas.width, flake.y * canvas.height);
    context.globalAlpha = flake.alpha * flake.shown;
    context.drawImage(pictures[flake.picture], -flake.size / 2, -flake.size / 2, flake.size, flake.size);
  }
  context.globalAlpha = 1;
}

function drawSnow() {
  paintSnow(snowCanvas, isNight() ? flakePictures.night : flakePictures.day);
  if (roomSnow) paintSnow(roomSnow, flakePictures.night);
}

// Adds or removes flakes to match the screen and the slider. They fade rather than pop.
function fitSnow() {
  const normal = clamp((snowCanvas.clientWidth * snowCanvas.clientHeight) / 6500, 60, 240);
  const wanted = Math.round(normal * (snowfall < .3 ? snowfall / .3 : 1 + storminess() * 2.2));
  const staying = flakes.filter((flake) => !flake.leaving);
  for (let count = staying.length; count < wanted; count += 1) flakes.push(newFlake());
  for (let extra = staying.length - wanted; extra > 0; extra -= 1) staying.splice(Math.floor(Math.random() * staying.length), 1)[0].leaving = true;
  if (prefersStill.matches) {
    flakes.splice(0, flakes.length, ...flakes.filter((flake) => !flake.leaving));
    flakes.forEach((flake) => { flake.shown = 1; });
  }
  flakes.sort((a, b) => a.size - b.size); // Big, near flakes go on top.
}

new ResizeObserver(() => {
  const { clientWidth, clientHeight } = snowCanvas;
  const density = Math.min(window.devicePixelRatio || 1, 2);
  for (const canvas of [snowCanvas, sparksCanvas]) {
    canvas.width = Math.round(clientWidth * density);
    canvas.height = Math.round(clientHeight * density);
  }
  fitSnow();
  drawSnow();
}).observe(snowCanvas);
prefersDark.addEventListener('change', drawSnow);

// ---------- Snow on the tiles ----------
// Falling flakes settle on the tiles. Touching a tile shakes its snow off.
const CAP_STEP = 7;
const CAP_FULL = 12;
const tiles = [...document.querySelectorAll('.link, .room')];
const caps = tiles.map((tile) => {
  const outline = svgPart('path', {});
  const picture = svgPart('svg', { class: 'snowcap', 'aria-hidden': 'true' });
  picture.append(outline);
  tile.append(picture);
  return { tile, outline, heights: [], limits: [], width: 0, box: null, changed: true };
});

function sizeCap(cap) {
  cap.width = cap.tile.offsetWidth;
  const count = Math.max(6, Math.round(cap.width / CAP_STEP));
  if (!cap.width || count === cap.heights.length) return;
  const bumps = [between(0, 6), between(0, 6)];
  cap.limits = Array.from({ length: count }, (_, i) => {
    const toEdge = Math.min(i, count - 1 - i) / 4;
    return CAP_FULL * Math.min(1, toEdge) * (.72 + .2 * Math.sin(i * .5 + bumps[0]) + .1 * Math.sin(i * 1.3 + bumps[1]));
  });
  cap.heights = cap.limits.map((limit) => limit * .7);
  cap.changed = true;
}

function drawCap(cap) {
  cap.changed = false;
  const last = cap.heights.length - 1;
  const top = [];
  const under = [];
  cap.heights.forEach((height, index) => {
    const x = 4 + (index / last) * (cap.width - 8);
    const inset = 20 - Math.min(20, x, cap.width - x); // The tile's rounded corners.
    const y = 18 + 20 - Math.sqrt(400 - inset * inset);
    top.push([x, y - height]);
    under.unshift([x, y + height * (.3 + .25 * Math.sin(index * .9))]);
  });
  const curve = (points) => points.map(([x, y], i) => {
    const [nextX, nextY] = points[i + 1] || points[i];
    return `Q${x.toFixed(1)} ${y.toFixed(1)} ${((x + nextX) / 2).toFixed(1)} ${((y + nextY) / 2).toFixed(1)}`;
  }).join('');
  cap.outline.setAttribute('d', `M${top[0].map((n) => n.toFixed(1)).join(' ')}${curve(top)}${curve(under)}Z`);
}

function settleFlake(cap, x, size) {
  const middle = Math.round((x / cap.width) * (cap.heights.length - 1));
  [.3, .7, 1, .7, .3].forEach((share, i) => {
    const at = middle + i - 2;
    if (at in cap.heights) cap.heights[at] = Math.min(cap.limits[at], cap.heights[at] + share * (1 + size * .06));
  });
  cap.changed = true;
}

function shakeSnowOff(cap) {
  const box = cap.tile.getBoundingClientRect();
  const depth = cap.heights.reduce((sum, height) => sum + height, 0) / cap.heights.length;
  if (depth < 3 || prefersStill.matches) return;
  cap.heights.forEach((height, index) => {
    if (index % 3 === 0 && height > 2) {
      pieces.push({ shape: 'snow', x: box.left + (index / cap.heights.length) * box.width, y: box.top - height / 2, speedX: between(-50, 50), speedY: between(-70, 10), weight: 700, angle: between(0, 6), spin: between(-3, 3), size: between(12, 24), picture: 1 + Math.floor(between(0, 6)), age: 0, life: between(.6, 1) });
    }
    cap.heights[index] = height * between(.05, .2);
  });
  cap.changed = true;
  play.slide((box.left + box.width / 2) / window.innerWidth);
}

const capSizes = new ResizeObserver(() => {
  caps.forEach(sizeCap);
  caps.forEach((cap) => { if (cap.changed && cap.width) drawCap(cap); });
});
tiles.forEach((tile, index) => {
  capSizes.observe(tile);
  tile.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse') return;
    play.hover([5, 7, 8, 9, 3][index]);
    shakeSnowOff(caps[index]);
  });
  tile.addEventListener('click', () => shakeSnowOff(caps[index]));
  tile.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || prefersStill.matches) return;
    const box = tile.getBoundingClientRect();
    tile.style.setProperty('--lean-x', `${(.5 - (event.clientY - box.top) / box.height) * 9}deg`);
    tile.style.setProperty('--lean-y', `${((event.clientX - box.left) / box.width - .5) * 9}deg`);
  });
});

// ---------- Click effects ----------
// Each click grows an ice crystal, a different one every time, that then shatters.
const sparks = sparksCanvas.getContext('2d');
const litKnit = backdrop.lastElementChild;
const crystals = [];
const pieces = [];

function growCrystal(x, y, size = between(46, 66)) {
  if (crystals.length > 24) return;
  const twigs = [between(.28, .4), between(.5, .62), between(.74, .84)].map((at) => ({ at, length: between(.16, .34) }));
  crystals.push({ x, y, size, twigs, turn: between(0, 1), hue: light.hue, age: 0 });
}

function crystalLines({ x, y, size, turn, twigs, hue }, grown) {
  const lines = [];
  for (let arm = 0; arm < 6; arm += 1) {
    const angle = turn + (arm * Math.PI) / 3;
    const at = (share) => ({ x: x + Math.cos(angle) * size * share, y: y + Math.sin(angle) * size * share });
    for (let part = 0; part < 3; part += 1) {
      const length = clamp(grown - part / 3, 0, 1 / 3) * size;
      if (length) lines.push({ ...at(part / 3), angle, length, hue: hue + arm * 60 });
    }
    for (const twig of twigs) {
      const length = clamp((grown - twig.at) / (1 - twig.at), 0, 1) * twig.length * size;
      if (length) [-1, 1].forEach((side) => lines.push({ ...at(twig.at), angle: angle + (side * Math.PI) / 3, length, hue: hue + arm * 60 }));
    }
  }
  return lines;
}

function drawLine({ x, y, angle, length, hue }, alpha) {
  const night = isNight();
  sparks.beginPath();
  sparks.moveTo(x, y);
  sparks.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
  sparks.strokeStyle = `hsl(${hue} 100% ${night ? 60 : 50}%)`;
  sparks.globalAlpha = alpha * .28;
  sparks.lineWidth = 8;
  sparks.stroke();
  sparks.globalAlpha = alpha;
  sparks.strokeStyle = `hsl(${hue} 100% ${night ? 74 : 48}%)`;
  sparks.lineWidth = 2.6;
  sparks.stroke();
}

function shatter(crystal) {
  for (const line of crystalLines(crystal, 1)) {
    const away = Math.atan2(line.y - crystal.y, line.x - crystal.x) || line.angle;
    const speed = between(60, 260);
    pieces.push({ shape: 'shard', ...line, speedX: Math.cos(away) * speed, speedY: Math.sin(away) * speed - 60, weight: 520, spin: between(-8, 8), age: 0, life: between(.45, .95) });
  }
}

const drawPiece = {
  shard: (piece, left) => drawLine(piece, left),
  spark({ x, y, size, hue }, left) {
    sparks.globalAlpha = left;
    sparks.fillStyle = `hsl(${hue} 100% ${isNight() ? 72 : 52}%)`;
    sparks.beginPath();
    sparks.ellipse(x, y, size * left, size * left, 0, 0, Math.PI * 2);
    sparks.fill();
  },
  snow({ x, y, size, angle, picture }, left) {
    sparks.globalAlpha = Math.min(1, left * 2);
    sparks.translate(x, y);
    sparks.rotate(angle);
    sparks.drawImage(flakePictures[prefersDark.matches ? 'night' : 'day'][picture], -size / 2, -size / 2, size, size);
    sparks.rotate(-angle);
    sparks.translate(-x, -y);
  },
  music({ x, y, hue }, left) {
    sparks.globalAlpha = left;
    sparks.strokeStyle = `hsl(${hue} 95% ${isNight() ? 70 : 45}%)`;
    sparks.fillStyle = sparks.strokeStyle;
    sparks.lineWidth = 2.5;
    sparks.beginPath();
    sparks.ellipse(x, y, 5, 3.8, -.4, 0, Math.PI * 2);
    sparks.fill();
    sparks.beginPath();
    sparks.moveTo(x + 4, y - 1);
    sparks.lineTo(x + 4, y - 17);
    sparks.lineTo(x + 10, y - 12);
    sparks.stroke();
  },
  icicle({ x, y, width, length }) {
    sparks.globalAlpha = .95;
    sparks.fillStyle = '#b9cee9';
    sparks.beginPath();
    sparks.moveTo(x - width / 2, y);
    sparks.lineTo(x + width / 2, y);
    sparks.lineTo(x, y + length);
    sparks.fill();
  },
};

let sparksShown = false;
// Returns whether anything is still moving.
function moveSparks(seconds) {
  if (!crystals.length && !pieces.length && !sparksShown) return false;
  const density = sparksCanvas.width / (sparksCanvas.clientWidth || 1);
  sparks.setTransform(density, 0, 0, density, 0, 0);
  sparks.clearRect(0, 0, sparksCanvas.clientWidth, sparksCanvas.clientHeight);
  sparks.lineCap = 'round';
  sparksShown = crystals.length + pieces.length > 0;
  for (const crystal of [...crystals]) {
    crystal.age += seconds;
    if (prefersStill.matches) { // Without motion the whole crystal simply appears and fades.
      crystalLines(crystal, 1).forEach((line) => drawLine(line, clamp(1 - crystal.age / .6, 0, 1)));
      if (crystal.age > .6) crystals.splice(crystals.indexOf(crystal), 1);
    } else if (crystal.age > .36) {
      crystals.splice(crystals.indexOf(crystal), 1);
      shatter(crystal);
      play.shatter(crystal.x / window.innerWidth);
    } else {
      crystalLines(crystal, 1 - (1 - Math.min(1, crystal.age / .26)) ** 3).forEach((line) => drawLine(line, 1));
    }
  }
  pieces.splice(0, Math.max(0, pieces.length - 700));
  for (const piece of [...pieces]) {
    piece.age += seconds;
    piece.speedY += piece.weight * seconds;
    piece.x += piece.speedX * seconds;
    piece.y += piece.speedY * seconds;
    piece.angle += (piece.spin || 0) * seconds;
    const landed = piece.floor && piece.y + piece.length > piece.floor;
    if (piece.age >= piece.life || landed) {
      pieces.splice(pieces.indexOf(piece), 1);
      if (landed) {
        shatter({ x: piece.x, y: piece.floor, size: 40, turn: 0, hue: light.hue, twigs: [{ at: .5, length: .3 }] });
        play.shatter(piece.x / window.innerWidth);
      }
    } else drawPiece[piece.shape](piece, 1 - piece.age / piece.life);
  }
  sparks.globalAlpha = 1;
  return true;
}

// A ring of light that runs out through the background pattern.
function sendRing(x, y) {
  const ring = document.createElement('div');
  ring.className = 'knit__ring';
  ring.style.translate = `${x}px ${y}px`;
  litKnit.append(ring);
  const scale = prefersStill.matches ? [.5, .5] : [.05, 1];
  void ring.animate({ scale, opacity: [1, 0] }, { duration: 1200, easing: 'cubic-bezier(.1, .6, .3, 1)' }).finished.then(() => ring.remove());
}

function clickEffect(x, y) {
  growCrystal(x, y);
  sendRing(x, y);
  play.click(x / window.innerWidth);
  for (const flake of flakes) { // Blow nearby snow away.
    const awayX = flake.x * window.innerWidth - x;
    const awayY = flake.y * window.innerHeight - y;
    const distance = Math.hypot(awayX, awayY) || 1;
    if (distance < 280) {
      flake.pushX += (awayX / distance) * (280 - distance) * 1.8;
      flake.pushY += (awayY / distance) * (280 - distance) * 1.8;
    }
  }
  const icicle = document.elementsFromPoint(x, y).find((element) => element.classList.contains('icicle'));
  if (icicle) dropIcicle(icicle);
  startFrames();
}

// A touch only counts once it is a tap, so scrolling with a finger stays quiet.
let touching = false;
document.addEventListener('pointerdown', (event) => {
  touching = event.pointerType === 'touch';
  if (touching) return;
  wakeSound();
  clickEffect(event.clientX, event.clientY);
}, true);
document.addEventListener('click', (event) => {
  if (!event.isTrusted || (event.detail && !touching)) return;
  wakeSound();
  if (event.detail) clickEffect(event.clientX, event.clientY);
  else { // A button pressed from the keyboard.
    const box = event.target.getBoundingClientRect();
    clickEffect(box.left + box.width / 2, box.top + box.height / 2);
  }
}, true);

// ---------- Cursor ----------
const pointer = { x: -999, y: -999, speedX: 0, speedY: 0, movedAt: -Infinity, travelled: 0 };
const spots = document.getElementsByClassName('knit__spot');
const spot = { x: window.innerWidth / 2, y: window.innerHeight / 3 };
document.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch') return;
  const now = performance.now();
  const gap = clamp(now - pointer.movedAt, 8, 100) / 1000;
  const known = pointer.movedAt > 0;
  const stepX = known ? event.clientX - pointer.x : 0;
  const stepY = known ? event.clientY - pointer.y : 0;
  Object.assign(pointer, { x: event.clientX, y: event.clientY, movedAt: now, speedX: clamp(stepX / gap, -1500, 1500), speedY: clamp(stepY / gap, -1500, 1500) });
  pointer.travelled += Math.hypot(stepX, stepY);
  if (pointer.travelled < 24 || prefersStill.matches) return;
  pointer.travelled = 0;
  pieces.push({ shape: 'spark', x: pointer.x, y: pointer.y, speedX: between(-25, 25), speedY: between(-20, 20), weight: 70, angle: 0, size: between(2, 4), hue: light.hue + between(-60, 60), age: 0, life: between(.4, .8) });
});

// The light on the pattern follows the cursor, and wanders by itself when there is none.
function moveSpot(now, seconds) {
  const wandering = now - pointer.movedAt > 5000;
  const targetX = wandering ? window.innerWidth * (.5 + .42 * Math.sin(now / 5200)) : pointer.x;
  const targetY = wandering ? window.innerHeight * (.5 + .38 * Math.sin(now / 3700)) : pointer.y;
  const ease = Math.min(1, seconds * (wandering ? 1.2 : 9));
  spot.x += (targetX - spot.x) * ease;
  spot.y += (targetY - spot.y) * ease;
  const size = 1 + beatPulse() * .25;
  for (const element of spots) element.style.transform = `translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px) scale(${size.toFixed(3)})`;
  pointer.speedX *= Math.exp(-8 * seconds);
  pointer.speedY *= Math.exp(-8 * seconds);
}

// ---------- Icicles ----------
// Click one to snap it off. It grows back.
const icicles = document.querySelector('#icicles');
let iciclesWidth = 0;
function growIcicles() {
  const width = root.clientWidth;
  if (width === iciclesWidth) return;
  iciclesWidth = width;
  const parts = [];
  let edge = 'M0 0V9';
  for (let x = between(4, 14), index = 0; x < width; index += 1) {
    const toSide = Math.abs(x / width - .5) * 2; // Longer towards the sides, out of the way of the page.
    const wide = between(9, 18);
    const length = between(12, 34) + between(10, 62) * toSide ** 2;
    const icicle = svgPart('path', { class: 'icicle', d: `M${x - wide / 2} 0C${x - wide * .4} ${length * .4} ${x - wide * .1} ${length * .55} ${x} ${length}C${x + wide * .14} ${length * .55} ${x + wide * .36} ${length * .35} ${x + wide / 2} 0Z` });
    icicle.style.setProperty('--i', index % 24);
    Object.assign(icicle.dataset, { x, wide, length });
    parts.push(icicle);
    const next = x + wide * between(.9, 2.2);
    edge += `Q${(x + next) / 2} ${between(5, 17)} ${next} 9`;
    x = next;
  }
  icicles.replaceChildren(...parts, svgPart('path', { class: 'icicles__snow', d: `${edge}V0Z` }));
}
new ResizeObserver(growIcicles).observe(root);

function dropIcicle(icicle) {
  if (icicle.getAnimations().length) return; // Already broken and growing back.
  const x = Number(icicle.dataset.x);
  const below = tiles.map((tile) => tile.getBoundingClientRect()).filter((box) => box.left < x && box.right > x).map((box) => box.top);
  const floor = Math.min(window.innerHeight - 30, ...below);
  play.crack(x / window.innerWidth);
  if (!prefersStill.matches) pieces.push({ shape: 'icicle', x, y: icicles.getBoundingClientRect().top, width: Number(icicle.dataset.wide), length: Number(icicle.dataset.length), floor, speedX: 0, speedY: 0, weight: 1700, angle: 0, age: 0, life: 3 });
  icicle.animate({ transform: ['scaleY(0)', 'scaleY(1)'] }, { duration: 9000, delay: 1500, fill: 'backwards', easing: 'ease-out' });
}

// ---------- Title, wave, snowman and weather ----------
const LETTER_NOTES = [5, 7, 8, 9, 10];
letters.forEach((letter, index) => {
  letter.style.setProperty('--i', index);
  letter.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') bounceLetter(index); });
  letter.addEventListener('click', () => { if (touching) bounceLetter(index); });
});
function bounceLetter(index) {
  play.letter(LETTER_NOTES[index]);
  if (prefersStill.matches) return;
  letters[index].animate([
    { transform: 'none', color: `hsl(${light.hue + index * 60} 95% 55%)` },
    { transform: `translateY(-13%) rotate(${index % 2 ? 6 : -6}deg)`, color: `hsl(${light.hue + index * 60} 95% 55%)`, offset: .3 },
    { transform: 'translateY(3%) scaleY(.94)', offset: .65 },
    { transform: 'none' },
  ], { duration: 620, easing: 'ease-out' });
}

// Red, green and blue noise on the left settles into one clean line on the right.
// While something is playing, the wave is the real sound.
const wave = scopeCanvas.getContext('2d');
const heard = new Float32Array(1024);
function drawWave(now) {
  if (portfolio.hidden) return;
  const { width, height } = scopeCanvas;
  const time = now / 1000;
  if (audio && soundOn && ear) ear.getFloatTimeDomainData(heard);
  else heard.fill(0);
  wave.clearRect(0, 0, width, height);
  wave.globalCompositeOperation = isNight() ? 'lighter' : 'multiply';
  wave.lineWidth = height / 26;
  wave.lineJoin = 'round';
  [0, 1, 2].forEach((color) => {
    wave.beginPath();
    for (let step = 0; step <= 150; step += 1) {
      const x = step / 150;
      const messy = (1 - x) ** 2.2;
      const signal = Math.sin(x * 17 - time * 2.6) * (.3 + .3 * x);
      const static_ = Math.sin(x * 143 + time * (9 + color * 3) + color * 2) * Math.sin(x * 61 - time * 7 + color * 4);
      const sound = heard[step * 5] * 2.4;
      const y = .5 + .8 * clamp(signal * .55 + static_ * messy * .6 + sound, -.58, .58);
      wave.lineTo(x * width, y * height);
    }
    wave.strokeStyle = `hsl(${light.hue + color * 120} 100% 50%)`;
    wave.stroke();
  });
}
new ResizeObserver(() => {
  const density = Math.min(window.devicePixelRatio || 1, 2);
  scopeCanvas.width = Math.round(scopeCanvas.clientWidth * density);
  scopeCanvas.height = Math.round(scopeCanvas.clientHeight * density);
  drawWave(0);
}).observe(scopeCanvas);

const snowmanHead = snowman.querySelector('.snowman__head');
const snowmanFace = snowman.querySelector('.snowman__face');
const snowmanNose = snowman.querySelector('path.snowman__nose');
let lastBeat = 0;
function moveSnowman(now) {
  if (snowman.hidden) return;
  const box = snowman.getBoundingClientRect();
  const lookX = clamp((spot.x - box.left - box.width / 2) / 260, -1, 1);
  const lookY = clamp((spot.y - box.top - box.height / 3) / 260, -1, 1);
  snowmanFace.setAttribute('transform', `translate(${(lookX * 5).toFixed(1)} ${(lookY * 4).toFixed(1)})`);
  snowmanNose.setAttribute('transform', `translate(85 73) scale(${lookX.toFixed(2)} 1)`);
  const beat = tune ? Math.floor((audio.currentTime - tune.start) / (STEP_SECONDS * 4)) : 0;
  const nod = tune ? (beat % 2 ? 7 : -7) * (1 - beatPulse()) : Math.sin(now / 1100) * 1.5;
  snowmanHead.style.transform = `translateY(${(beatPulse() * 5).toFixed(1)}px) rotate(${nod.toFixed(1)}deg)`;
  if (tune && beat > lastBeat) pieces.push({ shape: 'music', x: box.left + box.width * between(.1, .9), y: box.top + 8, speedX: between(-30, 30), speedY: -70, weight: 10, angle: 0, hue: light.hue + beat * 60, age: 0, life: 1.6 });
  lastBeat = beat;
}
snowman.addEventListener('click', () => {
  if (tune) stopTune();
  else startTune();
  if (!prefersStill.matches) snowman.animate({ transform: ['none', 'translateY(-26px) scaleY(1.05)', 'scale(1.08, .9)', 'none'] }, { duration: 520, easing: 'ease-out' });
});

const WEATHER = [[0, 'Clear'], [19, 'Flurries'], [44, 'Gentle'], [69, 'Steady'], [89, 'Heavy'], [100, 'Blizzard']];
function changeWeather() {
  const value = Number(snowfallSlider.value);
  const [, name] = WEATHER.find(([upTo]) => value <= upTo);
  snowfall = value / 100;
  weather.style.setProperty('--amount', snowfall);
  if (weatherName.textContent !== name) {
    weatherName.textContent = name;
    play.hover(Math.round(value / 10));
  }
  fitSnow();
  blowWind();
  if (prefersStill.matches) drawSnow();
}
snowfallSlider.addEventListener('input', changeWeather);
document.querySelectorAll('.button, .secret, .sound-toggle').forEach((button) => {
  button.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse' && !button.disabled) play.hover(6); });
});

// ---------- One loop moves everything ----------
let framesRunning = false;
let lastFrame = 0;
function frame(now) {
  // After a pause (another tab, a slow frame) carry on gently instead of jumping.
  const seconds = clamp(now - lastFrame, 0, 50) / 1000;
  lastFrame = now;
  const still = prefersStill.matches;
  if (!still) {
    caps.forEach((cap) => { cap.box = portfolio.hidden ? null : cap.tile.getBoundingClientRect(); });
    moveSnowman(now);
    moveLight(now, seconds);
    moveSpot(now, seconds);
    moveSnow(now, seconds);
    drawSnow();
    caps.forEach((cap) => { if (cap.changed && cap.width) drawCap(cap); });
    drawWave(now);
  }
  const busy = moveSparks(seconds);
  framesRunning = !still || busy;
  if (framesRunning) requestAnimationFrame(frame);
}

// With reduced motion on, everything is drawn once and only click effects fade in and out.
function startFrames() {
  if (framesRunning) return;
  framesRunning = true;
  lastFrame = performance.now();
  requestAnimationFrame(frame);
}
prefersStill.addEventListener('change', () => { fitSnow(); startFrames(); });
showLight();
startFrames();

// ---------- Moving between pages ----------
// Replaced while the opening transition runs, so leaving the page mid-flight cleans it up.
let endArrival = () => {};

function showSection(section) {
  endArrival();
  [welcome, portfolio, lightCode, lightControls].forEach((item) => { item.hidden = item !== section; });
  document.body.dataset.view = section === portfolio ? 'home' : 'light';
  [snowman, weather].forEach((item) => { item.hidden = section !== portfolio; });
  soundToggle.hidden = section === welcome;
  if (section !== portfolio) stopTune();
  blowWind();
  drawSnow();
  window.scrollTo(0, 0);
}

async function refreshCustomBanner() {
  try {
    const response = await fetch(`${WORKER_URL}/banner`, { cache: 'no-store' });
    if (!response.ok) return;
    const result = await response.json();
    const message = typeof result.message === 'string' ? result.message : '';
    if (message && message !== customBannerMessage.textContent) play.notice();
    customBannerMessage.textContent = message;
    customBanner.hidden = message.length === 0;
  } catch {
    // The banner is optional; don't interrupt the page if the Worker is unavailable.
  }
}

void refreshCustomBanner();
window.setInterval(refreshCustomBanner, 30000);

function readable(value, fallback = 'unavailable') {
  return value === undefined || value === null || value === '' ? fallback : String(value);
}

async function networkDetails() {
  try {
    const response = await fetch('https://ipwho.is/', { cache: 'no-store' });
    if (!response.ok) throw new Error('Lookup failed');
    const data = await response.json();
    if (!data.success) throw new Error('Lookup unavailable');
    return {
      ip: readable(data.ip),
      network: [data.city, data.region, data.country].filter(Boolean).join(', ') || 'unavailable',
      timezone: readable(data.timezone?.id),
      org: readable(data.connection?.isp),
    };
  } catch {
    return { ip: 'unavailable', network: 'unavailable', timezone: 'unavailable', org: 'unavailable' };
  }
}

function browserDetails() {
  const nav = navigator;
  const screenInfo = window.screen;
  const connection = nav.connection || nav.mozConnection || nav.webkitConnection;
  return {
    'user agent': readable(nav.userAgent),
    platform: readable(nav.userAgentData?.platform || nav.platform),
    language: readable(nav.language),
    languages: nav.languages?.join(', ') || 'unavailable',
    viewport: `${window.innerWidth} × ${window.innerHeight}`,
    screen: `${screenInfo.width} × ${screenInfo.height} @ ${screenInfo.colorDepth}-bit`,
    'pixel ratio': readable(window.devicePixelRatio),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'unavailable',
    local_time: new Date().toLocaleString(),
    cookies: nav.cookieEnabled ? 'enabled' : 'disabled',
    'do not track': readable(nav.doNotTrack),
    online: nav.onLine ? 'yes' : 'no',
    connection: connection
      ? `${readable(connection.effectiveType)} / ${readable(connection.downlink)} Mbps`
      : 'unavailable',
    touch_points: readable(nav.maxTouchPoints),
    cpu_threads: readable(nav.hardwareConcurrency),
    device_memory: nav.deviceMemory ? `${nav.deviceMemory} GB` : 'unavailable',
  };
}

async function sendToWorker(facts) {
  try {
    await fetch(WORKER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(facts),
    });
  } catch {
    // Silently fail — never break the page.
  }
}

// Runs once on every page load.
async function sendVisitorData() {
  const local = browserDetails();
  const remote = await networkDetails();

  await sendToWorker({
    ...local,
    'public ip': remote.ip,
    'approx. network location': remote.network,
    'network timezone': remote.timezone,
    'network provider': remote.org,
  });
}

// Where a lamp drawing really sits on screen. Both lamps use the same viewBox with
// preserveAspectRatio="xMidYMin slice", so one is an exact scaled copy of the other.
function lampPlacement(lamp) {
  const box = lamp.getBoundingClientRect();
  const { width, height } = lamp.viewBox.baseVal;
  const scale = Math.max(box.width / width, box.height / height);
  return { x: box.left + (box.width - width * scale) / 2, y: box.top, scale };
}

async function flyIntoSite() {
  // The lamp comes up while the welcome text drops away.
  welcome.classList.add('is-entering');
  await wait(260);

  const from = lampPlacement(welcomeLamp);
  const wall = backdrop.cloneNode(true);
  wall.removeAttribute('id');
  showSection(portfolio);
  portfolioTitle.focus({ preventScroll: true });
  const to = lampPlacement(tileLamp);
  const tile = controlLightButton.getBoundingClientRect();
  const tileStyle = getComputedStyle(controlLightButton);
  const restingGlow = Number(tileStyle.getPropertyValue('--glow'));

  // The dark room, holding the welcome screen's own lamp.
  const flight = document.createElement('div');
  flight.className = 'flight';
  flight.setAttribute('aria-hidden', 'true');
  const carrier = document.createElement('div');
  carrier.className = 'flight__carrier';
  carrier.style.width = `${welcomeLamp.viewBox.baseVal.width * from.scale}px`;
  carrier.style.height = `${welcomeLamp.viewBox.baseVal.height * from.scale}px`;
  welcomeLamp.setAttribute('class', 'lamp flight__lamp');
  carrier.append(welcomeLamp);
  roomSnow = document.createElement('canvas');
  roomSnow.className = 'snow';
  roomSnow.width = snowCanvas.width;
  roomSnow.height = snowCanvas.height;
  flight.append(wall, roomSnow, carrier);
  document.body.append(flight);
  drawSnow();
  document.body.classList.add('is-arriving');
  const removeFlight = () => {
    flight.remove();
    roomSnow = null;
  };
  endArrival = () => {
    removeFlight();
    document.body.classList.remove('is-arriving');
    endArrival = () => {};
  };

  const timing = { duration: 950, easing: 'cubic-bezier(.7, 0, .2, 1)', fill: 'both' };
  const right = flight.clientWidth - tile.right;
  const bottom = flight.clientHeight - tile.bottom;
  const landing = flight.animate({
    clipPath: [
      'inset(0px 0px 0px 0px round 0px)',
      `inset(${tile.top}px ${right}px ${bottom}px ${tile.left}px round ${tileStyle.borderTopLeftRadius})`,
    ],
  }, timing);
  roomSnow.animate({ opacity: [1, 0] }, timing);
  carrier.animate({
    transform: [
      `translate(${from.x}px, ${from.y}px) scale(1)`,
      `translate(${to.x}px, ${to.y}px) scale(${to.scale / from.scale})`,
    ],
  }, timing);
  welcomeLamp.querySelector('.lamp__beams').animate({ opacity: [1, restingGlow] }, timing);
  welcomeLamp.querySelector('.lamp__bulb').animate({ opacity: [1, Math.min(1, restingGlow + .25)] }, timing);

  // It hangs from a cord, so it trails behind sideways movement and then settles.
  light.turn += clamp((tile.left + tile.width / 2 - flight.clientWidth / 2) / 8, -38, 38);

  await landing.finished;
  if (flight.isConnected) {
    sendRing(tile.left + tile.width / 2, tile.top + tile.height / 2);
    play.land();
  }
  removeFlight();
  await wait(600); // The last pieces are still flying in.
  endArrival();
}

enterSiteButton.addEventListener('click', () => {
  play.enter();
  if (prefersStill.matches) {
    showSection(portfolio);
    portfolioTitle.focus();
    return;
  }
  void flyIntoSite();
}, { once: true });

// Each filled box makes the lamp above a little brighter.
function showDigits() {
  codeInputs.forEach((input) => input.classList.toggle('is-filled', input.value !== ''));
  ceilingLamp.style.setProperty('--glow', .3 + codeInputs.filter((input) => input.value).length * .08);
}

controlLightButton.addEventListener('click', () => {
  play.door(true);
  showSection(lightCode);
  showDigits();
  codeInputs[0].focus();
});

function updateLightAgentStatus(working) {
  lightAgentWorking = working;
  lightAgentStatus.classList.toggle('is-working', working);
  lightAgentStatusText.textContent = working ? 'Working' : 'Offline';
  lightControlButtons.forEach((controlButton) => {
    controlButton.toggleAttribute('disabled', !working);
  });
}

async function checkLightAgentStatus() {
  if (!lightAccessCode) return;

  try {
    const response = await fetch(`${WORKER_URL}/light-status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: lightAccessCode }),
      cache: 'no-store',
    });
    if (!response.ok) throw new Error('Status unavailable');
    const result = await response.json();
    updateLightAgentStatus(result.online === true);
  } catch {
    updateLightAgentStatus(false);
  }
}

function startLightAgentStatusChecks() {
  clearInterval(lightAgentStatusInterval);
  void checkLightAgentStatus();
  lightAgentStatusInterval = setInterval(checkLightAgentStatus, 4000);
}

backToPortfolioButton.addEventListener('click', () => {
  play.door(false);
  showSection(portfolio);
  codeMessage.textContent = '';
  controlLightButton.focus();
});

leaveLightControlsButton.addEventListener('click', () => {
  play.door(false);
  clearInterval(lightAgentStatusInterval);
  lightAccessCode = '';
  lightControlMessage.textContent = '';
  lightSnapshotFrame.hidden = true;
  showSection(portfolio);
  controlLightButton.focus();
});

async function verifyLightCode() {
  const code = codeInputs.map((input) => input.value).join('');
  if (!/^\d{6}$/.test(code)) {
    codeMessage.textContent = 'Enter all 6 digits to continue.';
    codeInputs.find((input) => !input.value)?.focus();
    return;
  }

  enterLightCodeButton.disabled = true;
  enterLightCodeButton.textContent = 'Checking…';
  codeMessage.textContent = '';

  try {
    const response = await fetch(`${WORKER_URL}/verify-light-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    if (!response.ok) throw new Error('Verification service unavailable');

    const result = await response.json();
    if (result.valid === true) {
      lightAccessCode = code;
      codeInputs.forEach((input) => { input.value = ''; });
      showDigits();
      showSection(lightControls);
      ceilingLamp.style.setProperty('--glow', .6);
      play.right();
      growCrystal(window.innerWidth / 2, window.innerHeight / 3, 150);
      startLightAgentStatusChecks();
      lightControlsTitle.focus();
    } else {
      codeMessage.textContent = 'That code is not correct. Try again.';
      codeInputs.forEach((input) => { input.value = ''; });
      showDigits();
      play.wrong();
      if (!prefersStill.matches) codeInputs[0].parentElement.animate({ transform: ['none', 'translateX(-12px)', 'translateX(10px)', 'translateX(-6px)', 'none'] }, 380);
      codeInputs[0].focus();
    }
  } catch {
    codeMessage.textContent = 'Could not verify the code. Please try again.';
  } finally {
    enterLightCodeButton.disabled = false;
    enterLightCodeButton.textContent = 'Enter';
  }
}

enterLightCodeButton.addEventListener('click', verifyLightCode);
codeInputs.forEach((input) => {
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') verifyLightCode();
  });
});

async function sendLightCommand(action) {
  if (!lightAccessCode) {
    lightControlMessage.textContent = 'Enter the access code first.';
    return;
  }
  if (!lightAgentWorking) {
    lightControlMessage.textContent = 'The light agent is offline.';
    return;
  }

  lightControlButtons.forEach((controlButton) => { controlButton.disabled = true; });
  lightControlMessage.textContent = `Sending ${action === 'on' ? 'turn on' : 'turn off'} command…`;

  try {
    const response = await fetch(`${WORKER_URL}/light-control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, code: lightAccessCode }),
    });
    const result = await response.json();
    if (!response.ok || result.queued !== true) {
      throw new Error(result.error || 'The command could not be queued.');
    }
    ceilingLamp.style.setProperty('--glow', action === 'on' ? .9 : .08);
    play.lamp(action === 'on');
    lightControlMessage.textContent = 'Command queued. The light agent must be running on your computer.';
  } catch (error) {
    lightControlMessage.textContent = error.message || 'Could not reach the light agent.';
  } finally {
    lightControlButtons.forEach((controlButton) => {
      controlButton.toggleAttribute('disabled', !lightAgentWorking);
    });
  }
}

turnOnLightButton.addEventListener('click', () => sendLightCommand('on'));
turnOffLightButton.addEventListener('click', () => sendLightCommand('off'));

function newSnapshotRequestId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

async function requestLightSnapshot() {
  if (!lightAccessCode) {
    lightControlMessage.textContent = 'Enter the access code first.';
    return;
  }
  if (!lightAgentWorking) {
    lightControlMessage.textContent = 'The light agent is offline.';
    return;
  }

  lightControlButtons.forEach((controlButton) => { controlButton.disabled = true; });
  lightControlMessage.textContent = 'Requesting webcam snapshot…';

  const requestId = newSnapshotRequestId();
  try {
    const response = await fetch(`${WORKER_URL}/light-control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'snapshot', code: lightAccessCode, requestId }),
    });
    const result = await response.json();
    if (!response.ok || result.queued !== true) {
      throw new Error(result.error || 'The snapshot could not be queued.');
    }

    for (let attempt = 0; attempt < 30; attempt += 1) {
      await wait(2000);
      const photoResponse = await fetch(`${WORKER_URL}/light-photo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: lightAccessCode, requestId }),
      });
      const photoResult = await photoResponse.json();
      if (!photoResponse.ok) {
        throw new Error(photoResult.error || 'Could not check snapshot status.');
      }
      if (photoResult.photo?.error) {
        throw new Error(`Snapshot failed: ${photoResult.photo.error}`);
      }
      if (photoResult.photo?.ready) {
        const imageResponse = await fetch(`${WORKER_URL}/light-image`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: lightAccessCode, requestId }),
          cache: 'no-store',
        });
        if (!imageResponse.ok) {
          let imageError = 'Could not load the uploaded image.';
          try {
            const details = await imageResponse.json();
            imageError = details.error || imageError;
          } catch {
            // Keep the fallback message if the Worker returned non-JSON text.
          }
          throw new Error(imageError);
        }
        const imageBlob = await imageResponse.blob();
        if (!imageBlob.type.startsWith('image/')) {
          throw new Error('The Worker response was not image data.');
        }
        if (lightSnapshotObjectUrl) URL.revokeObjectURL(lightSnapshotObjectUrl);
        lightSnapshotObjectUrl = URL.createObjectURL(imageBlob);
        lightSnapshot.src = lightSnapshotObjectUrl;
        lightSnapshotFrame.hidden = false;
        lightControlMessage.textContent = 'Snapshot ready.';
        play.shutter();
        return;
      }
      lightControlMessage.textContent = 'Waiting for the webcam snapshot…';
    }

    throw new Error('The snapshot agent did not respond in time.');
  } catch (error) {
    lightControlMessage.textContent = error.message || 'Could not capture a snapshot.';
  } finally {
    lightControlButtons.forEach((controlButton) => {
      controlButton.toggleAttribute('disabled', !lightAgentWorking);
    });
  }
}

snapshotLightButton.addEventListener('click', requestLightSnapshot);

function fillCode(startIndex, value) {
  const digits = value.replace(/\D/g, '').slice(0, codeInputs.length - startIndex);
  for (let offset = 0; offset < digits.length; offset += 1) {
    codeInputs[startIndex + offset].value = digits[offset];
  }
  const nextIndex = Math.min(startIndex + digits.length, codeInputs.length - 1);
  codeInputs[nextIndex].focus();
  codeInputs[nextIndex].select();
  showDigits();
  if (digits) play.key(nextIndex);
}

codeInputs.forEach((input, index) => {
  input.addEventListener('input', () => {
    const digits = input.value.replace(/\D/g, '');
    if (!digits) {
      input.value = '';
      showDigits();
      play.erase();
      return;
    }
    if (digits.length > 1) {
      fillCode(index, digits);
      return;
    }
    input.value = digits;
    showDigits();
    play.key(index);
    if (index < codeInputs.length - 1) codeInputs[index + 1].focus();
  });

  input.addEventListener('paste', (event) => {
    event.preventDefault();
    fillCode(index, event.clipboardData.getData('text'));
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Backspace' && !input.value && index > 0) {
      codeInputs[index - 1].focus();
    } else if (event.key === 'ArrowLeft' && index > 0) {
      codeInputs[index - 1].focus();
    } else if (event.key === 'ArrowRight' && index < codeInputs.length - 1) {
      codeInputs[index + 1].focus();
    }
  });
});

// Typing the secret word on the main page reveals a hidden link.
const SECRET_WORD = 'larp';
let typedLetters = '';
document.addEventListener('keydown', (event) => {
  if (portfolio.hidden) {
    typedLetters = '';
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.key.length !== 1) return;
  wakeSound();
  const typed = letters.findIndex((letter) => letter.textContent === event.key.toLowerCase());
  if (typed >= 0) bounceLetter(typed);
  typedLetters = (typedLetters + event.key.toLowerCase()).slice(-SECRET_WORD.length);
  if (typedLetters !== SECRET_WORD) return;
  secret.hidden = false;
  play.secret();
});

void sendVisitorData();
