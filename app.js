const keyInput = document.querySelector('#adminKey');
const loginStatus = document.querySelector('#loginStatus');
const dashboard = document.querySelector('#dashboard');
const accountsEl = document.querySelector('#accounts');
let adminKey = '';

const labels = {
  empty: 'Not linked', saved: 'Saved (stopped)', connecting: 'Connecting…',
  qr: 'Waiting for QR scan', connected: 'Connected', disconnected: 'Disconnected',
  logged_out: 'Logged out', error: 'Error'
};

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${adminKey}`,
      ...(options.headers || {})
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

function render(data) {
  document.querySelector('#activeCount').textContent = data.active;
  document.querySelector('#activeLimit').textContent = data.maxActive;
  accountsEl.replaceChildren();

  for (const account of data.accounts) {
    const card = document.createElement('article');
    card.className = 'account';
    const title = document.createElement('h2');
    title.textContent = `WhatsApp Account ${String(account.id).padStart(2, '0')}`;
    const status = document.createElement('p');
    status.className = 'status';
    status.textContent = labels[account.status] || account.status;
    card.append(title, status);

    if (account.qr) {
      const img = document.createElement('img');
      img.className = 'qr';
      img.alt = `Account ${account.id} linking QR code`;
      img.src = account.qr;
      card.append(img);
      const hint = document.createElement('p');
      hint.className = 'muted';
      hint.textContent = 'WhatsApp → Linked Devices → Link a Device থেকে স্ক্যান করুন।';
      card.append(hint);
    }
    if (account.lastError) {
      const err = document.createElement('p');
      err.className = 'error';
      err.textContent = account.lastError;
      card.append(err);
    }

    const actions = document.createElement('div');
    actions.className = 'actions';
    const start = document.createElement('button');
    start.textContent = 'Start / QR';
    start.disabled = ['connecting','connected','qr'].includes(account.status);
    start.onclick = () => runAction(`/api/accounts/${account.id}/start`, 'POST');
    const stop = document.createElement('button');
    stop.className = 'secondary';
    stop.textContent = 'Stop';
    stop.disabled = !['connecting','connected','qr'].includes(account.status);
    stop.onclick = () => runAction(`/api/accounts/${account.id}/stop`, 'POST');
    const logout = document.createElement('button');
    logout.className = 'secondary';
    logout.textContent = 'Logout & Clear';
    logout.onclick = () => {
      if (confirm(`Account ${account.id}: saved login data মুছে ফেলবেন?`))
        runAction(`/api/accounts/${account.id}`, 'DELETE');
    };
    actions.append(start, stop, logout);
    card.append(actions);
    accountsEl.append(card);
  }
}

async function refresh() {
  try {
    const data = await api('/api/accounts');
    render(data);
    dashboard.hidden = false;
    loginStatus.textContent = 'Dashboard connected.';
  } catch (err) {
    dashboard.hidden = true;
    loginStatus.textContent = err.message;
  }
}

async function runAction(url, method) {
  try {
    await api(url, { method });
    await refresh();
  } catch (err) {
    alert(err.message);
  }
}

document.querySelector('#saveKey').addEventListener('click', async () => {
  adminKey = keyInput.value.trim();
  if (!adminKey) {
    loginStatus.textContent = 'Admin Key দিন।';
    return;
  }
  await refresh();
});
document.querySelector('#refresh').addEventListener('click', refresh);

// Poll only while the dashboard is open. QR is short-lived; do not cache it.
setInterval(() => {
  if (!dashboard.hidden && adminKey) refresh();
}, 5000);
