"use strict";

/* ═══════════════ Константы ═══════════════ */

const STORAGE_KEY = "cloude-finance-v1";

const LIGHT = !window.matchMedia("(prefers-color-scheme: dark)").matches;

// Категориальная палитра (light / dark), фиксированный порядок
const PALETTE = LIGHT
  ? ["#2a78d6", "#1baf7a", "#eda100", "#008300", "#4a3aa7", "#e34948", "#e87ba4", "#eb6834"]
  : ["#3987e5", "#199e70", "#c98500", "#008300", "#9085e9", "#e66767", "#d55181", "#d95926"];

const INCOME_COLOR = LIGHT ? "#1baf7a" : "#199e70";
const EXPENSE_COLOR = LIGHT ? "#e34948" : "#e66767";

const MONTHS_RU = ["январь", "февраль", "март", "апрель", "май", "июнь",
  "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
const MONTHS_RU_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня",
  "июля", "августа", "сентября", "октября", "ноября", "декабря"];

const DEFAULT_CATEGORIES = [
  { name: "Продукты", type: "expense", icon: "🛒", color: PALETTE[0] },
  { name: "Кафе и рестораны", type: "expense", icon: "🍽️", color: PALETTE[7] },
  { name: "Транспорт", type: "expense", icon: "🚌", color: PALETTE[1] },
  { name: "Жильё и коммуналка", type: "expense", icon: "🏠", color: PALETTE[4] },
  { name: "Здоровье", type: "expense", icon: "💊", color: PALETTE[5] },
  { name: "Одежда", type: "expense", icon: "👕", color: PALETTE[6] },
  { name: "Развлечения", type: "expense", icon: "🎬", color: PALETTE[2] },
  { name: "Связь и интернет", type: "expense", icon: "📱", color: PALETTE[3] },
  { name: "Образование", type: "expense", icon: "📚", color: PALETTE[0] },
  { name: "Подарки", type: "expense", icon: "🎁", color: PALETTE[6] },
  { name: "Прочее", type: "expense", icon: "📦", color: PALETTE[3] },
  { name: "Зарплата", type: "income", icon: "💼", color: PALETTE[1] },
  { name: "Аванс", type: "income", icon: "💵", color: PALETTE[0] },
  { name: "Фриланс / подработка", type: "income", icon: "💻", color: PALETTE[4] },
  { name: "Подарок", type: "income", icon: "🎁", color: PALETTE[6] },
  { name: "Проценты и кэшбэк", type: "income", icon: "🏦", color: PALETTE[2] },
  { name: "Прочий доход", type: "income", icon: "➕", color: PALETTE[3] },
];

/* ═══════════════ Состояние ═══════════════ */

let state = loadState();

// Текущее UI-состояние (не сохраняется)
const ui = {
  view: "dashboard",
  dashMonth: monthKey(new Date()),
  catType: "expense",
  editTxId: null,
  txType: "expense",
  editDebtId: null,
  debtDir: "i_owe",
  paymentDebtId: null,
  editCatId: null,
  catColor: PALETTE[0],
  expandedDebts: new Set(),
};

function uid() {
  return crypto.randomUUID ? crypto.randomUUID() : "id-" + Date.now() + "-" + Math.random().toString(36).slice(2);
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (data && Array.isArray(data.transactions) && Array.isArray(data.categories)) {
        data.debts = data.debts || [];
        data.settings = data.settings || { currency: "₽" };
        return data;
      }
    }
  } catch (e) { /* повреждённые данные — начинаем заново */ }
  return {
    version: 1,
    settings: { currency: "₽" },
    categories: DEFAULT_CATEGORIES.map(c => ({ id: uid(), ...c })),
    transactions: [],
    debts: [],
  };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/* ═══════════════ Помощники ═══════════════ */

const $ = sel => document.querySelector(sel);
const $$ = sel => [...document.querySelectorAll(sel)];

const numFmt = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

function fmtMoney(n, sign) {
  const s = numFmt.format(Math.abs(n)) + " " + state.settings.currency;
  if (sign && n > 0) return "+" + s;
  if (n < 0) return "−" + s;
  return s;
}

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function todayISO() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function monthKey(d) {
  if (typeof d === "string") return d.slice(0, 7);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}

function monthLabel(key) {
  const [y, m] = key.split("-").map(Number);
  return MONTHS_RU[m - 1] + " " + y;
}

function shiftMonth(key, delta) {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return monthKey(d);
}

function fmtDateHuman(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const today = todayISO();
  if (iso === today) return "Сегодня";
  const yest = new Date();
  yest.setDate(yest.getDate() - 1);
  if (iso === monthKey(yest) + "-" + String(yest.getDate()).padStart(2, "0")) return "Вчера";
  const cur = new Date().getFullYear();
  return d + " " + MONTHS_RU_GEN[m - 1] + (y !== cur ? " " + y : "");
}

