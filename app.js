const express = require('express');
const path = require('path');
const session = require('express-session');

const app = express();

/* =========================
   VIEW ENGINE
========================= */

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'task1'));

/* =========================
   MIDDLEWARE
========================= */

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(session({
  secret: 'expense-secret',
  resave: false,
  saveUninitialized: true
}));

/* =========================
   IN-MEMORY STORAGE
========================= */

let users = [];
let transactions = [];

let accounts = {
  cash: 0,
  bank: 0,
  upi: 0,
  credit: 0,
  debit: 0
};

/* budgets: { id, user, category, amount, period } */
let budgets = [];

/* scheduledTransactions: { id, user, title, amount, category, type, frequency, startDate, endDate, lastGeneratedDate, status: 'active'|'paused' } */
let scheduledTransactions = [];

/* reminders: { id, user, title, amount, category, dueDate, frequency } */
let reminders = [];

/* =========================
   TOP SPENDING CATEGORIES
========================= */

app.get('/top-categories', isAuthenticated, (req, res) => {
  const userTx = getUserTransactions(req);
  const categoryTotals = {};

  userTx.forEach(t => {
    if (t.type === 'expense') {
      categoryTotals[t.category] = (categoryTotals[t.category] || 0) + Number(t.amount);
    }
  });

  const sortedCategories = Object.entries(categoryTotals)
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);

  res.render('top-categories', {
    user: req.session.user,
    topCategories: sortedCategories
  });
});

/* =========================
   REMINDERS & ALERTS
========================= */

app.get('/reminders', isAuthenticated, (req, res) => {
  const email = req.session.user.email;
  const userTx = getUserTransactions(req);
  const userBudgets = budgets.filter(b => b.user === email);

  const alerts = [];

  // 1. Budget Alerts
  userBudgets.forEach(b => {
    const spent = userTx
      .filter(t => t.category === b.category && t.type === 'expense')
      .reduce((sum, t) => sum + Number(t.amount), 0);

    const usagePercent = (spent / b.amount) * 100;

    if (usagePercent >= 100) {
      alerts.push({ type: 'danger', message: `Budget for ${b.category} exceeded! (₹${spent} / ₹${b.amount})` });
    } else if (usagePercent >= 70) {
      alerts.push({ type: 'warning', message: `Budget for ${b.category} is ${Math.round(usagePercent)}% used.` });
    }
  });

  // 2. Bill Reminders
  const userReminders = reminders.filter(r => r.user === email);
  const now = new Date();

  userReminders.forEach(r => {
    const dueDate = new Date(r.dueDate);
    const diffDays = Math.ceil((dueDate - now) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) {
      alerts.push({ type: 'info', message: `Reminder: ${r.title} is due today!` });
    } else if (diffDays > 0 && diffDays <= 3) {
      alerts.push({ type: 'info', message: `Reminder: ${r.title} is due in ${diffDays} days.` });
    }
  });

  res.render('reminders', {
    user: req.session.user,
    alerts,
    reminders: userReminders
  });
});

app.post('/add-reminder', isAuthenticated, (req, res) => {
  const { title, amount, category, dueDate, frequency } = req.body;

  reminders.push({
    id: Date.now(),
    user: req.session.user.email,
    title,
    amount: Number(amount),
    category,
    dueDate,
    frequency
  });

  res.redirect('/reminders');
});

app.post('/delete-reminder/:id', isAuthenticated, (req, res) => {
  reminders = reminders.filter(r => !(r.id == req.params.id && r.user === req.session.user.email));
  res.json({ success: true });
});

/* =========================
   SCHEDULED TRANSACTION LOGIC
========================= */

