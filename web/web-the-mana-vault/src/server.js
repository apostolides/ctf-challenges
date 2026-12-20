const express = require('express');
const crypto = require('crypto');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/img', express.static(path.join(__dirname, 'img')));

const PORT = process.env.PORT || 3000;
const FLAG = process.env.FLAG || 'HUH2026{r4cE_c0Nd1710N_H74n_k41_perU51_en705_Ulh2?}';

const STARTING_BALANCE = 100;   // cents, i.e. $1.00
const FLAG_PRICE = 10000;       // cents, i.e. $100.00
const REFUND_RACE_DELAY_MS = 40; // artificial latency to open up the refund race window

const CARD_DEFS = [
  { id: 'dracogenius', name: 'Niv-Mizzet, Dracogenius', image: '1b1c4bed-9b6b-42f9-939d-ece0f959a0a3.webp' },
  { id: 'veyran',      name: 'Veyran, Voice of Duality', image: '1cb06c70-7ff2-4c88-9931-1bfe8a3226d9.webp' },
  { id: 'firemind',    name: 'Niv-Mizzet, the Firemind', image: '395465b8-f5ed-4668-9e6a-82257150c52c.webp' },
  { id: 'research',    name: "Firemind's Research",      image: '4bc926b2-1e54-4c62-8b6c-fce4ef013abc.webp' },
  { id: 'counterspell', name: 'Counterspell',             image: '4f616706-ec97-4923-bb1e-11a69fbaa1f8.webp' },
  { id: 'squelcher',   name: 'Hexing Squelcher',          image: '674960ce-ff33-4d5e-a24a-a4582b2e9809.webp' },
  { id: 'visionary',   name: 'Niv-Mizzet, Visionary',     image: '7a69a618-d588-4745-8ede-0ff0a9f356f1.webp' },
  { id: 'parun',       name: 'Niv-Mizzet, Parun',         image: '86c5c337-d25f-4c3e-9762-09ed0c2d36d7.webp' },
  { id: 'geist',       name: 'Geist of Saint Thalia',     image: '9c334530-0880-46b5-a358-9603eee3cecf.webp' },
  { id: 'curiosity',   name: 'Curiosity',                 image: 'c5a0be10-c20f-4ac0-89a5-1770ecf48aad.webp' },
  { id: 'stormkiln',   name: 'Storm-Kiln Artist',         image: 'da7ae8e0-cb6b-4386-8a30-9527d1af9be5.webp' },
  { id: 'archmage',    name: 'Archmage Emeritus',         image: 'dd547601-d650-4a02-a3a4-890bcef03a7c.webp' },
];

// Random listing prices, rolled once when the server boots, 50 to 299 cents.
// The cheapest card is clamped into the 50-99 range so there's always
// something affordable with the $1.00 starting balance.
function rollPrices(defs) {
  const items = defs.map((d) => ({ ...d, price: 50 + Math.floor(Math.random() * 250) }));
  const cheapest = items.reduce((a, b) => (a.price <= b.price ? a : b));
  if (cheapest.price > 99) cheapest.price = 50 + Math.floor(Math.random() * 50);
  return items;
}

const ITEMS = rollPrices(CARD_DEFS);