function catById(id) {
  return state.categories.find(c => c.id === id);
}

function allTags() {
  const map = new Map();
  for (const t of state.transactions)
    for (const tag of (t.tags || []))
      map.set(tag, (map.get(tag) || 0) + 1);
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

function debtPaid(d) {
  return (d.payments || []).reduce((s, p) => s + p.amount, 0);
}
function debtRemaining(d) {
  return Math.max(0, d.amount - debtPaid(d));
}

/* ═══════════════ Навигация ═══════════════ */

function switchView(view) {
  ui.view = view;
  $$(".tab").forEach(t => t.classList.toggle("active", t.dataset.view === view));
  $$(".view").forEach(v => v.classList.toggle("active", v.id === "view-" + view));
  render();
}

$("#main-tabs").addEventListener("click", e => {
  const tab = e.target.closest(".tab");
  if (tab) switchView(tab.dataset.view);
});

/* ═══════════════ Рендер ═══════════════ */

function render() {
  renderHeader();
  if (ui.view === "dashboard") renderDashboard();
  if (ui.view === "operations") renderOperations();
  if (ui.view === "debts") renderDebts();
  if (ui.view === "categories") renderCategories();
  if (ui.view === "settings") renderSettings();
}

function renderHeader() {
  let bal = 0;
  for (const t of state.transactions) bal += t.type === "income" ? t.amount : -t.amount;
  const el = $("#header-balance");
  el.textContent = fmtMoney(bal);
  el.style.color = bal < 0 ? "var(--expense)" : "";
}

/* ─────── Обзор ─────── */

function renderDashboard() {
  $("#month-label").textContent = monthLabel(ui.dashMonth);

  const txs = state.transactions.filter(t => monthKey(t.date) === ui.dashMonth);
  const income = txs.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const expense = txs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0);
  const net = income - expense;

  const iOwe = state.debts.filter(d => d.direction === "i_owe" && !d.closed).reduce((s, d) => s + debtRemaining(d), 0);
  const owedMe = state.debts.filter(d => d.direction === "owed_me" && !d.closed).reduce((s, d) => s + debtRemaining(d), 0);

  $("#stat-grid").innerHTML = `
    <div class="stat-tile"><div class="stat-label">Доходы</div>
      <div class="stat-value pos">${fmtMoney(income)}</div></div>
    <div class="stat-tile"><div class="stat-label">Расходы</div>
      <div class="stat-value">${fmtMoney(expense)}</div></div>
    <div class="stat-tile"><div class="stat-label">Итог месяца</div>
      <div class="stat-value ${net > 0 ? "pos" : net < 0 ? "neg" : ""}">${fmtMoney(net, true)}</div></div>
    <div class="stat-tile"><div class="stat-label">Долги (я должен / мне)</div>
      <div class="stat-value" style="font-size:15px">${fmtMoney(iOwe)} / ${fmtMoney(owedMe)}</div></div>`;

  renderDonut(txs.filter(t => t.type === "expense"));
  renderBars();
  renderRecent();
}

function renderDonut(expenseTxs) {
  const wrap = $("#donut-chart");
  if (!expenseTxs.length) {
    wrap.innerHTML = `<div class="empty-chart" style="width:100%">Нет расходов за этот месяц</div>`;
    return;
  }
  // Суммы по категориям
  const byCat = new Map();
  for (const t of expenseTxs) byCat.set(t.categoryId, (byCat.get(t.categoryId) || 0) + t.amount);
  let items = [...byCat.entries()]
    .map(([id, sum]) => ({ cat: catById(id), sum }))
    .filter(x => x.cat)
    .sort((a, b) => b.sum - a.sum);

  // Более 8 сегментов — сворачиваем хвост в «Остальное»
  if (items.length > 8) {
    const rest = items.slice(7);
    items = items.slice(0, 7);
    items.push({
      cat: { name: "Остальное", icon: "…", color: "var(--muted)" },
      sum: rest.reduce((s, x) => s + x.sum, 0),
    });
  }

  const total = items.reduce((s, x) => s + x.sum, 0);
  const R = 62, SW = 22, size = 160;
  const C = 2 * Math.PI * R;
  const gap = items.length > 1 ? 2 : 0;

  let offset = 0;
  let segs = "";
  for (const it of items) {
    const len = (it.sum / total) * C;
    segs += `<circle r="${R}" cx="${size / 2}" cy="${size / 2}" fill="none"
      stroke="${it.cat.color}" stroke-width="${SW}"
      stroke-dasharray="${Math.max(0.5, len - gap)} ${C - Math.max(0.5, len - gap)}"
      stroke-dashoffset="${-offset}"
      transform="rotate(-90 ${size / 2} ${size / 2})"
      data-name="${escapeHtml(it.cat.name)}" data-sum="${it.sum}" class="donut-seg"></circle>`;
    offset += len;
  }

  const legend = items.map(it => `
    <div class="legend-item">
      <span class="swatch" style="background:${it.cat.color}"></span>
      <span class="legend-name">${escapeHtml(it.cat.icon || "")} ${escapeHtml(it.cat.name)}</span>
      <span class="legend-value">${fmtMoney(it.sum)}</span>
      <span class="legend-pct">${Math.round(it.sum / total * 100)}%</span>
    </div>`).join("");

  wrap.innerHTML = `
    <svg class="donut-svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img"
         aria-label="Расходы по категориям">
      ${segs}
      <text x="${size / 2}" y="${size / 2 - 3}" text-anchor="middle" class="donut-center-value">${numFmt.format(total)}</text>
      <text x="${size / 2}" y="${size / 2 + 13}" text-anchor="middle" class="donut-center-label">${escapeHtml(state.settings.currency)} расходов</text>
    </svg>
    <div class="donut-legend">${legend}</div>`;

  wrap.querySelectorAll(".donut-seg").forEach(seg => {
    seg.addEventListener("mousemove", e => showTooltip(e,
      `<div class="tt-title">${seg.dataset.name}</div>
       <div class="tt-row"><span>Сумма</span><b>${fmtMoney(+seg.dataset.sum)}</b></div>
       <div class="tt-row"><span>Доля</span><b>${Math.round(seg.dataset.sum / total * 100)}%</b></div>`));
    seg.addEventListener("mouseleave", hideTooltip);
  });
}

