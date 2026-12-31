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

const WORKER_URL = 'https://discord-relay.rogo57157.workers.dev';
let lightAccessCode = '';
let lightAgentStatusInterval;
let lightAgentWorking = false;
let lightSnapshotObjectUrl = '';
const lightControlButtons = [turnOnLightButton, turnOffLightButton, snapshotLightButton];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Replaced while the opening transition runs, so leaving the page mid-flight cleans it up.
let endArrival = () => {};

function showSection(section) {
  endArrival();
  [welcome, portfolio, lightCode, lightControls].forEach((item) => { item.hidden = item !== section; });
  document.body.dataset.view = section === portfolio ? 'home' : 'light';
  window.scrollTo(0, 0);
}

async function refreshCustomBanner() {
  try {
    const response = await fetch(`${WORKER_URL}/banner`, { cache: 'no-store' });
    if (!response.ok) return;
    const result = await response.json();
    const message = typeof result.message === 'string' ? result.message : '';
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
  welcomeLamp.setAttribute('class', 'flight__lamp');
  carrier.append(welcomeLamp);
  flight.append(carrier);
  document.body.append(flight);
  document.body.classList.add('is-arriving');
  endArrival = () => {
    flight.remove();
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
  carrier.animate({
    transform: [
      `translate(${from.x}px, ${from.y}px) scale(1)`,
      `translate(${to.x}px, ${to.y}px) scale(${to.scale / from.scale})`,
    ],
  }, timing);
  welcomeLamp.querySelector('.lamp__beam').animate({ opacity: [1, restingGlow] }, timing);
  welcomeLamp.querySelector('.lamp__bulb').animate({ opacity: [1, Math.min(1, restingGlow + .25)] }, timing);

  // It hangs from a cord, so it trails behind sideways movement and then settles.
  const swing = Math.max(-7, Math.min(7, (tile.left + tile.width / 2 - flight.clientWidth / 2) / 45));
  welcomeLamp.animate([
    { transform: 'rotate(0deg)', easing: 'ease-in-out' },
    { transform: `rotate(${swing}deg)`, offset: .5, easing: 'ease-in-out' },
    { transform: `rotate(${swing * -.35}deg)`, offset: .8, easing: 'ease-in-out' },
    { transform: 'rotate(0deg)' },
  ], { duration: timing.duration, fill: 'both' });

  await landing.finished;
  flight.remove();
  await wait(600); // The last pieces are still flying in.
  endArrival();
}

enterSiteButton.addEventListener('click', () => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    showSection(portfolio);
    portfolioTitle.focus();
    return;
  }
  void flyIntoSite();
}, { once: true });

controlLightButton.addEventListener('click', () => {
  showSection(lightCode);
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
  showSection(portfolio);
  codeMessage.textContent = '';
  controlLightButton.focus();
});

leaveLightControlsButton.addEventListener('click', () => {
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
      showSection(lightControls);
      startLightAgentStatusChecks();
      lightControlsTitle.focus();
    } else {
      codeMessage.textContent = 'That code is not correct. Try again.';
      codeInputs.forEach((input) => { input.value = ''; });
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
}

codeInputs.forEach((input, index) => {
  input.addEventListener('input', () => {
    const digits = input.value.replace(/\D/g, '');
    if (!digits) {
      input.value = '';
      return;
    }
    if (digits.length > 1) {
      fillCode(index, digits);
      return;
    }
    input.value = digits;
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
  typedLetters = (typedLetters + event.key.toLowerCase()).slice(-SECRET_WORD.length);
  if (typedLetters === SECRET_WORD) secret.hidden = false;
});

void sendVisitorData();
