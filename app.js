const STORAGE_KEY = "goodstock-pantry-v1";
const colors = {
  Produce: ["#dcebd8", "#c5dfca"],
  Dairy: ["#e7e8f4", "#d9e3ef"],
  Pantry: ["#f1e7d8", "#eadbc6"],
  Freezer: ["#dcecf0", "#c9e2e8"],
};
const categoryEmoji = {
  Produce: "🥬",
  Dairy: "🥛",
  Pantry: "🥫",
  Freezer: "🧊",
};

const $ = (selector) => document.querySelector(selector);
const grid = $("#items-grid");
const dialog = $("#add-dialog");
const form = $("#add-form");
const toast = $("#toast");
let activeFilter = "All";
let searchTerm = "";
let toastTimer;
let openMenuId = null;

function localDate(offset = 0) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function starterData() {
  const sample = [
    ["Avocados", "Produce", "3 pieces", 1, 4.5, "🥑"],
    ["Baby spinach", "Produce", "1 bag · 5 oz", 2, 3.99, "🥬"],
    ["Strawberries", "Produce", "1 carton · 1 lb", 0, 5.49, "🍓"],
    ["Whole milk", "Dairy", "1 carton · ½ gal", 4, 3.79, "🥛"],
    ["Greek yogurt", "Dairy", "4 cups", 8, 4.29, "🥣"],
    ["Sourdough", "Pantry", "1 loaf", 3, 5.5, "🍞"],
    ["Cherry tomatoes", "Produce", "1 punnet", 6, 3.25, "🍅"],
    ["Frozen peas", "Freezer", "1 bag · 12 oz", 90, 2.49, "🫛"],
    ["Parmesan", "Dairy", "1 wedge", 12, 6.75, "🧀"],
  ];
  return {
    items: sample.map(([name, category, quantity, days, value, emoji], index) => ({
      id: `sample-${index}`,
      name,
      category,
      quantity,
      expiry: localDate(days),
      value,
      emoji,
    })),
    savedTotal: 0,
  };
}

function loadState() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return starterData();
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed.items) || !parsed.items.every((item) =>
      item && typeof item.id === "string" && typeof item.name === "string" &&
      typeof item.expiry === "string" && colors[item.category]
    )) {
      throw new Error("Saved pantry data is invalid.");
    }
    return {
      items: parsed.items,
      savedTotal: Number.isFinite(parsed.savedTotal) ? parsed.savedTotal : 0,
    };
  } catch (error) {
    if (error instanceof SyntaxError || error.message === "Saved pantry data is invalid.") {
      localStorage.removeItem(STORAGE_KEY);
      return starterData();
    }
    throw error;
  }
}

let state = loadState();

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function daysUntil(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  const target = new Date(year, month - 1, day);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target - today) / 86400000);
}

function expiryText(days) {
  if (days < 0) return `Expired ${Math.abs(days)}d ago`;
  if (days === 0) return "Expires today";
  if (days === 1) return "Expires tomorrow";
  return `Expires in ${days}d`;
}

