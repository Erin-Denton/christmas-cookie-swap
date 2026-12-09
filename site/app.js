const config = window.cookieSwap;
const fields = { ...config, address: window.cookieSwapAddress || 'Location shared by the hosts' };

for (const element of document.querySelectorAll('[data-field]')) {
  element.textContent = fields[element.dataset.field];
}
for (const link of document.querySelectorAll('[data-rsvp]')) {
  link.href = config.formUrl;
}

const isFinal = config.finalQuantity !== null;
const quantity = config.finalQuantity ?? config.preliminaryQuantity;
const quantityText = !isFinal && quantity === 24 ? 'two dozen cookies' : `${quantity} cookies`;
document.querySelector('[data-quantity-inline]').textContent = isFinal ? quantityText : `approximately ${quantityText}`;
const status = document.querySelector('#registry-status');
const retry = document.querySelector('#retry');
const cookies = document.querySelector('#cookies');
const holidayEmojis = ['🎄', '❄️', '☃️', '🎁', '🧣', '🛷', '🔔', '✨'];
const cookieEmojis = new Map();
let lastSuccess = false;
let loading = false;

function renderRegistry(data) {
  const keys = ['attendees', 'varieties', 'compatible'];
  if (!data?.ok || !Array.isArray(data.cookies) ||
      !keys.every(key => Number.isSafeInteger(data[key]) && data[key] >= 0) ||
      !data.cookies.every(cookie => cookie && typeof cookie.name === 'string' &&
        typeof cookie.guest === 'string' && typeof cookie.glutenFree === 'boolean' &&
        typeof cookie.dairyFree === 'boolean')) {
    throw new Error('Invalid registry response');
  }

  for (const key of keys) document.getElementById(key).textContent = data[key];
  if (Number.isFinite(data.compatibleTally)) {
    document.getElementById('compatible').textContent = data.compatibleTally;
  }
  cookies.replaceChildren(...data.cookies.map(cookie => {
    const row = document.createElement('li');
    const name = document.createElement('strong');
    if (!cookieEmojis.has(cookie.name)) {
      cookieEmojis.set(cookie.name, holidayEmojis[Math.floor(Math.random() * holidayEmojis.length)]);
    }
    const decoration = document.createElement('span');
    decoration.setAttribute('aria-hidden', 'true');
    decoration.textContent = cookieEmojis.get(cookie.name);
    name.append(decoration, ' ', cookie.name);
    row.append(name);
    const badges = [
      [cookie.glutenFree, '🚫🌾', 'Gluten-free'],
      [cookie.glutenFreePlanned, '🚫🌾', 'Gluten-free version planned'],
      [cookie.dairyFree, '🚫🥛', 'Dairy-free']
    ];
    for (const [enabled, symbol, label] of badges) {
      if (!enabled) continue;
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.setAttribute('role', 'img');
      badge.setAttribute('aria-label', label);
      badge.title = label;
      badge.textContent = symbol;
      row.append(badge);
    }
    if (cookie.guest) {
      const guest = document.createElement('span');
      guest.textContent = `From ${cookie.guest}`;
      row.append(guest);
    }
    return row;
  }));
  status.textContent = data.cookies.length ? '' : 'The cookie tray is empty for now. Be the first to register a cookie!';
}

async function refreshRegistry() {
  if (loading) return;
  if (location.protocol === 'file:') {
    status.textContent = 'The live registry will be available after the organizers connect it.';
    return;
  }
  loading = true;
  if (!lastSuccess) status.textContent = 'The live registry is loading…';
  try {
    const response = await fetch(config.registryUrl, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error('Registry unavailable');
    renderRegistry(await response.json());
    lastSuccess = true;
    retry.hidden = true;
  } catch {
    status.textContent = lastSuccess
      ? 'The registry couldn’t refresh. Showing the last loaded registrations.'
      : 'The live registry is temporarily unavailable. You can still RSVP using the form.';
    retry.hidden = false;
  } finally {
    loading = false;
  }
}

retry.addEventListener('click', refreshRegistry);
refreshRegistry();
if (location.protocol !== 'file:') {
  setInterval(() => {
    if (!document.hidden) refreshRegistry();
  }, config.refreshMs);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshRegistry();
  });
}