function processScheduledTransactions(userEmail) {
  const now = new Date();
  const todayStr = now.toISOString().split('T')[0];

  scheduledTransactions.forEach(st => {
    if (st.user !== userEmail || st.status !== 'active') return;

    if (!st.lastGeneratedDate) {
      const start = new Date(st.startDate);
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);

      // If the start date is more than a day in the past, skip the old ones
      if (start < yesterday) {
        st.lastGeneratedDate = yesterday.toISOString().split('T')[0];
      }
    }

    let nextDate = st.lastGeneratedDate ? new Date(st.lastGeneratedDate) : new Date(st.startDate);

    // Calculate the next due date based on frequency
    if (st.lastGeneratedDate) {
      if (st.frequency === 'daily') nextDate.setDate(nextDate.getDate() + 1);
      else if (st.frequency === 'weekly') nextDate.setDate(nextDate.getDate() + 7);
      else if (st.frequency === 'monthly') nextDate.setMonth(nextDate.getMonth() + 1);
    }

    const nextDateStr = nextDate.toISOString().split('T')[0];

    // Stop if next transaction date is in the future
    if (nextDateStr > todayStr) return;

    // Stop if end date passed
    if (st.endDate && nextDateStr > st.endDate) return;

    // Check if we already generated for this specific date string to avoid duplicates on refresh
    const alreadyExists = transactions.find(t =>
      t.user === st.user &&
      t.date === nextDateStr &&
      t.note === `Auto-generated from schedule: ${st.title}`
    );

    if (alreadyExists) {
      // If it already exists, just update the pointer so we move to the next day on next load
      st.lastGeneratedDate = nextDateStr;
      return;
    }

    // Create the transaction
    const newTx = {
      id: Date.now() + Math.random(),
      user: st.user,
      type: st.type,
      date: nextDateStr,
      time: "09:00",
      amount: Number(st.amount),
      category: st.category,
      payment: 'Cash', // Default
      note: `Auto-generated from schedule: ${st.title}`
    };

    transactions.push(newTx);

    // Update account balance (default to cash for auto-tx)
    if (st.type === 'expense') accounts['cash'] -= Number(st.amount);
    else accounts['cash'] += Number(st.amount);

    st.lastGeneratedDate = nextDateStr;
  });
}

/* =========================
   AUTH MIDDLEWARE
========================= */

function isAuthenticated(req, res, next) {
  if (req.session.user) next();
  else res.redirect('/login');
}

/* =========================
   HELPER FUNCTION
========================= */

function getUserTransactions(req) {
  if (!req.session.user) return [];
  return transactions.filter(t => t.user === req.session.user.email);
}

/* =========================
   THEME (DARK / LIGHT)
========================= */

/* save theme */

app.post('/set-theme', (req, res) => {

  const { theme } = req.body;

  req.session.theme = theme;

  res.json({ success: true });

});

/* =========================
   DASHBOARD
========================= */

app.get('/', (req, res) => {
  if (req.session.user) {
    processScheduledTransactions(req.session.user.email);
  }

  res.render('dashboard', {
    transactions: getUserTransactions(req),
    user: req.session.user,
    theme: req.session.theme || "light"
  });

});

/* =========================
   SCHEDULED TRANSACTIONS ROUTES
========================= */

app.get('/scheduled', isAuthenticated, (req, res) => {
  const userSchedules = scheduledTransactions.filter(st => st.user === req.session.user.email);
  res.render('scheduled-list', {
    user: req.session.user,
    schedules: userSchedules
  });
});

app.get('/add-scheduled', isAuthenticated, (req, res) => {
  res.render('add-scheduled', {
    user: req.session.user,
    schedule: null
  });
});

app.post('/add-scheduled', isAuthenticated, (req, res) => {
  const { title, amount, category, type, frequency, startDate, endDate } = req.body;

  scheduledTransactions.push({
    id: Date.now(),
    user: req.session.user.email,
    title,
    amount: Number(amount),
    category,
    type,
    frequency,
    startDate,
    endDate: endDate || null,
    lastGeneratedDate: null,
    status: 'active'
  });

  res.redirect('/scheduled');
});

app.get('/edit-scheduled/:id', isAuthenticated, (req, res) => {
  const schedule = scheduledTransactions.find(st => st.id == req.params.id && st.user === req.session.user.email);
  if (!schedule) return res.redirect('/scheduled');
  res.render('add-scheduled', {
    user: req.session.user,
    schedule
  });
});

app.post('/update-scheduled/:id', isAuthenticated, (req, res) => {
  const st = scheduledTransactions.find(st => st.id == req.params.id && st.user === req.session.user.email);
  if (!st) return res.redirect('/scheduled');

  const { title, amount, category, type, frequency, startDate, endDate } = req.body;
  st.title = title;
  st.amount = Number(amount);
  st.category = category;
  st.type = type;
  st.frequency = frequency;
  st.startDate = startDate;
  st.endDate = endDate || null;

  res.redirect('/scheduled');
});