function formattedDate(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function getVisibleItems() {
  return state.items
    .filter((item) => activeFilter === "All" || item.category === activeFilter)
    .filter((item) => item.name.toLowerCase().includes(searchTerm))
    .sort((a, b) => a.expiry.localeCompare(b.expiry) || a.name.localeCompare(b.name));
}

function renderCard(item) {
  const days = daysUntil(item.expiry);
  const expiryClass = days < 0 ? "expired" : days <= 2 ? "soon" : "";
  const [background, accent] = colors[item.category];
  const emoji = item.emoji || categoryEmoji[item.category];
  const quantity = item.quantity ? escapeHtml(item.quantity) : "Quantity not set";
  return `
    <article class="item-card ${days < 0 ? "is-expired" : ""}">
      <div class="item-visual" style="background: linear-gradient(135deg, ${background}, ${accent})">
        <span class="expiry-badge ${expiryClass}">${escapeHtml(expiryText(days))}</span>
        <span class="category-mark">${escapeHtml(item.category.toUpperCase())}</span>
        <span class="item-emoji" role="img" aria-label="${escapeHtml(item.name)}">${escapeHtml(emoji)}</span>
      </div>
      <div class="item-info">
        <div class="item-title-row">
          <h3 class="item-title" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</h3>
          <div class="item-menu-wrap">
            <button class="item-menu" type="button" data-menu="${escapeHtml(item.id)}" aria-label="Options for ${escapeHtml(item.name)}" aria-expanded="${openMenuId === item.id}">···</button>
            ${openMenuId === item.id ? `<div class="item-menu-popover"><button class="delete-item" type="button" data-delete="${escapeHtml(item.id)}">Remove item</button></div>` : ""}
          </div>
        </div>
        <p class="item-quantity">${quantity}</p>
        <div class="item-bottom">
          <span class="item-date">Best by <strong>${escapeHtml(formattedDate(item.expiry))}</strong></span>
          <button class="used-button" type="button" data-used="${escapeHtml(item.id)}"><span aria-hidden="true">✓</span> Used it</button>
        </div>
      </div>
    </article>`;
}

function render() {
  const visible = getVisibleItems();
  grid.innerHTML = visible.map(renderCard).join("");
  grid.hidden = visible.length === 0;
  $("#empty-state").hidden = visible.length !== 0;
  $("#empty-title").textContent = state.items.length === 0 ? "Your pantry is a fresh start." : "Nothing on this shelf.";
  $("#empty-copy").textContent = state.items.length === 0
    ? "Add a few things you have at home, and we'll help you keep track."
    : searchTerm ? "Try another search or category. Your pantry is still here." : "There aren't any items in this category just yet.";
  $("#empty-add").hidden = state.items.length > 0;
  $("#stat-items").textContent = state.items.length;
  $("#nav-count").textContent = state.items.length;
  $("#all-count").textContent = state.items.length;
  $("#item-count-label").textContent = `(${state.items.length})`;
  $("#stat-saved").textContent = `£${state.savedTotal.toFixed(2)}`;
  const soon = state.items.filter((item) => daysUntil(item.expiry) <= 2).length;
  $("#stat-expiring").textContent = soon;
  $("#expiring-note").textContent = soon === 0 ? "nothing urgent right now" : `${soon} ${soon === 1 ? "item needs" : "items need"} a little love`;
  $("#list-summary").textContent = `Showing ${visible.length} of ${state.items.length} ${state.items.length === 1 ? "item" : "items"}`;
  document.querySelectorAll(".filter-tab").forEach((button) => {
    const count = button.dataset.filter === "All"
      ? state.items.length
      : state.items.filter((item) => item.category === button.dataset.filter).length;
    const countNode = button.querySelector("span");
    if (countNode) countNode.textContent = count;
    button.classList.toggle("active", button.dataset.filter === activeFilter);
  });
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2600);
}

function openDialog() {
  form.reset();
  $("#item-expiry").value = localDate(7);
  dialog.showModal();
  $("#item-name").focus();
}

function closeDialog() {
  dialog.close();
}

$("#open-add").addEventListener("click", openDialog);
$("#empty-add").addEventListener("click", openDialog);
$("#close-dialog").addEventListener("click", closeDialog);
$("#cancel-dialog").addEventListener("click", closeDialog);
dialog.addEventListener("click", (event) => {
  if (event.target === dialog) closeDialog();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const name = String(data.get("name")).trim();
  const category = String(data.get("category"));
  const expiry = String(data.get("expiry"));
  if (!name || !colors[category] || !expiry || daysUntil(expiry) < -365) return;
  state.items.push({
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    name,
    category,
    quantity: String(data.get("quantity")).trim(),
    expiry,
    value: Math.max(0, Number(data.get("value")) || 0),
    emoji: categoryEmoji[category],
  });
  persist();
  render();
  closeDialog();
  showToast(`${name} added to your pantry.`);
});

$("#filter-tabs").addEventListener("click", (event) => {
  const button = event.target.closest("[data-filter]");
  if (!button) return;
  activeFilter = button.dataset.filter;
  openMenuId = null;
  render();
});

$("#search-input").addEventListener("input", (event) => {
  searchTerm = event.target.value.trim().toLowerCase();
  openMenuId = null;
  render();
});

grid.addEventListener("click", (event) => {
  const usedButton = event.target.closest("[data-used]");
  if (usedButton) {
    const item = state.items.find((entry) => entry.id === usedButton.dataset.used);
    if (!item) return;
    state.items = state.items.filter((entry) => entry.id !== item.id);
    state.savedTotal += Number(item.value) || 0;
    openMenuId = null;
    persist();
    render();
    showToast(`Nice! ${item.name} put to good use.`);
    return;
  }
  const deleteButton = event.target.closest("[data-delete]");
  if (deleteButton) {
    const item = state.items.find((entry) => entry.id === deleteButton.dataset.delete);
    if (!item) return;
    state.items = state.items.filter((entry) => entry.id !== item.id);
    openMenuId = null;
    persist();
    render();
    showToast(`${item.name} removed from your pantry.`);
    return;
  }
  const menuButton = event.target.closest("[data-menu]");
  if (menuButton) {
    openMenuId = openMenuId === menuButton.dataset.menu ? null : menuButton.dataset.menu;
    render();
  }
});

document.addEventListener("click", (event) => {
  if (openMenuId && !event.target.closest(".item-menu-wrap")) {
    openMenuId = null;
    render();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !dialog.open && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    $("#search-input").focus();
  }
  if (event.key === "Escape" && openMenuId) {
    openMenuId = null;
    render();
  }
});

$("#today-label").textContent = new Date().toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
render();
