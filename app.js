const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
if (tg) {
  tg.ready();
  tg.expand();
}

let DATA = null;
let currentTab = "modules";
let searchQuery = "";
let selectedItem = null;

const elStats = document.getElementById("statsPill");
const elContent = document.getElementById("content");
const elSearch = document.getElementById("searchInput");
const elBackdrop = document.getElementById("sheetBackdrop");

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function openBotDeepLink(text) {
  const user = (DATA && DATA.bot_username) || "yt_conveyor_studio_bot";
  const url = `https://t.me/${user}${text ? `?start=${encodeURIComponent(text)}` : ""}`;
  if (tg && tg.openTelegramLink) {
    tg.openTelegramLink(url);
  } else {
    window.open(url, "_blank", "noopener");
  }
}

function openSheet(item) {
  selectedItem = item;
  const badge = document.getElementById("sheetBadge");
  const title = document.getElementById("sheetTitle");
  const desc = document.getElementById("sheetDesc");
  const meta = document.getElementById("sheetMeta");
  const btn = document.getElementById("sheetActionBtn");

  if (item.kind === "mit_skill") {
    badge.className = `badge ${item.demo ? "badge-demo" : "badge-soft"}`;
    badge.textContent = item.demo ? "🆓 Бесплатное демо" : "🔒 Полный доступ";
    title.textContent = item.title_ru;
    desc.textContent = item.desc_ru;
    meta.innerHTML = `<strong>ID:</strong> <code>${escapeHtml(item.slug)}</code><br><strong>Лицензия:</strong> ${escapeHtml(item.license)}<br><strong>Источник:</strong> ${escapeHtml(item.source_repo)}<br><br><em>Внутри файла оригинальный SKILL.md — загрузи его в Claude / ChatGPT / Codex / Antigravity и пиши тему на русском.</em>`;
    btn.textContent = item.demo ? "Получить бесплатно в боте" : "Открыть в боте (Stars / ключ)";
  } else {
    badge.className = "badge badge-own";
    badge.textContent = `⭐ Авторская карточка (${item.lang.toUpperCase()})`;
    title.textContent = `${item.id} · ${item.title}`;
    desc.textContent = "Готовая авторская карточка с описанием, переменными, промптом и советами.";
    meta.innerHTML = `<strong>Категория:</strong> ${escapeHtml(item.category)}<br><strong>Лицензия:</strong> own (собственная разработка)`;
    btn.textContent = `Забрать ${item.id} в боте`;
  }
  elBackdrop.hidden = false;
  if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred("light");
}

function closeSheet() {
  elBackdrop.hidden = true;
  selectedItem = null;
}

function renderCard(htmlTitle, htmlDesc, badgeHtml, onClickPayload) {
  const card = document.createElement("div");
  card.className = "card";
  card.innerHTML = `
    <div>
      <p class="card-title">${escapeHtml(htmlTitle)}</p>
      <p class="card-desc">${escapeHtml(htmlDesc)}</p>
    </div>
    <div class="card-right">${badgeHtml}</div>
  `;
  card.addEventListener("click", () => openSheet(onClickPayload));
  return card;
}

