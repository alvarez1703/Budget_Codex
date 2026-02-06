const STORAGE_KEY = "weekly-budget-dashboard-v1";
const currencyFormatter = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

const state = loadState();

const budgetInput = document.getElementById("budgetInput");
const spentAmount = document.getElementById("spentAmount");
const remainingAmount = document.getElementById("remainingAmount");
const remainingPercent = document.getElementById("remainingPercent");
const progressFill = document.getElementById("progressFill");
const alertEl = document.getElementById("alert");
const periodEl = document.getElementById("period");
const nowEl = document.getElementById("now");
const listMeta = document.getElementById("listMeta");
const expenseList = document.getElementById("expenseList");
const expenseForm = document.getElementById("expenseForm");
const merchantInput = document.getElementById("merchantInput");
const amountInput = document.getElementById("amountInput");
const categoryInput = document.getElementById("categoryInput");
const datetimeInput = document.getElementById("datetimeInput");
const expenseTemplate = document.getElementById("expenseTemplate");

budgetInput.value = Number.isFinite(state.weeklyBudget)
  ? state.weeklyBudget.toFixed(2)
  : "";
setDefaultDateTime();

budgetInput.addEventListener("input", () => {
  const value = parseAmount(budgetInput.value);
  state.weeklyBudget = value;
  saveState();
  render();
});

expenseForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const merchant = merchantInput.value.trim();
  const amount = parseAmount(amountInput.value);
  const category = categoryInput.value.trim();
  const dateValue = datetimeInput.value;
  if (!merchant || !amount || !dateValue) return;

  const expense = {
    id: createId(),
    merchant,
    amount,
    category,
    datetime: new Date(dateValue).toISOString(),
  };

  state.expenses.push(expense);
  saveState();

  expenseForm.reset();
  setDefaultDateTime();
  render();
});

function render() {
  renderNow();
  renderSummary();
  renderExpenses();
}

function renderNow() {
  const now = new Date();
  nowEl.textContent = now.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function renderSummary() {
  const now = new Date();
  const { start, end, id } = getWeekBounds(now);
  const weekExpenses = getExpensesForRange(start, end);
  const spent = sumExpenses(weekExpenses);
  const budget = Number(state.weeklyBudget) || 0;
  const remaining = Math.max(0, budget - spent);
  const remainingPct = budget > 0 ? (remaining / budget) * 100 : 0;

  spentAmount.textContent = formatCurrency(spent);
  remainingAmount.textContent = formatCurrency(remaining);
  remainingPercent.textContent = budget > 0 ? `${Math.round(remainingPct)}%` : "0%";
  progressFill.style.width = budget > 0 ? `${Math.min(100, (spent / budget) * 100)}%` : "0%";

  const periodText = `${formatDate(start)} - ${formatDate(end)}`;
  periodEl.textContent = `Current pay period: ${periodText}`;

  updateAlert(budget, remainingPct, id);

  const weekCount = weekExpenses.length;
  listMeta.textContent = `This week: ${weekCount} purchase${weekCount === 1 ? "" : "s"} | All time: ${state.expenses.length}`;
}

function renderExpenses() {
  expenseList.innerHTML = "";
  const sorted = [...state.expenses].sort((a, b) => new Date(b.datetime) - new Date(a.datetime));

  sorted.forEach((expense) => {
    const node = expenseTemplate.content.firstElementChild.cloneNode(true);
    node.dataset.id = expense.id;

    const title = node.querySelector(".expense-title");
    const meta = node.querySelector(".expense-meta");
    const amount = node.querySelector(".expense-amount");
    const editButton = node.querySelector(".edit");
    const deleteButton = node.querySelector(".delete");
    const editForm = node.querySelector(".edit-form");
    const cancelButton = node.querySelector(".cancel");

    title.textContent = expense.merchant || "Unknown";
    meta.textContent = `${expense.category || "Uncategorized"} | ${formatDateTime(expense.datetime)}`;
    amount.textContent = formatCurrency(expense.amount);

    const merchantField = editForm.querySelector("input[name='merchant']");
    const amountField = editForm.querySelector("input[name='amount']");
    const categoryField = editForm.querySelector("input[name='category']");
    const datetimeField = editForm.querySelector("input[name='datetime']");

    merchantField.value = expense.merchant;
    amountField.value = expense.amount.toFixed(2);
    categoryField.value = expense.category;
    datetimeField.value = toLocalInputValue(new Date(expense.datetime));

    editButton.addEventListener("click", () => {
      editForm.classList.toggle("hidden");
    });

    cancelButton.addEventListener("click", () => {
      editForm.classList.add("hidden");
    });

    deleteButton.addEventListener("click", () => {
      const confirmed = window.confirm("Delete this purchase?");
      if (!confirmed) return;
      state.expenses = state.expenses.filter((item) => item.id !== expense.id);
      saveState();
      render();
    });

    editForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const updatedMerchant = merchantField.value.trim();
      const updatedAmount = parseAmount(amountField.value);
      const updatedCategory = categoryField.value.trim();
      const updatedDate = datetimeField.value;
      if (!updatedMerchant || !updatedAmount || !updatedDate) return;

      const index = state.expenses.findIndex((item) => item.id === expense.id);
      if (index === -1) return;

      state.expenses[index] = {
        ...state.expenses[index],
        merchant: updatedMerchant,
        amount: updatedAmount,
        category: updatedCategory,
        datetime: new Date(updatedDate).toISOString(),
      };

      saveState();
      render();
    });

    expenseList.appendChild(node);
  });
}