app.post('/toggle-scheduled/:id', isAuthenticated, (req, res) => {
  const st = scheduledTransactions.find(st => st.id == req.params.id && st.user === req.session.user.email);
  if (st) {
    st.status = st.status === 'active' ? 'paused' : 'active';
  }
  res.json({ success: true, status: st.status });
});

app.post('/delete-scheduled/:id', isAuthenticated, (req, res) => {
  scheduledTransactions = scheduledTransactions.filter(st => !(st.id == req.params.id && st.user === req.session.user.email));
  res.json({ success: true });
});

/* =========================
   AUTH ROUTES
========================= */

app.get('/signup', (req, res) => {
  res.render('signup', { error: null });
});

app.post('/signup', (req, res) => {
  const { username, email, password, confirmPassword } = req.body;

  if (password !== confirmPassword)
    return res.render('signup', { error: "Passwords do not match" });

  if (users.find(u => u.email === email))
    return res.render('signup', { error: "Email already registered" });

  users.push({ username, email, password });
  res.redirect('/login');
});

app.get('/login', (req, res) => {
  res.render('login', { error: null });
});

app.post('/login', (req, res) => {
  const { email, password } = req.body;

  const user = users.find(
    u => u.email === email && u.password === password
  );

  if (!user)
    return res.render('login', { error: "Invalid email or password" });

  req.session.user = user;
  res.redirect('/');
});

app.get('/logout', (req, res) => {

  req.session.destroy(() => {
    res.redirect('/login');
  });

});

/* =========================
   ADD TRANSACTION
========================= */

app.get('/add-transaction', isAuthenticated, (req, res) => {

  res.render('add-transaction', {
    user: req.session.user
  });

});

app.post('/add-transaction', isAuthenticated, (req, res) => {

  const { type, date, time, amount, category, payment, note } = req.body;

  transactions.push({
    id: Date.now(),
    user: req.session.user.email,
    type,
    date,
    time,
    amount: Number(amount),
    category: (category || '').trim(),
    payment,
    note
  });

  const amt = Number(amount) || 0;

  function paymentKey(label) {

    if (!label) return null;

    const l = label.toLowerCase();

    if (l.includes('cash')) return 'cash';
    if (l.includes('bank')) return 'bank';
    if (l.includes('upi')) return 'upi';
    if (l.includes('credit')) return 'credit';
    if (l.includes('debit')) return 'debit';

    return null;

  }

  const key = paymentKey(payment);

  if (key && accounts[key] !== undefined) {

    if (type === 'expense')
      accounts[key] -= amt;

    if (type === 'income')
      accounts[key] += amt;

  }

  res.redirect('/');

});

/* =========================
   EDIT TRANSACTION
========================= */

app.get('/edit-transaction/:id', isAuthenticated, (req, res) => {

  const transaction = transactions.find(
    t => t.id == req.params.id
  );

  if (!transaction) return res.redirect('/');

  res.render('add-transaction', {
    transaction,
    user: req.session.user
  });

});

app.post('/update-transaction/:id', isAuthenticated, (req, res) => {

  const transaction = transactions.find(
    t => t.id == req.params.id
  );

  if (!transaction) return res.redirect('/');

  const { type, date, time, amount, category, payment, note } = req.body;

  transaction.type = type;
  transaction.date = date;
  transaction.time = time;
  transaction.amount = Number(amount);
  transaction.category = (category || '').trim();
  transaction.payment = payment;
  transaction.note = note;

  res.redirect('/');

});

/* =========================
   TRANSACTION HISTORY
========================= */

app.get('/transactions', isAuthenticated, (req, res) => {

  res.render('transactions', {
    transactions: getUserTransactions(req),
    user: req.session.user
  });

});

/* =========================
   DAY FILTER
========================= */

app.get('/day/:date', isAuthenticated, (req, res) => {

  const date = req.params.date;

  const filtered = transactions.filter(t =>
    t.user === req.session.user.email &&
    t.date === date
  );

  res.render('transactions', {
    transactions: filtered,
    user: req.session.user
  });

});