function renderBars() {
  const el = $("#bar-chart");
  // Последние 6 месяцев, заканчивая выбранным
  const months = [];
  for (let i = 5; i >= 0; i--) months.push(shiftMonth(ui.dashMonth, -i));

  const data = months.map(mk => {
    let inc = 0, exp = 0;
    for (const t of state.transactions) {
      if (monthKey(t.date) !== mk) continue;
      if (t.type === "income") inc += t.amount; else exp += t.amount;
    }
    return { mk, inc, exp };
  });

  const max = Math.max(...data.map(d => Math.max(d.inc, d.exp)), 1);
  const W = 400, H = 190, padL = 8, padB = 22, padT = 8;
  const plotH = H - padB - padT;
  const groupW = (W - padL * 2) / 6;
  const barW = Math.min(26, groupW / 2 - 4);

  // Сетка: 3 линии
  let grid = "";
  for (let i = 1; i <= 3; i++) {
    const y = padT + plotH - (plotH * i / 3);
    grid += `<line x1="${padL}" y1="${y}" x2="${W - padL}" y2="${y}" stroke="var(--grid)" stroke-width="1"/>
      <text x="${padL}" y="${y - 3}" font-size="9" fill="var(--muted)">${compactNum(max * i / 3)}</text>`;
  }

  let bars = "";
  data.forEach((d, i) => {
    const cx = padL + groupW * i + groupW / 2;
    const baseline = padT + plotH;
    const mkBar = (val, color, dx, label) => {
      if (val <= 0) return "";
      const h = Math.max(2, plotH * val / max);
      const x = cx + dx;
      const y = baseline - h;
      const r = Math.min(4, h);
      return `<path d="M${x},${baseline} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${baseline} Z"
        fill="${color}" class="bar-mark" data-month="${monthLabel(d.mk)}" data-label="${label}" data-val="${val}"></path>`;
    };
    bars += mkBar(d.inc, INCOME_COLOR, -barW - 1, "Доходы");
    bars += mkBar(d.exp, EXPENSE_COLOR, 1, "Расходы");
    const [, m] = d.mk.split("-").map(Number);
    bars += `<text x="${cx}" y="${H - 6}" text-anchor="middle" font-size="10" fill="var(--muted)">${MONTHS_RU[m - 1].slice(0, 3)}</text>`;
  });

  const hasData = data.some(d => d.inc > 0 || d.exp > 0);
  if (!hasData) {
    el.innerHTML = `<div class="empty-chart">Пока нет данных — добавьте первую операцию</div>`;
    return;
  }

  el.innerHTML = `
    <svg width="100%" viewBox="0 0 ${W} ${H}" role="img" aria-label="Доходы и расходы по месяцам">
      ${grid}
      <line x1="${padL}" y1="${padT + plotH}" x2="${W - padL}" y2="${padT + plotH}" stroke="var(--baseline)" stroke-width="1"/>
      ${bars}
    </svg>
    <div class="bar-legend">
      <span class="legend-item"><span class="swatch" style="background:${INCOME_COLOR}"></span>Доходы</span>
      <span class="legend-item"><span class="swatch" style="background:${EXPENSE_COLOR}"></span>Расходы</span>
    </div>`;

  el.querySelectorAll(".bar-mark").forEach(bar => {
    bar.addEventListener("mousemove", e => showTooltip(e,
      `<div class="tt-title">${bar.dataset.month}</div>
       <div class="tt-row"><span>${bar.dataset.label}</span><b>${fmtMoney(+bar.dataset.val)}</b></div>`));
    bar.addEventListener("mouseleave", hideTooltip);
  });
}