function updateAlert(budget, remainingPct, weekId) {
  if (!state.alert) state.alert = { weekId: "", level: "" };

  if (state.alert.weekId !== weekId) {
    state.alert.weekId = weekId;
    state.alert.level = "";
    saveState();
  }

  alertEl.classList.add("hidden");
  alertEl.classList.remove("warning", "critical");

  if (!budget) return;

  if (remainingPct <= 10) {
    alertEl.textContent = "Critical: 10% of your weekly budget remains.";
    alertEl.classList.add("critical");
    alertEl.classList.remove("hidden");
    if (state.alert.level !== "10") {
      state.alert.level = "10";
      saveState();
    }
    return;
  }

  if (remainingPct <= 20) {
    alertEl.textContent = "Heads up: 20% of your weekly budget remains.";
    alertEl.classList.add("warning");
    alertEl.classList.remove("hidden");
    if (state.alert.level !== "20") {
      state.alert.level = "20";
      saveState();
    }
    return;
  }

  if (state.alert.level) {
    state.alert.level = "";
    saveState();
  }
}

function loadState() {
  const fallback = {
    weeklyBudget: 0,
    expenses: [],
    alert: { weekId: "", level: "" },
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      ...fallback,
      ...parsed,
      alert: { ...fallback.alert, ...(parsed.alert || {}) },
    };
  } catch (error) {
    return fallback;
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function createId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function parseAmount(value) {
  const parsed = Number.parseFloat(value);
  if (Number.isNaN(parsed)) return 0;
  return Math.max(0, parsed);
}

function formatCurrency(value) {
  return currencyFormatter.format(value || 0);
}

function formatDate(date) {
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatDateTime(iso) {
  const date = new Date(iso);
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getWeekStart(date = new Date()) {
  const d = new Date(date);
  const day = d.getDay();
  const daysSinceFriday = (day - 5 + 7) % 7;
  d.setDate(d.getDate() - daysSinceFriday);
  d.setHours(0, 0, 0, 0);
  return d;
}

function getWeekEnd(start) {
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  return end;
}

function getWeekId(start) {
  return toLocalDateKey(start);
}

function getWeekBounds(date) {
  const start = getWeekStart(date);
  const end = getWeekEnd(start);
  return { start, end, id: getWeekId(start) };
}

function getExpensesForRange(start, end) {
  return state.expenses.filter((expense) => {
    const date = new Date(expense.datetime);
    return date >= start && date <= end;
  });
}

function sumExpenses(expenses) {
  return expenses.reduce((total, expense) => total + Number(expense.amount || 0), 0);
}

function toLocalInputValue(date) {
  const pad = (value) => String(value).padStart(2, "0");
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function toLocalDateKey(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function setDefaultDateTime() {
  datetimeInput.value = toLocalInputValue(new Date());
}

render();
setInterval(render, 60000);