const PRIZE = {
  name: "Vanquisher's Banner",
  image: '878DC2CEA465750E495954D08AF99D7D4463A0613042C5B3256316E326AE1B2B.webp',
  price: FLAG_PRICE,
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// --- in-memory "NoSQL" collection + a deliberately Mongo-faithful matcher ---
// There is no registration endpoint and this password is never handed out
// anywhere, so the only way into the shop is to make the matcher below
// evaluate an operator object instead of a plain equality check.
const db = {
  users: [
    {
      username: 'guildmaster',
      password: crypto.createHash('sha256').update(crypto.randomBytes(32).toString('hex')).digest('hex'),
      balance: STARTING_BALANCE,
      purchases: new Map(),
    },
  ],
};

const COMPARISON_OPERATORS = new Set(['$eq', '$ne', '$gt', '$gte', '$lt', '$lte', '$in', '$exists', '$regex']);

function matchField(stored, query) {
  if (query !== null && typeof query === 'object' && !Array.isArray(query)) {
    const entries = Object.entries(query);
    // An object with no operators at all (e.g. `{}`) must not vacuously
    // match everything - require at least one real comparison operator.
    if (entries.length === 0) return false;
    return entries.every(([op, val]) => {
      if (!COMPARISON_OPERATORS.has(op)) return false;
      switch (op) {
        case '$eq': return stored === val;
        case '$ne': return stored !== val;
        case '$gt': return stored > val;
        case '$gte': return stored >= val;
        case '$lt': return stored < val;
        case '$lte': return stored <= val;
        case '$in': return Array.isArray(val) && val.includes(stored);
        case '$exists': return (stored !== undefined) === Boolean(val);
        case '$regex': {
          try { return new RegExp(val, query.$options).test(stored); } catch { return false; }
        }
        default: return false;
      }
    });
  }
  return stored === query;
}

// Mirrors a vulnerable `db.users.findOne({ username, password })` call where
// the raw request body is used as the filter instead of a literal string.
function findUser(username, password) {
  return db.users.find((u) => matchField(u.username, username) && matchField(u.password, password));
}

// token -> username
const sessions = new Map();

function readSessionToken(req) {
  const header = req.headers.cookie || '';
  const match = header.match(/(?:^|;\s*)session=([a-f0-9-]+)/i);
  return match ? match[1] : null;
}

function requireAuth(req, res, next) {
  const username = sessions.get(readSessionToken(req));
  const user = username && db.users.find((u) => u.username === username);
  if (!user) return res.status(401).json({ error: 'unauthorized' });
  req.user = user;
  next();
}

app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  if (username === undefined || password === undefined) {
    return res.status(400).json({ error: 'username and password required' });
  }

  const user = findUser(username, password);
  if (!user) return res.status(401).json({ error: 'invalid credentials' });

  const token = crypto.randomUUID();
  sessions.set(token, user.username);
  res.setHeader('Set-Cookie', `session=${token}; HttpOnly; Path=/; SameSite=Lax`);
  res.json({ ok: true, username: user.username });
});

app.post('/api/logout', (req, res) => {
  sessions.delete(readSessionToken(req));
  res.setHeader('Set-Cookie', 'session=; HttpOnly; Path=/; Max-Age=0');
  res.json({ ok: true });
});

function serializeUser(user) {
  return {
    balance: user.balance,
    flagPrice: FLAG_PRICE,
    prize: PRIZE,
    items: ITEMS,
    purchases: Array.from(user.purchases.values()),
  };
}

app.get('/api/state', requireAuth, (req, res) => {
  res.json(serializeUser(req.user));
});

// No `await` between the check and the mutation: Node runs this handler to
// completion in one go, so it can never be interleaved with another request
// for the same user. Balance can never go negative.
app.post('/api/purchase', requireAuth, (req, res) => {
  const user = req.user;
  const item = ITEMS.find((i) => i.id === req.body.itemId);
  if (!item) return res.status(400).json({ error: 'no such item' });

  if (user.balance < item.price) {
    return res.status(400).json({ error: 'insufficient balance' });
  }

  user.balance -= item.price;
  const id = crypto.randomUUID();
  user.purchases.set(id, { id, itemId: item.id, price: item.price, refunded: false });

  res.json({ ok: true, purchaseId: id, balance: user.balance });
});

app.post('/api/refund', requireAuth, async (req, res) => {
  const user = req.user;
  const purchase = user.purchases.get(req.body.purchaseId);
  if (!purchase) return res.status(400).json({ error: 'no such purchase' });
  if (purchase.refunded) return res.status(400).json({ error: 'already refunded' });

  await sleep(REFUND_RACE_DELAY_MS);

  purchase.refunded = true;
  user.balance += purchase.price;

  res.json({ ok: true, balance: user.balance });
});

app.post('/api/buy-flag', requireAuth, (req, res) => {
  const user = req.user;
  if (user.balance < FLAG_PRICE) {
    return res.status(400).json({ error: 'insufficient balance' });
  }
  user.balance -= FLAG_PRICE;
  res.json({ ok: true, flag: FLAG, balance: user.balance });
});

app.listen(PORT, () => {
  console.log(`cozy eshop listening on :${PORT}`);
});
