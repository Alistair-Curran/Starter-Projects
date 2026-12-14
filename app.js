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
const commonItems = [
  { name: "Avocados", category: "Produce", emoji: "🥑" },
  { name: "Baby spinach", category: "Produce", emoji: "🥬" },
  { name: "Bananas", category: "Produce", emoji: "🍌" },
  { name: "Blueberries", category: "Produce", emoji: "🫐" },
  { name: "Carrots", category: "Produce", emoji: "🥕" },
  { name: "Cherry tomatoes", category: "Produce", emoji: "🍅" },
  { name: "Eggs", category: "Dairy", emoji: "🥚" },
  { name: "Greek yogurt", category: "Dairy", emoji: "🥣" },
  { name: "Whole milk", category: "Dairy", emoji: "🥛" },
  { name: "Parmesan", category: "Dairy", emoji: "🧀" },
  { name: "Sourdough", category: "Pantry", emoji: "🍞" },
  { name: "Pasta", category: "Pantry", emoji: "🍝" },
  { name: "Rice", category: "Pantry", emoji: "🍚" },
  { name: "Frozen peas", category: "Freezer", emoji: "🫛" },
];
const recipes = [
  {
    name: "Green goodness toast",
    emoji: "🥑",
    minutes: 10,
    ingredients: [
      { name: "Avocado", matches: ["avocado"] },
      { name: "Spinach", matches: ["spinach"] },
      { name: "Sourdough", matches: ["sourdough", "bread"] },
    ],
  },
  {
    name: "Tomato parmesan pasta",
    emoji: "🍝",
    minutes: 20,
    ingredients: [
      { name: "Tomatoes", matches: ["tomato"] },
      { name: "Parmesan", matches: ["parmesan"] },
      { name: "Pasta", matches: ["pasta"] },
    ],
  },
  {
    name: "Strawberry yogurt bowl",
    emoji: "🍓",
    minutes: 5,
    ingredients: [
      { name: "Strawberries", matches: ["strawberr"] },
      { name: "Greek yogurt", matches: ["yogurt"] },
      { name: "Oats", matches: ["oat"] },
    ],
  },
];

const $ = (selector) => document.querySelector(selector);
const grid = $("#items-grid");
const dialog = $("#add-dialog");
const form = $("#add-form");
const toast = $("#toast");
const shoppingName = $("#shopping-name");
const shoppingList = $("#shopping-items");
const nameInput = $("#item-name");
const suggestionList = $("#item-suggestions");
let activeFilter = "All";
let searchTerm = "";
let toastTimer;
let openMenuId = null;
let editingShoppingId = null;
let pendingShoppingId = null;
let selectedSuggestion = null;
let activeSuggestionIndex = -1;
let visibleSuggestions = [];

function createId() {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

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
    shoppingItems: [],
    activity: [],
    savedTotal: 0,
  };
}