function compactNum(n) {
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace(".0", "") + " млн";
  if (n >= 1e3) return Math.round(n / 1e3) + " тыс";
  return String(Math.round(n));
}

function renderRecent() {
  const recent = [...state.transactions]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
    .slice(0, 5);
  $("#recent-list").innerHTML = recent.length
    ? recent.map(txItemHtml).join("")
    : `<div class="empty-state">Операций пока нет.<br>Нажмите «+», чтобы добавить первую.</div>`;
  bindTxItems($("#recent-list"));
}

/* ─────── Тултип ─────── */

const tooltip = $("#chart-tooltip");
function showTooltip(e, html) {
  tooltip.innerHTML = html;
  tooltip.hidden = false;
  const pad = 12;
  let x = e.clientX + pad, y = e.clientY + pad;
  const r = tooltip.getBoundingClientRect();
  if (x + r.width > innerWidth - 8) x = e.clientX - r.width - pad;
  if (y + r.height > innerHeight - 8) y = e.clientY - r.height - pad;
  tooltip.style.left = x + "px";
  tooltip.style.top = y + "px";
}
function hideTooltip() { tooltip.hidden = true; }

/* ─────── Операции ─────── */

function txItemHtml(t) {
  const cat = catById(t.categoryId) || { name: "Без категории", icon: "❓", color: "var(--muted)" };
  const tags = (t.tags || []).map(tag =>
    `<span class="tag-chip" data-tag="${escapeHtml(tag)}">#${escapeHtml(tag)}</span>`).join("");
  return `
    <div class="op-item" data-txid="${t.id}">
      <div class="op-icon" style="background:color-mix(in srgb, ${cat.color} 18%, transparent)">${escapeHtml(cat.icon || "•")}</div>
      <div class="op-body">
        <div class="op-cat">${escapeHtml(cat.name)}</div>
        ${t.note ? `<div class="op-note">${escapeHtml(t.note)}</div>` : ""}
        ${tags ? `<div class="op-tags">${tags}</div>` : ""}
      </div>
      <div class="op-amount ${t.type}">${t.type === "income" ? "+" : "−"}${fmtMoney(t.amount)}</div>
    </div>`;
}

function bindTxItems(container) {
  container.querySelectorAll(".op-item").forEach(item => {
    item.addEventListener("click", e => {
      const tagEl = e.target.closest(".tag-chip");
      if (tagEl) {
        switchView("operations");
        $("#f-tag").value = tagEl.dataset.tag;
        renderOperations();
        return;
      }
      openTxModal(item.dataset.txid);
    });
  });
}

function renderOperations() {
  fillOpFilters();

  const fMonth = $("#f-month").value;
  const fType = $("#f-type").value;
  const fCat = $("#f-category").value;
  const fTag = $("#f-tag").value;
  const fSearch = $("#f-search").value.trim().toLowerCase();

  let txs = state.transactions.filter(t => {
    if (fMonth && monthKey(t.date) !== fMonth) return false;
    if (fType && t.type !== fType) return false;
    if (fCat && t.categoryId !== fCat) return false;
    if (fTag && !(t.tags || []).includes(fTag)) return false;
    if (fSearch && !(t.note || "").toLowerCase().includes(fSearch)) return false;
    return true;
  });
  txs.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

  // Итоги по выборке
  const inc = txs.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const exp = txs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0);
  $("#filter-summary").innerHTML = txs.length
    ? `Операций: <b>${txs.length}</b> · Доходы: <b style="color:var(--income)">${fmtMoney(inc)}</b> · Расходы: <b>${fmtMoney(exp)}</b>`
    : "";

  // Группировка по дням
  const groups = new Map();
  for (const t of txs) {
    if (!groups.has(t.date)) groups.set(t.date, []);
    groups.get(t.date).push(t);
  }

  let html = "";
  for (const [date, list] of groups) {
    const dayNet = list.reduce((s, t) => s + (t.type === "income" ? t.amount : -t.amount), 0);
    html += `<div class="day-group">
      <div class="day-header"><span>${fmtDateHuman(date)}</span><span>${fmtMoney(dayNet, true)}</span></div>
      ${list.map(txItemHtml).join("")}
    </div>`;
  }

  $("#op-list").innerHTML = html || `<div class="empty-state">Ничего не найдено</div>`;
  bindTxItems($("#op-list"));
}

