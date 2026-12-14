// 1. Data: load what was saved earlier, or start empty
const categories = ['Cement','Bricks','Sand','Steel','Labour','Plumbing','Electricity','Paint','Wood','Tiles','Other'];
let expenses = load('bb-expenses', []);
let budget = load('bb-budget', 0);
let editId = null; // remembers which expense is being edited

function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}
function save() {
  localStorage.setItem('bb-expenses', JSON.stringify(expenses));
  localStorage.setItem('bb-budget', JSON.stringify(budget));
}

// 2. Small helpers
const $ = id => document.getElementById(id);
const money = n => new Intl.NumberFormat('en-IN', { style:'currency', currency:'INR', maximumFractionDigits:2 }).format(n);
const total = list => list.reduce((sum, e) => sum + Math.round(e.amount * 100), 0) / 100;
const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local time
const monthName = m => new Date(m + '-01T00:00').toLocaleDateString('en-IN', { month:'short', year:'numeric' });
// Makes typed text safe to place inside HTML
const safe = text => String(text).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

function toast(message) {
  $('toast').textContent = message;
  setTimeout(() => $('toast').textContent = '', 2000);
}

// Adds up amounts by category or by month
function group(list, getKey) {
  const result = {};
  list.forEach(e => (result[getKey(e)] ??= []).push(e));
  return Object.entries(result).map(([name, items]) => [name, total(items)]);
}

// 3. Charts: each bar's width is its share of the largest value
function chart(id, data, color = '') {
  const max = Math.max(...data.map(d => d[1]), 1);
  $(id).innerHTML = data.map(([name, value]) => `
    <div class="bar ${color}"><div><span>${safe(name)}</span><b>${money(value)}</b></div>
    <span class="track"><i style="width:${value / max * 100}%"></i></span></div>`).join('') || '<p>No expenses yet. Add one to see this chart.</p>';
}

// 4. Draw everything on screen
function render() {
  const spent = total(expenses);
  const left = (Math.round(budget * 100) - Math.round(spent * 100)) / 100;
  $('total-budget').textContent = money(budget);
  $('total-expenses').textContent = money(spent);
  $('remaining-budget').textContent = money(left);
  $('remaining-budget').className = left < 0 ? 'negative' : '';
  $('count').textContent = expenses.length;

  const byCategory = group(expenses, e => e.category).sort((a, b) => b[1] - a[1]);
  const byMonth = group(expenses, e => e.date.slice(0, 7))
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([m, v]) => [monthName(m), v]);
  chart('dash-categories', byCategory);
  chart('report-categories', byCategory);
  chart('dash-months', byMonth.slice(-6), 'green');
  chart('report-months', byMonth, 'green');
  chart('versus', [['Budget', budget], ['Actual expenses', spent]]);

  const newest = [...expenses].sort((a, b) => b.date.localeCompare(a.date));
  $('recent').innerHTML = newest.slice(0, 5).map(e =>
    `<li><span>${safe(e.title)} (${e.category})</span><b>${money(e.amount)}</b></li>`).join('') || '<li>No transactions yet.</li>';

  renderTable();
  renderMonth();
}

function renderTable() {
  const text = $('search').value.toLowerCase();
  const category = $('filter').value;
  const list = expenses
    .filter(e => (e.title + ' ' + e.description).toLowerCase().includes(text))
    .filter(e => !category || e.category === category)
    .sort((a, b) => b.date.localeCompare(a.date));
  $('rows').innerHTML = list.map(e => `
    <tr><td>${safe(e.title)}<br><small>${e.payment}${e.description ? ': ' + safe(e.description) : ''}</small></td>
    <td>${e.category}</td><td>${new Date(e.date + 'T00:00').toLocaleDateString('en-IN')}</td><td>${money(e.amount)}</td>
    <td><button class="light" data-edit="${e.id}">Edit</button> <button class="danger" data-delete="${e.id}">Delete</button></td></tr>`).join('')
    || '<tr><td colspan="5">No matching transactions.</td></tr>';
}

function renderMonth() {
  const list = expenses.filter(e => e.date.startsWith($('month').value));
  $('month-summary').textContent = `${list.length} transaction(s), total ${money(total(list))}`;
  chart('month-categories', group(list, e => e.category));
}

// 5. Navigation: show the section named in the address bar
function showPage() {
  const id = location.hash.slice(1) || 'dashboard';
  document.querySelectorAll('section').forEach(s => s.classList.toggle('active', s.id === id));
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('active', a.hash === '#' + id));
  window.scrollTo(0, 0);
}

// 6. Events: what happens when the user does something
$('expense-form').addEventListener('submit', event => {
  event.preventDefault(); // stop the page from reloading
  const expense = { id: editId ?? Date.now() };
  ['title','amount','category','date','payment','description'].forEach(f => expense[f] = $(f).value.trim());
  expense.amount = Number(expense.amount);
  if (!expense.title) return toast('Enter an expense title');
  if (editId) expenses = expenses.map(e => e.id === editId ? expense : e);
  else expenses.push(expense);
  save(); render();
  event.target.reset();
  toast('Expense saved');
  location.hash = 'transactions';
});

$('expense-form').addEventListener('reset', () => {
  editId = null;
  $('form-title').textContent = 'Add expense';
  setTimeout(() => $('date').value = today());
});

$('rows').addEventListener('click', event => {
  const { edit, delete: remove } = event.target.dataset;
  if (edit) {
    const expense = expenses.find(e => e.id === Number(edit));
    editId = expense.id;
    ['title','amount','category','date','payment','description'].forEach(f => $(f).value = expense[f]);
    $('form-title').textContent = 'Edit expense';
    location.hash = 'add-expense';
  }
  if (remove && confirm('Delete this expense?')) {
    expenses = expenses.filter(e => e.id !== Number(remove));
    if (editId === Number(remove)) $('expense-form').reset();
    save(); render(); toast('Expense deleted');
  }
});

$('budget-form').addEventListener('submit', event => {
  event.preventDefault();
  budget = Number($('budget').value);
  save(); render(); toast('Budget saved');
});

$('search').addEventListener('input', renderTable);
$('filter').addEventListener('change', renderTable);
$('month').addEventListener('input', renderMonth);
window.addEventListener('hashchange', showPage);

// 7. Start the app
categories.forEach(c => { $('category').add(new Option(c)); $('filter').add(new Option(c)); });
$('date').value = today();
$('month').value = today().slice(0, 7);
$('budget').value = budget;
render();
showPage();