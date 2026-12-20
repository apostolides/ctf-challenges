const fmt = (cents) => (cents < 0 ? '-$' : '$') + (Math.abs(cents) / 100).toFixed(2);

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 2200);
}

async function api(path, body) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  return res.json();
}

function showLogin() {
  document.getElementById('loginGate').hidden = false;
  document.getElementById('shopApp').hidden = true;
}

function showShop() {
  document.getElementById('loginGate').hidden = true;
  document.getElementById('shopApp').hidden = false;
}

async function refresh() {
  const res = await fetch('/api/state');
  if (res.status === 401) {
    showLogin();
    return;
  }
  showShop();
  render(await res.json());
}

function render(state) {
  const balanceEl = document.getElementById('balance');
  balanceEl.textContent = fmt(state.balance);
  balanceEl.classList.toggle('negative', state.balance < 0);

  document.getElementById('prizeImg').src = `/img/${state.prize.image}`;
  document.getElementById('prizeName').textContent = state.prize.name;
  document.getElementById('prizePrice').textContent = fmt(state.prize.price);
  document.getElementById('buyFlagBtn').disabled = state.balance < state.flagPrice;

  const itemsEl = document.getElementById('items');
  itemsEl.innerHTML = '';
  for (const item of state.items) {
    const card = document.createElement('div');
    card.className = 'item-card';
    const img = document.createElement('img');
    img.className = 'item-art';
    img.src = `/img/${item.image}`;
    img.alt = item.name;
    img.loading = 'lazy';
    const name = document.createElement('div');
    name.className = 'item-name';
    name.textContent = item.name;
    const price = document.createElement('div');
    price.className = 'item-price';
    price.textContent = fmt(item.price);
    const btn = document.createElement('button');
    btn.textContent = 'Buy';
    btn.addEventListener('click', (e) => buy(item.id, e.currentTarget));
    card.append(img, name, price, btn);
    itemsEl.appendChild(card);
  }

  const purchasesEl = document.getElementById('purchases');
  purchasesEl.innerHTML = '';
  if (state.purchases.length === 0) {
    purchasesEl.innerHTML = '<div class="empty">nothing yet — go treat yourself</div>';
  }
  for (const p of state.purchases.slice().reverse()) {
    const item = state.items.find((i) => i.id === p.itemId);
    const row = document.createElement('div');
    row.className = 'purchase-row' + (p.refunded ? ' refunded' : '');

    const img = document.createElement('img');
    img.className = 'purchase-thumb';
    img.src = item ? `/img/${item.image}` : '';
    img.alt = '';

    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = item ? item.name : p.itemId;

    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.textContent = fmt(p.price);

    row.append(img, name, meta);

    if (p.refunded) {
      const refundedTag = document.createElement('span');
      refundedTag.className = 'meta';
      refundedTag.textContent = 'refunded';
      row.appendChild(refundedTag);
    } else {
      const btn = document.createElement('button');
      btn.textContent = 'Refund';
      btn.addEventListener('click', (e) => refund(p.id, e.currentTarget));
      row.appendChild(btn);
    }
    purchasesEl.appendChild(row);
  }
}

async function buy(itemId, btn) {
  if (btn.disabled) return;
  btn.disabled = true;
  const r = await api('/api/purchase', { itemId });
  if (r.error) toast(r.error);
  else toast('bought it!');
  refresh();
}

async function refund(purchaseId, btn) {
  if (btn.disabled) return;
  btn.disabled = true;
  const r = await api('/api/refund', { purchaseId });
  if (r.error) toast(r.error);
  else toast('refunded');
  refresh();
}

document.getElementById('buyFlagBtn').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  if (btn.disabled) return;
  btn.disabled = true;
  const r = await api('/api/buy-flag');
  if (r.error) {
    toast(r.error);
    btn.disabled = false;
    return;
  }
  const box = document.querySelector('.prize-box');
  const div = document.createElement('div');
  div.className = 'flag-reveal';
  div.textContent = r.flag;
  box.appendChild(div);
  refresh();
});

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = document.getElementById('loginUsername').value;
  const password = document.getElementById('loginPassword').value;
  const errorEl = document.getElementById('loginError');
  errorEl.textContent = '';

  const r = await api('/api/login', { username, password });
  if (r.error) {
    errorEl.textContent = r.error;
    return;
  }
  refresh();
});

document.getElementById('logoutBtn').addEventListener('click', async () => {
  await api('/api/logout');
  refresh();
});

refresh();