function fillOpFilters() {
  // Месяцы, где есть операции
  const months = [...new Set(state.transactions.map(t => monthKey(t.date)))].sort().reverse();
  const mSel = $("#f-month");
  const mVal = mSel.value;
  mSel.innerHTML = `<option value="">Всё время</option>` +
    months.map(m => `<option value="${m}">${monthLabel(m)}</option>`).join("");
  if ([...mSel.options].some(o => o.value === mVal)) mSel.value = mVal;

  const cSel = $("#f-category");
  const cVal = cSel.value;
  cSel.innerHTML = `<option value="">Все категории</option>` +
    state.categories.map(c => `<option value="${c.id}">${escapeHtml(c.icon || "")} ${escapeHtml(c.name)}</option>`).join("");
  if ([...cSel.options].some(o => o.value === cVal)) cSel.value = cVal;

  const tSel = $("#f-tag");
  const tVal = tSel.value;
  tSel.innerHTML = `<option value="">Все теги</option>` +
    allTags().map(([tag]) => `<option value="${escapeHtml(tag)}">#${escapeHtml(tag)}</option>`).join("");
  if ([...tSel.options].some(o => o.value === tVal)) tSel.value = tVal;
}

["f-month", "f-type", "f-category", "f-tag"].forEach(id =>
  $("#" + id).addEventListener("change", renderOperations));
$("#f-search").addEventListener("input", renderOperations);
$("#f-reset").addEventListener("click", () => {
  ["f-month", "f-type", "f-category", "f-tag", "f-search"].forEach(id => $("#" + id).value = "");
  renderOperations();
});

/* ─────── Долги ─────── */

function renderDebts() {
  const iOweList = state.debts.filter(d => d.direction === "i_owe");
  const owedMeList = state.debts.filter(d => d.direction === "owed_me");

  const iOweSum = iOweList.filter(d => !d.closed).reduce((s, d) => s + debtRemaining(d), 0);
  const owedMeSum = owedMeList.filter(d => !d.closed).reduce((s, d) => s + debtRemaining(d), 0);

  $("#debts-summary").innerHTML = `
    <div class="stat-tile"><div class="stat-label">Я должен</div>
      <div class="stat-value ${iOweSum > 0 ? "neg" : ""}">${fmtMoney(iOweSum)}</div></div>
    <div class="stat-tile"><div class="stat-label">Мне должны</div>
      <div class="stat-value ${owedMeSum > 0 ? "pos" : ""}">${fmtMoney(owedMeSum)}</div></div>`;

  $("#debts-i-owe").innerHTML = iOweList.length ? iOweList.map(debtItemHtml).join("")
    : `<div class="empty-state">Нет долгов — отлично!</div>`;
  $("#debts-owed-me").innerHTML = owedMeList.length ? owedMeList.map(debtItemHtml).join("")
    : `<div class="empty-state">Никто вам не должен</div>`;

  $$("#view-debts .debt-item").forEach(el => {
    const id = el.dataset.debtid;
    el.querySelector("[data-act=pay]")?.addEventListener("click", () => openPaymentModal(id));
    el.querySelector("[data-act=edit]")?.addEventListener("click", () => openDebtModal(id));
    el.querySelector("[data-act=history]")?.addEventListener("click", () => {
      if (ui.expandedDebts.has(id)) ui.expandedDebts.delete(id); else ui.expandedDebts.add(id);
      renderDebts();
    });
  });
}

function debtItemHtml(d) {
  const paid = debtPaid(d);
  const remaining = debtRemaining(d);
  const pct = d.amount > 0 ? Math.min(100, paid / d.amount * 100) : 0;
  const closed = d.closed || remaining === 0;
  const overdue = !closed && d.dueDate && d.dueDate < todayISO();

  const payments = ui.expandedDebts.has(d.id) && (d.payments || []).length
    ? `<div class="debt-payments">${d.payments.map(p =>
        `<div><span>${fmtDateHuman(p.date)}</span><span>${fmtMoney(p.amount)}</span></div>`).join("")}</div>`
    : "";

  return `
    <div class="debt-item ${closed ? "closed" : ""}" data-debtid="${d.id}">
      <div class="debt-head">
        <span class="debt-person">${escapeHtml(d.person)}</span>
        <span class="debt-remaining">${closed ? "погашен ✓" : fmtMoney(remaining)}</span>
      </div>
      <div class="debt-meta">
        Всего ${fmtMoney(d.amount)}, выплачено ${fmtMoney(paid)}
        ${d.dueDate ? ` · срок: <span class="${overdue ? "overdue" : ""}">${fmtDateHuman(d.dueDate)}${overdue ? " (просрочен!)" : ""}</span>` : ""}
        ${d.note ? `<br>${escapeHtml(d.note)}` : ""}
      </div>
      <div class="debt-progress"><div class="fill" style="width:${pct}%"></div></div>
      <div class="debt-actions">
        ${closed ? "" : `<button class="btn btn-sm btn-primary" data-act="pay">+ Платёж</button>`}
        <button class="btn btn-sm" data-act="edit">Изменить</button>
        ${(d.payments || []).length ? `<button class="btn btn-sm btn-ghost" data-act="history">${ui.expandedDebts.has(d.id) ? "Скрыть" : "История"} (${d.payments.length})</button>` : ""}
      </div>
      ${payments}
    </div>`;
}