function render() {
  if (!DATA) return;
  const q = searchQuery.trim().toLowerCase();
  elContent.innerHTML = "";

  if (q) {
    const ownHits = DATA.own_cards.filter(c =>
      `${c.id} ${c.title} ${c.category}`.toLowerCase().includes(q)
    );
    const skillHits = [];
    for (const m of DATA.modules) {
      for (const sk of m.skills) {
        if (`${sk.slug} ${sk.title_ru} ${sk.desc_ru} ${m.title}`.toLowerCase().includes(q)) {
          skillHits.push({ ...sk, mod_id: m.id, mod_title: m.short_title });
        }
      }
    }
    if (!ownHits.length && !skillHits.length) {
      elContent.innerHTML = `<div class="empty">Ничего не найдено по запросу «${escapeHtml(searchQuery)}».</div>`;
      return;
    }
    const grid = document.createElement("div");
    grid.className = "grid";
    for (const c of ownHits) {
      grid.appendChild(renderCard(`${c.id} · ${c.title}`, `Категория: ${c.category}`, `<span class="badge badge-own">${c.lang.toUpperCase()}</span>`, { ...c, kind: "own_card" }));
    }
    for (const sk of skillHits) {
      grid.appendChild(renderCard(sk.title_ru, `${sk.mod_title} — ${sk.desc_ru}`, sk.demo ? `<span class="badge badge-demo">🆓</span>` : `<span class="badge badge-soft">🔒</span>`, { ...sk, kind: "mit_skill" }));
    }
    elContent.appendChild(grid);
    return;
  }

  if (currentTab === "modules") {
    for (const m of DATA.modules) {
      const block = document.createElement("section");
      block.className = "module-block";
      block.innerHTML = `
        <div class="module-head">
          <h2>${escapeHtml(m.short_title)}</h2>
          <span class="badge badge-soft">${m.skills.length}</span>
        </div>
        <p class="module-desc">${escapeHtml(m.description)}</p>
      `;
      const grid = document.createElement("div");
      grid.className = "grid";
      for (const sk of m.skills) {
        grid.appendChild(renderCard(sk.title_ru, sk.desc_ru, sk.demo ? `<span class="badge badge-demo">Демо</span>` : `<span class="badge badge-soft">🔒</span>`, { ...sk, kind: "mit_skill", mod_id: m.id }));
      }
      block.appendChild(grid);
      elContent.appendChild(block);
    }
    return;
  }

  if (currentTab === "demo") {
    const grid = document.createElement("div");
    grid.className = "grid";
    for (const m of DATA.modules) {
      for (const sk of m.skills.filter(s => s.demo)) {
        grid.appendChild(renderCard(sk.title_ru, `${m.short_title} — ${sk.desc_ru}`, `<span class="badge badge-demo">🆓</span>`, { ...sk, kind: "mit_skill", mod_id: m.id }));
      }
    }
    elContent.appendChild(grid);
    return;
  }

  const lang = currentTab === "own_ru" ? "ru" : "en";
  const grid = document.createElement("div");
  grid.className = "grid";
  for (const c of DATA.own_cards.filter(x => x.lang === lang)) {
    grid.appendChild(renderCard(`${c.id} · ${c.title}`, `Категория: ${c.category}`, `<span class="badge badge-own">Own</span>`, { ...c, kind: "own_card" }));
  }
  elContent.appendChild(grid);
}

document.getElementById("tabs").addEventListener("click", (e) => {
  const btn = e.target.closest(".tab");
  if (!btn) return;
  document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
  btn.classList.add("active");
  currentTab = btn.dataset.tab;
  searchQuery = "";
  elSearch.value = "";
  render();
});

elSearch.addEventListener("input", () => {
  searchQuery = elSearch.value;
  render();
});

document.getElementById("sheetClose").addEventListener("click", closeSheet);
elBackdrop.addEventListener("click", (e) => { if (e.target === elBackdrop) closeSheet(); });
document.getElementById("openBotBtn").addEventListener("click", () => openBotDeepLink(""));

document.getElementById("sheetActionBtn").addEventListener("click", () => {
  if (!selectedItem) return;
  // Menu Button в Telegram не поддерживает tg.sendData — используем надёжный deep-link ?start=...
  const user = (DATA && DATA.bot_username) || "yt_conveyor_studio_bot";
  const payload = selectedItem.kind === "own_card"
    ? `own__${selectedItem.id}`
    : `s__${selectedItem.slug}`;
  // Ограничение Telegram start-параметра: до 64 символов (a-z, A-Z, 0-9, _, -)
  const safeParam = payload.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
  const url = `https://t.me/${user}?start=${safeParam}`;
  if (tg && tg.openTelegramLink) {
    tg.openTelegramLink(url);
    setTimeout(() => { if (tg.close) tg.close(); }, 120);
  } else {
    window.open(url, "_blank", "noopener");
  }
  closeSheet();
});

fetch("./data.json")
  .then(r => r.json())
  .then(json => {
    DATA = json;
    const s = json.stats;
    elStats.textContent = `${s.modules} модулей · ${s.mit_skills} скиллов · ${s.own_ru + s.own_en} карточек`;
    render();
  })
  .catch(() => {
    elContent.innerHTML = `<div class="empty">Не удалось загрузить каталог data.json.</div>`;
  });