function loadState() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return starterData();
    const parsed = JSON.parse(stored);
    const itemsValid = parsed && Array.isArray(parsed.items) && parsed.items.every((item) =>
      item && typeof item.id === "string" && typeof item.name === "string" &&
      typeof item.expiry === "string" && colors[item.category]
    );
    const shoppingValid = parsed.shoppingItems === undefined ||
      (Array.isArray(parsed.shoppingItems) && parsed.shoppingItems.every((item) =>
        item && typeof item.id === "string" && typeof item.name === "string" && typeof item.done === "boolean"
      ));
    const activityValid = parsed.activity === undefined ||
      (Array.isArray(parsed.activity) && parsed.activity.every((event) =>
        event && typeof event.id === "string" && ["used", "removed"].includes(event.action) &&
        event.item && typeof event.item.name === "string" && typeof event.timestamp === "string"
      ));
    if (!itemsValid || !shoppingValid || !activityValid) {
      throw new Error("Saved pantry data is invalid.");
    }
    return {
      items: parsed.items,
      shoppingItems: parsed.shoppingItems || [],
      activity: parsed.activity || [],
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

function renderShoppingList() {
  const sortedItems = [...state.shoppingItems].sort((a, b) =>
    Number(a.done) - Number(b.done) || a.name.localeCompare(b.name)
  );
  const remaining = state.shoppingItems.filter((item) => !item.done).length;
  const completed = state.shoppingItems.length - remaining;
  $("#shopping-count").textContent = remaining;
  $("#shopping-summary").textContent = `(${remaining} to get · ${completed} picked up)`;
  $("#shopping-empty").hidden = state.shoppingItems.length > 0;
  shoppingList.innerHTML = sortedItems.map((item) => {
    if (editingShoppingId === item.id) {
      return `<div class="shopping-row ${item.done ? "is-done" : ""}" data-shopping-row="${escapeHtml(item.id)}">
        <button class="shopping-check" type="button" role="checkbox" data-shopping-toggle="${escapeHtml(item.id)}" aria-label="Mark ${escapeHtml(item.name)} ${item.done ? "not bought" : "bought"}" aria-checked="${item.done}">✓</button>
        <input class="shopping-edit-input" data-shopping-edit-input aria-label="Edit shopping list item" maxlength="45" value="${escapeHtml(item.name)}" />
        <div class="shopping-actions">
          <button class="shopping-action" type="button" data-shopping-save="${escapeHtml(item.id)}">Save</button>
          <button class="shopping-action" type="button" data-shopping-cancel>Cancel</button>
        </div>
      </div>`;
    }
    return `<div class="shopping-row ${item.done ? "is-done" : ""}" data-shopping-row="${escapeHtml(item.id)}">
      <button class="shopping-check" type="button" role="checkbox" data-shopping-toggle="${escapeHtml(item.id)}" aria-label="Mark ${escapeHtml(item.name)} ${item.done ? "not bought" : "bought"}" aria-checked="${item.done}">✓</button>
      <span class="shopping-name">${escapeHtml(item.name)}</span>
      <div class="shopping-actions">
        ${item.done ? `<button class="shopping-action add-to-pantry" type="button" data-shopping-to-pantry="${escapeHtml(item.id)}">Add to pantry</button>` : ""}
        <button class="shopping-action" type="button" data-shopping-edit="${escapeHtml(item.id)}">Edit</button>
        <button class="shopping-action remove-shopping" type="button" data-shopping-delete="${escapeHtml(item.id)}" aria-label="Remove ${escapeHtml(item.name)}">×</button>
      </div>
    </div>`;
  }).join("");
}

function getRecipeMatches(recipe) {
  return recipe.ingredients.map((ingredient) => {
    const item = state.items.find((pantryItem) => {
      const name = pantryItem.name.toLowerCase();
      return ingredient.matches.some((match) => name.includes(match));
    });
    return { ...ingredient, item };
  });
}

function renderRecipes() {
  const enoughItems = state.items.length >= 2;
  $("#recipes-empty").hidden = enoughItems;
  $("#recipe-grid").hidden = !enoughItems;
  if (!enoughItems) {
    $("#recipe-grid").innerHTML = "";
    return;
  }

  const rankedRecipes = recipes.map((recipe) => {
    const ingredients = getRecipeMatches(recipe);
    const matched = ingredients.filter((ingredient) => ingredient.item);
    const urgent = matched.filter((ingredient) => daysUntil(ingredient.item.expiry) <= 2);
    const urgencyScore = urgent.reduce((total, ingredient) =>
      total + Math.max(0, 3 - daysUntil(ingredient.item.expiry)), 0
    );
    return { ...recipe, ingredients, matched, urgent, score: matched.length * 2 + urgencyScore };
  }).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

  $("#recipe-grid").innerHTML = rankedRecipes.map((recipe) => {
    const have = recipe.matched.map((ingredient) => escapeHtml(ingredient.item.name));
    const missing = recipe.ingredients.filter((ingredient) => !ingredient.item).map((ingredient) => escapeHtml(ingredient.name));
    const urgentNames = recipe.urgent.map((ingredient) => escapeHtml(ingredient.item.name));
    return `<article class="recipe-card">
      <div class="recipe-card-top">
        <span class="recipe-emoji" aria-hidden="true">${recipe.emoji}</span>
        <span class="recipe-time">About ${recipe.minutes} min</span>
      </div>
      <h3>${escapeHtml(recipe.name)}</h3>
      <p class="recipe-fit">${recipe.matched.length} of ${recipe.ingredients.length} ingredients on hand</p>
      <div class="recipe-ingredients">
        ${have.length ? `<div class="ingredient-line"><strong>On hand</strong><span>${have.join(", ")}</span></div>` : ""}
        ${missing.length ? `<div class="ingredient-line missing"><strong>You'll need</strong><span>${missing.join(", ")}</span></div>` : ""}
      </div>
      ${urgentNames.length ? `<span class="recipe-urgent">Use soon: ${urgentNames.join(", ")}</span>` : ""}
    </article>`;
  }).join("");
}

function renderActivity() {
  const recent = state.activity.slice(0, 12);
  $("#activity-empty").hidden = recent.length > 0;
  $("#activity-list").hidden = recent.length === 0;
  $("#activity-list").innerHTML = recent.map((entry) => {
    const itemName = escapeHtml(entry.item.name);
    const date = new Date(entry.timestamp);
    const dateText = Number.isNaN(date.getTime())
      ? "Recently"
      : date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    const actionText = entry.action === "used" ? "Marked as used" : "Removed from pantry";
    return `<div class="activity-row ${entry.action === "removed" ? "is-removed" : ""}">
      <span class="activity-mark" aria-hidden="true">${entry.action === "used" ? "✓" : "↗"}</span>
      <div class="activity-copy"><strong>${itemName} · ${actionText}</strong><span>${dateText}</span></div>
      ${entry.undone
        ? `<span class="activity-undone">Undone</span>`
        : `<button class="activity-undo" type="button" data-undo="${escapeHtml(entry.id)}">Undo</button>`}
    </div>`;
  }).join("");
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
  renderShoppingList();
  renderRecipes();
  renderActivity();
}

function showToast(message, action) {
  toast.replaceChildren();
  const messageNode = document.createElement("span");
  messageNode.className = "toast-message";
  messageNode.textContent = message;
  toast.append(messageNode);
  if (action) {
    const button = document.createElement("button");
    button.className = "toast-action";
    button.type = "button";
    button.textContent = action.label;
    button.addEventListener("click", action.onClick, { once: true });
    toast.append(button);
  }
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 5000);
}

function setSuggestionsOpen(isOpen) {
  suggestionList.hidden = !isOpen;
  nameInput.setAttribute("aria-expanded", String(isOpen));
  if (!isOpen) {
    nameInput.removeAttribute("aria-activedescendant");
    activeSuggestionIndex = -1;
  }
}

function getSuggestions(query = "") {
  const byName = new Map();
  [...commonItems, ...state.items, ...state.shoppingItems].forEach((item) => {
    const key = item.name.trim().toLowerCase();
    if (!byName.has(key)) {
      byName.set(key, {
        name: item.name,
        category: colors[item.category] ? item.category : "Pantry",
        emoji: item.emoji || categoryEmoji[item.category] || "🥫",
      });
    }
  });
  const normalizedQuery = query.trim().toLowerCase();
  return [...byName.values()]
    .filter((item) => !normalizedQuery || item.name.toLowerCase().includes(normalizedQuery))
    .sort((a, b) => {
      const aStarts = a.name.toLowerCase().startsWith(normalizedQuery);
      const bStarts = b.name.toLowerCase().startsWith(normalizedQuery);
      return Number(bStarts) - Number(aStarts) || a.name.localeCompare(b.name);
    })
    .slice(0, 7);
}

function renderSuggestions() {
  const query = nameInput.value.trim();
  visibleSuggestions = query ? getSuggestions(query) : [];
  activeSuggestionIndex = -1;
  if (!visibleSuggestions.length) {
    suggestionList.innerHTML = "";
    setSuggestionsOpen(false);
    return;
  }
  suggestionList.innerHTML = visibleSuggestions.map((item, index) => `
    <button class="suggestion-option" id="suggestion-${index}" type="button" role="option" aria-selected="false" data-suggestion-index="${index}">
      <span class="suggestion-emoji" aria-hidden="true">${escapeHtml(item.emoji)}</span>
      <span class="suggestion-copy"><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.category)}</span></span>
      <span class="suggestion-hint">Fill in</span>
    </button>`).join("");
  setSuggestionsOpen(true);
}

function chooseSuggestion(index) {
  const suggestion = visibleSuggestions[index];
  if (!suggestion) return;
  selectedSuggestion = suggestion;
  nameInput.value = suggestion.name;
  $("#item-category").value = suggestion.category;
  suggestionList.querySelectorAll(".suggestion-option").forEach((option) => option.setAttribute("aria-selected", "false"));
  nameInput.value = suggestion.name;
  setSuggestionsOpen(false);
  nameInput.focus();
}

function openDialog(options = {}) {
  form.reset();
  selectedSuggestion = null;
  pendingShoppingId = options.shoppingItemId || null;
  $("#item-expiry").value = localDate(7);
  if (options.itemName) {
    nameInput.value = options.itemName;
    const match = getSuggestions(options.itemName).find((item) => item.name.toLowerCase() === options.itemName.toLowerCase());
    if (match) {
      selectedSuggestion = match;
      $("#item-category").value = match.category;
    }
  }
  dialog.showModal();
  nameInput.focus();
  renderSuggestions();
}

function closeDialog() {
  dialog.close();
}

function getItemById(id) {
  return state.items.find((item) => item.id === id);
}

function recordPantryAction(item, action) {
  state.items = state.items.filter((entry) => entry.id !== item.id);
  if (action === "used") {
    state.savedTotal = Number((state.savedTotal + (Number(item.value) || 0)).toFixed(2));
  }
  const activity = {
    id: createId(),
    action,
    item: { ...item },
    timestamp: new Date().toISOString(),
    undone: false,
  };
  state.activity.unshift(activity);
  state.activity = state.activity.slice(0, 40);
  openMenuId = null;
  persist();
  render();
  const message = action === "used" ? `${item.name} put to good use.` : `${item.name} removed from your pantry.`;
  showToast(message, { label: "Undo", onClick: () => undoActivity(activity.id) });
}

function undoActivity(id) {
  const activity = state.activity.find((entry) => entry.id === id);
  if (!activity || activity.undone) return;
  if (state.items.some((item) => item.id === activity.item.id)) {
    showToast(`${activity.item.name} is already in your pantry.`);
    return;
  }
  state.items.push({ ...activity.item });
  if (activity.action === "used") {
    state.savedTotal = Number(Math.max(0, state.savedTotal - (Number(activity.item.value) || 0)).toFixed(2));
  }
  activity.undone = true;
  persist();
  render();
  showToast(`${activity.item.name} restored to your pantry.`);
}

function savePantryItem(event) {
  event.preventDefault();
  const data = new FormData(form);
  const name = String(data.get("name")).trim();
  const category = String(data.get("category"));
  const expiry = String(data.get("expiry"));
  if (!name || !colors[category] || !expiry) return;
  const item = {
    id: createId(),
    name,
    category,
    quantity: String(data.get("quantity")).trim(),
    expiry,
    value: Math.max(0, Number(data.get("value")) || 0),
    emoji: selectedSuggestion && selectedSuggestion.name.toLowerCase() === name.toLowerCase()
      ? selectedSuggestion.emoji
      : categoryEmoji[category],
  };
  state.items.push(item);
  if (pendingShoppingId) {
    state.shoppingItems = state.shoppingItems.filter((entry) => entry.id !== pendingShoppingId);
  }
  pendingShoppingId = null;
  persist();
  render();
  closeDialog();
  showToast(`${name} added to your pantry.`);
}

$("#open-add").addEventListener("click", () => openDialog());
$("#empty-add").addEventListener("click", () => openDialog());
$("#close-dialog").addEventListener("click", closeDialog);
$("#cancel-dialog").addEventListener("click", closeDialog);
dialog.addEventListener("click", (event) => {
  if (event.target === dialog) closeDialog();
});
dialog.addEventListener("close", () => setSuggestionsOpen(false));
form.addEventListener("submit", savePantryItem);

nameInput.addEventListener("input", () => {
  if (selectedSuggestion && selectedSuggestion.name.toLowerCase() !== nameInput.value.trim().toLowerCase()) {
    selectedSuggestion = null;
  }
  renderSuggestions();
});
nameInput.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown" && visibleSuggestions.length) {
    event.preventDefault();
    activeSuggestionIndex = (activeSuggestionIndex + 1) % visibleSuggestions.length;
  } else if (event.key === "ArrowUp" && visibleSuggestions.length) {
    event.preventDefault();
    activeSuggestionIndex = activeSuggestionIndex <= 0 ? visibleSuggestions.length - 1 : activeSuggestionIndex - 1;
  } else if (event.key === "Enter" && !suggestionList.hidden) {
    event.preventDefault();
    chooseSuggestion(activeSuggestionIndex < 0 ? 0 : activeSuggestionIndex);
    return;
  } else if (event.key === "Escape" && !suggestionList.hidden) {
    event.preventDefault();
    setSuggestionsOpen(false);
    return;
  } else {
    return;
  }
  suggestionList.querySelectorAll(".suggestion-option").forEach((option, index) => {
    const isActive = index === activeSuggestionIndex;
    option.classList.toggle("active", isActive);
    option.setAttribute("aria-selected", String(isActive));
  });
  nameInput.setAttribute("aria-activedescendant", `suggestion-${activeSuggestionIndex}`);
});
suggestionList.addEventListener("pointerdown", (event) => {
  const option = event.target.closest("[data-suggestion-index]");
  if (option) {
    event.preventDefault();
    chooseSuggestion(Number(option.dataset.suggestionIndex));
  }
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
    const item = getItemById(usedButton.dataset.used);
    if (item) recordPantryAction(item, "used");
    return;
  }
  const deleteButton = event.target.closest("[data-delete]");
  if (deleteButton) {
    const item = getItemById(deleteButton.dataset.delete);
    if (item) recordPantryAction(item, "removed");
    return;
  }
  const menuButton = event.target.closest("[data-menu]");
  if (menuButton) {
    openMenuId = openMenuId === menuButton.dataset.menu ? null : menuButton.dataset.menu;
    render();
  }
});

$("#shopping-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = shoppingName.value.trim();
  if (!name) return;
  if (state.shoppingItems.some((item) => item.name.toLowerCase() === name.toLowerCase())) {
    showToast(`${name} is already on your list.`);
    return;
  }
  state.shoppingItems.push({ id: createId(), name, done: false });
  shoppingName.value = "";
  persist();
  render();
  shoppingName.focus();
  showToast(`${name} added to your list.`);
});

shoppingList.addEventListener("click", (event) => {
  const toggleButton = event.target.closest("[data-shopping-toggle]");
  if (toggleButton) {
    const item = state.shoppingItems.find((entry) => entry.id === toggleButton.dataset.shoppingToggle);
    if (!item) return;
    item.done = !item.done;
    persist();
    render();
    return;
  }
  const deleteButton = event.target.closest("[data-shopping-delete]");
  if (deleteButton) {
    const item = state.shoppingItems.find((entry) => entry.id === deleteButton.dataset.shoppingDelete);
    if (!item) return;
    state.shoppingItems = state.shoppingItems.filter((entry) => entry.id !== item.id);
    persist();
    render();
    showToast(`${item.name} removed from your list.`);
    return;
  }
  const editButton = event.target.closest("[data-shopping-edit]");
  if (editButton) {
    editingShoppingId = editButton.dataset.shoppingEdit;
    renderShoppingList();
    shoppingList.querySelector("[data-shopping-edit-input]")?.focus();
    return;
  }
  if (event.target.closest("[data-shopping-cancel]")) {
    editingShoppingId = null;
    renderShoppingList();
    return;
  }
  const saveButton = event.target.closest("[data-shopping-save]");
  if (saveButton) {
    const input = shoppingList.querySelector("[data-shopping-edit-input]");
    const item = state.shoppingItems.find((entry) => entry.id === saveButton.dataset.shoppingSave);
    const name = input ? input.value.trim() : "";
    if (!item || !name) {
      showToast("Add a name before saving.");
      return;
    }
    item.name = name;
    editingShoppingId = null;
    persist();
    render();
    showToast("Shopping list updated.");
    return;
  }
  const addButton = event.target.closest("[data-shopping-to-pantry]");
  if (addButton) {
    const item = state.shoppingItems.find((entry) => entry.id === addButton.dataset.shoppingToPantry);
    if (item) openDialog({ itemName: item.name, shoppingItemId: item.id });
  }
});

shoppingList.addEventListener("keydown", (event) => {
  if (event.target.matches("[data-shopping-edit-input]")) {
    if (event.key === "Enter") {
      event.preventDefault();
      shoppingList.querySelector("[data-shopping-save]")?.click();
    } else if (event.key === "Escape") {
      editingShoppingId = null;
      renderShoppingList();
    }
  }
});

$("#activity-list").addEventListener("click", (event) => {
  const undoButton = event.target.closest("[data-undo]");
  if (undoButton) undoActivity(undoButton.dataset.undo);
});

document.addEventListener("click", (event) => {
  if (openMenuId && !event.target.closest(".item-menu-wrap")) {
    openMenuId = null;
    render();
  }
  if (!event.target.closest(".autocomplete-wrap") && !suggestionList.hidden) {
    setSuggestionsOpen(false);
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

document.querySelectorAll("[data-nav]").forEach((link) => {
  link.addEventListener("click", () => {
    document.querySelectorAll("[data-nav]").forEach((navLink) => navLink.classList.remove("active"));
    link.classList.add("active");
  });
});

$("#today-label").textContent = new Date().toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
render();