/* ─────── Категории ─────── */

function renderCategories() {
  $$("#cat-type-seg .seg").forEach(s => s.classList.toggle("active", s.dataset.cattype === ui.catType));

  const counts = new Map();
  for (const t of state.transactions)
    counts.set(t.categoryId, (counts.get(t.categoryId) || 0) + 1);

  const cats = state.categories.filter(c => c.type === ui.catType);
  $("#cat-list").innerHTML = cats.map(c => `
    <div class="cat-item" data-catid="${c.id}">
      <div class="op-icon" style="background:color-mix(in srgb, ${c.color} 18%, transparent)">${escapeHtml(c.icon || "•")}</div>
      <span class="cat-name">${escapeHtml(c.name)}</span>
      <span class="cat-count">${counts.get(c.id) || 0} оп.</span>
    </div>`).join("");

  $$("#cat-list .cat-item").forEach(el =>
    el.addEventListener("click", () => openCatModal(el.dataset.catid)));

  const tags = allTags();
  $("#tag-cloud").innerHTML = tags.length
    ? tags.map(([tag, n]) =>
        `<span class="tag-chip" data-tag="${escapeHtml(tag)}">#${escapeHtml(tag)}<span class="tag-count">${n}</span></span>`).join("")
    : `<div class="empty-state" style="padding:12px">Тегов пока нет</div>`;
  $$("#tag-cloud .tag-chip").forEach(el =>
    el.addEventListener("click", () => {
      switchView("operations");
      $("#f-tag").value = el.dataset.tag;
      renderOperations();
    }));
}

$("#cat-type-seg").addEventListener("click", e => {
  const seg = e.target.closest(".seg");
  if (seg) { ui.catType = seg.dataset.cattype; renderCategories(); }
});

/* ─────── Настройки ─────── */

function renderSettings() {
  $("#set-currency").value = state.settings.currency;
}

$("#set-currency").addEventListener("change", e => {
  state.settings.currency = e.target.value;
  saveState();
  render();
});

$("#btn-export-json").addEventListener("click", () => {
  downloadFile("finance-backup-" + todayISO() + ".json",
    JSON.stringify(state, null, 2), "application/json");
});

$("#btn-export-csv").addEventListener("click", () => {
  const rows = [["Дата", "Тип", "Сумма", "Категория", "Теги", "Заметка"]];
  const sorted = [...state.transactions].sort((a, b) => a.date.localeCompare(b.date));
  for (const t of sorted) {
    const cat = catById(t.categoryId);
    rows.push([t.date, t.type === "income" ? "Доход" : "Расход", String(t.amount).replace(".", ","),
      cat ? cat.name : "", (t.tags || []).join(" "), t.note || ""]);
  }
  const csv = "﻿" + rows.map(r =>
    r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\r\n");
  downloadFile("finance-operations-" + todayISO() + ".csv", csv, "text/csv");
});

$("#btn-import-json").addEventListener("click", () => $("#import-file").click());
$("#import-file").addEventListener("change", e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!data || !Array.isArray(data.transactions) || !Array.isArray(data.categories))
        throw new Error("bad format");
      if (!confirm("Заменить все текущие данные данными из файла?")) return;
      data.debts = data.debts || [];
      data.settings = data.settings || { currency: "₽" };
      state = data;
      saveState();
      render();
      alert("Данные импортированы ✓");
    } catch {
      alert("Не удалось прочитать файл: неверный формат.");
    }
  };
  reader.readAsText(file);
  e.target.value = "";
});

$("#btn-clear-data").addEventListener("click", () => {
  if (!confirm("Удалить ВСЕ данные без возможности восстановления?")) return;
  if (!confirm("Точно? Рекомендуем сначала сделать экспорт JSON.")) return;
  localStorage.removeItem(STORAGE_KEY);
  state = loadState();
  render();
});