/* =========================
   ANALYSIS
========================= */

app.get('/analysis', isAuthenticated, (req, res) => {

  res.render('analysis', {
    user: req.session.user
  });

});

/* =========================
   API — TRANSACTIONS JSON
   Used by the analysis page
   to fetch data via fetch()
========================= */

app.get('/api/transactions', isAuthenticated, (req, res) => {

  res.json({
    transactions: getUserTransactions(req)
  });

});

/* =========================
   BUDGET CENTER PAGE
========================= */

app.get('/budgets', isAuthenticated, (req, res) => {
  res.render('budgets', { user: req.session.user });
});

/* GET budgets + transactions for logged-in user */
app.get('/api/budgets', isAuthenticated, (req, res) => {
  var email = req.session.user.email;
  res.json({
    budgets: budgets.filter(b => b.user === email),
    transactions: getUserTransactions(req)
  });
});

/* POST — create or update a category budget */
app.post('/api/budgets', isAuthenticated, (req, res) => {
  var email = req.session.user.email;
  var category = req.body.category;
  var amount = req.body.amount;
  var period = req.body.period || 'monthly';

  if (!category || !amount) {
    return res.status(400).json({ error: 'category and amount required' });
  }

  var existing = budgets.find(b => b.user === email && b.category === category);
  if (existing) {
    existing.amount = Number(amount);
    existing.period = period;
    return res.json({ success: true, budget: existing });
  }

  var budget = {
    id: Date.now(),
    user: email,
    category: category,
    amount: Number(amount),
    period: period
  };
  budgets.push(budget);
  res.json({ success: true, budget: budget });
});

/* DELETE — remove a budget by id */
app.delete('/api/budgets/:id', isAuthenticated, (req, res) => {
  var email = req.session.user.email;
  var id = Number(req.params.id);
  budgets = budgets.filter(b => !(b.id === id && b.user === email));
  res.json({ success: true });
});

/* =========================
   ACCOUNTS
========================= */

app.get('/accounts', isAuthenticated, (req, res) => {

  const availableBalance =
    Object.values(accounts).reduce((a, b) => a + b, 0);

  res.render('accounts', {
    transactions: getUserTransactions(req),
    user: req.session.user,
    accounts,
    availableBalance
  });

});

/* =========================
   MORE PAGE
========================= */

app.get('/more', isAuthenticated, (req, res) => {

  res.render('settings', {
    transactions: getUserTransactions(req),
    user: req.session.user
  });

});

/* =========================
   SETTINGS PAGE
========================= */

app.get('/settings', isAuthenticated, (req, res) => {

  res.render('settings', {
    transactions: getUserTransactions(req),
    user: req.session.user
  });

});

/* =========================
   DELETE ALL TRANSACTIONS
========================= */

app.get('/delete-all', isAuthenticated, (req, res) => {

  transactions = [];

  accounts = {
    cash: 0,
    bank: 0,
    upi: 0,
    credit: 0,
    debit: 0
  };

  res.json({ success: true });

});
/* =========================
   FEEDBACK ROUTE
========================= */

/* =========================
   FEEDBACK ROUTE
========================= */

app.post('/feedback', isAuthenticated, (req, res) => {

  const { name, email, type, message } = req.body;

  console.log("Feedback received:");
  console.log(name, email, type, message);

  res.redirect('/more');

});

/* =========================
   REPORT
========================= */

app.get('/report', isAuthenticated, (req, res) => {
  const userTx = getUserTransactions(req);

  let totalIncome = 0;
  let totalExpense = 0;

  userTx.forEach(t => {
    if (t.type === 'income') totalIncome += Number(t.amount);
    if (t.type === 'expense') totalExpense += Number(t.amount);
  });

  res.render('report', {
    user: req.session.user,
    transactions: userTx,
    summary: {
      income: totalIncome,
      expense: totalExpense,
      profit: totalIncome - totalExpense
    },
    date: new Date().toLocaleDateString('en-GB')
  });
});

app.get('/frequency', isAuthenticated, (req, res) => {
  res.render('frequency', {
    user: req.session.user
  });
});

/* =========================
   SERVER
========================= */

const PORT = 3000;

app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
});