function downloadFile(name, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ═══════════════ Модалы ═══════════════ */

function openModal(id) { $(id).classList.add("open"); }
function closeModals() { $$(".modal-backdrop").forEach(m => m.classList.remove("open")); }

$$(".modal-backdrop").forEach(m => {
  m.addEventListener("mousedown", e => { if (e.target === m) closeModals(); });
  m.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", closeModals));
});
document.addEventListener("keydown", e => { if (e.key === "Escape") closeModals(); });

/* ─────── Операция ─────── */

function fillTxCategories() {
  const sel = $("#tx-category");
  const cats = state.categories.filter(c => c.type === ui.txType);
  sel.innerHTML = cats.map(c =>
    `<option value="${c.id}">${escapeHtml(c.icon || "")} ${escapeHtml(c.name)}</option>`).join("");
}

function setTxType(type) {
  ui.txType = type;
  $$("#tx-type-seg .seg").forEach(s => s.classList.toggle("active", s.dataset.txtype === type));
  fillTxCategories();
}

$("#tx-type-seg").addEventListener("click", e => {
  const seg = e.target.closest(".seg");
  if (seg) setTxType(seg.dataset.txtype);
});

function openTxModal(txId) {
  ui.editTxId = txId || null;
  const t = txId ? state.transactions.find(x => x.id === txId) : null;

  $("#tx-modal-title").textContent = t ? "Изменить операцию" : "Новая операция";
  $("#tx-delete").hidden = !t;
  setTxType(t ? t.type : "expense");
  $("#tx-amount").value = t ? t.amount : "";
  $("#tx-date").value = t ? t.date : todayISO();
  if (t) $("#tx-category").value = t.categoryId;
  $("#tx-tags").value = t ? (t.tags || []).join(", ") : "";
  $("#tx-note").value = t ? (t.note || "") : "";

  $("#tags-datalist").innerHTML = allTags().map(([tag]) =>
    `<option value="${escapeHtml(tag)}">`).join("");

  openModal("#modal-tx");
  $("#tx-amount").focus();
}

$("#fab-add").addEventListener("click", () => openTxModal(null));

$("#tx-form").addEventListener("submit", e => {
  e.preventDefault();
  const tags = $("#tx-tags").value.split(",")
    .map(s => s.trim().replace(/^#/, "").toLowerCase())
    .filter(Boolean);
  const data = {
    type: ui.txType,
    amount: Math.abs(parseFloat($("#tx-amount").value)),
    date: $("#tx-date").value,
    categoryId: $("#tx-category").value,
    tags: [...new Set(tags)],
    note: $("#tx-note").value.trim(),
  };
  if (!data.amount || !data.date || !data.categoryId) return;

  if (ui.editTxId) {
    const t = state.transactions.find(x => x.id === ui.editTxId);
    Object.assign(t, data);
  } else {
    state.transactions.push({ id: uid(), createdAt: Date.now(), ...data });
  }
  saveState();
  closeModals();
  render();
});

$("#tx-delete").addEventListener("click", () => {
  if (!ui.editTxId || !confirm("Удалить операцию?")) return;
  state.transactions = state.transactions.filter(t => t.id !== ui.editTxId);
  saveState();
  closeModals();
  render();
});

/* ─────── Долг ─────── */

function setDebtDir(dir) {
  ui.debtDir = dir;
  $$("#debt-dir-seg .seg").forEach(s => s.classList.toggle("active", s.dataset.dir === dir));
}

$("#debt-dir-seg").addEventListener("click", e => {
  const seg = e.target.closest(".seg");
  if (seg) setDebtDir(seg.dataset.dir);
});

function openDebtModal(debtId) {
  ui.editDebtId = debtId || null;
  const d = debtId ? state.debts.find(x => x.id === debtId) : null;

  $("#debt-modal-title").textContent = d ? "Изменить долг" : "Новый долг";
  $("#debt-delete").hidden = !d;
  setDebtDir(d ? d.direction : "i_owe");
  $("#debt-person").value = d ? d.person : "";
  $("#debt-amount").value = d ? d.amount : "";
  $("#debt-date").value = d ? d.date : todayISO();
  $("#debt-due").value = d ? (d.dueDate || "") : "";
  $("#debt-note").value = d ? (d.note || "") : "";

  openModal("#modal-debt");
  $("#debt-person").focus();
}

$("#btn-add-debt").addEventListener("click", () => openDebtModal(null));

$("#debt-form").addEventListener("submit", e => {
  e.preventDefault();
  const data = {
    direction: ui.debtDir,
    person: $("#debt-person").value.trim(),
    amount: Math.abs(parseFloat($("#debt-amount").value)),
    date: $("#debt-date").value,
    dueDate: $("#debt-due").value || null,
    note: $("#debt-note").value.trim(),
  };
  if (!data.person || !data.amount || !data.date) return;

  if (ui.editDebtId) {
    const d = state.debts.find(x => x.id === ui.editDebtId);
    Object.assign(d, data);
    d.closed = debtRemaining(d) === 0;
  } else {
    state.debts.push({ id: uid(), payments: [], closed: false, ...data });
  }
  saveState();
  closeModals();
  render();
});

$("#debt-delete").addEventListener("click", () => {
  if (!ui.editDebtId || !confirm("Удалить долг и всю историю платежей по нему?")) return;
  state.debts = state.debts.filter(d => d.id !== ui.editDebtId);
  saveState();
  closeModals();
  render();
});

/* ─────── Платёж по долгу ─────── */

function openPaymentModal(debtId) {
  const d = state.debts.find(x => x.id === debtId);
  if (!d) return;
  ui.paymentDebtId = debtId;
  const remaining = debtRemaining(d);
  $("#payment-info").textContent =
    `${d.direction === "i_owe" ? "Вы должны" : "Вам должен(на)"} ${d.person}. Осталось: ${fmtMoney(remaining)}`;
  $("#payment-amount").value = remaining;
  $("#payment-amount").max = remaining;
  $("#payment-date").value = todayISO();
  openModal("#modal-payment");
  $("#payment-amount").focus();
}

$("#payment-form").addEventListener("submit", e => {
  e.preventDefault();
  const d = state.debts.find(x => x.id === ui.paymentDebtId);
  if (!d) return;
  const amount = Math.abs(parseFloat($("#payment-amount").value));
  const date = $("#payment-date").value;
  if (!amount || !date) return;

  d.payments = d.payments || [];
  d.payments.push({ id: uid(), amount: Math.min(amount, debtRemaining(d)), date });
  if (debtRemaining(d) === 0) d.closed = true;
  saveState();
  closeModals();
  render();
});

/* ─────── Категория ─────── */

function renderColorPicker() {
  $("#cat-colors").innerHTML = PALETTE.map(c =>
    `<span class="color-swatch ${c === ui.catColor ? "selected" : ""}" style="background:${c}" data-color="${c}"></span>`).join("");
  $$("#cat-colors .color-swatch").forEach(sw =>
    sw.addEventListener("click", () => {
      ui.catColor = sw.dataset.color;
      renderColorPicker();
    }));
}

function openCatModal(catId) {
  ui.editCatId = catId || null;
  const c = catId ? state.categories.find(x => x.id === catId) : null;

  $("#cat-modal-title").textContent = c ? "Изменить категорию" : "Новая категория";
  $("#cat-delete").hidden = !c;
  $("#cat-name").value = c ? c.name : "";
  $("#cat-icon").value = c ? (c.icon || "") : "";
  ui.catColor = c ? c.color : PALETTE[state.categories.filter(x => x.type === ui.catType).length % PALETTE.length];
  renderColorPicker();

  openModal("#modal-cat");
  $("#cat-name").focus();
}

$("#btn-add-category").addEventListener("click", () => openCatModal(null));

$("#cat-form").addEventListener("submit", e => {
  e.preventDefault();
  const name = $("#cat-name").value.trim();
  if (!name) return;
  const icon = $("#cat-icon").value.trim();

  if (ui.editCatId) {
    const c = state.categories.find(x => x.id === ui.editCatId);
    Object.assign(c, { name, icon, color: ui.catColor });
  } else {
    state.categories.push({ id: uid(), name, icon, color: ui.catColor, type: ui.catType });
  }
  saveState();
  closeModals();
  render();
});

$("#cat-delete").addEventListener("click", () => {
  const c = state.categories.find(x => x.id === ui.editCatId);
  if (!c) return;
  const used = state.transactions.filter(t => t.categoryId === c.id).length;
  if (used > 0) {
    // Переносим операции в резервную категорию того же типа
    const fallbackName = c.type === "expense" ? "Прочее" : "Прочий доход";
    let fallback = state.categories.find(x => x.type === c.type && x.name === fallbackName && x.id !== c.id);
    if (!fallback) {
      fallback = { id: uid(), name: fallbackName, type: c.type, icon: "📦", color: PALETTE[3] };
      state.categories.push(fallback);
    }
    if (!confirm(`У категории ${used} операций — они будут перенесены в «${fallbackName}». Удалить?`)) return;
    for (const t of state.transactions)
      if (t.categoryId === c.id) t.categoryId = fallback.id;
  } else if (!confirm("Удалить категорию?")) {
    return;
  }
  state.categories = state.categories.filter(x => x.id !== c.id);
  saveState();
  closeModals();
  render();
});

/* ─────── Месяцы на обзоре ─────── */

$("#month-prev").addEventListener("click", () => {
  ui.dashMonth = shiftMonth(ui.dashMonth, -1);
  renderDashboard();
});
$("#month-next").addEventListener("click", () => {
  ui.dashMonth = shiftMonth(ui.dashMonth, 1);
  renderDashboard();
});

/* ═══════════════ Старт ═══════════════ */

render();
