const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
if (tg) {
  tg.ready();
  tg.expand();
}

let DATA = null;
let currentTab = "youtube";
let searchQuery = "";
let selectedItem = null;
const openFolders = new Set();

const elStats = document.getElementById("statsPill");
const elContent = document.getElementById("content");
const elSearch = document.getElementById("searchInput");
const elBackdrop = document.getElementById("sheetBackdrop");

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function openBotDeepLink(startParam) {
  const user = (DATA && DATA.bot_username) || "yt_conveyor_studio_bot";
  const url = `https://t.me/${user}${startParam ? `?start=${encodeURIComponent(startParam)}` : ""}`;
  if (tg && tg.openTelegramLink) {
    tg.openTelegramLink(url);
    if (startParam) setTimeout(() => { if (tg.close) tg.close(); }, 120);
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
    meta.innerHTML =
      `<strong>ID:</strong> <code>${escapeHtml(item.slug)}</code> · <strong>Лицензия:</strong> ${escapeHtml(item.license)}<br>` +
      `<strong>Источник:</strong> ${escapeHtml(item.source_repo)}<br>` +
      `<em>В боте сразу придёт файл с русской шапкой и инструкцией запуска.</em>`;
    btn.textContent = item.demo ? "Забрать бесплатно в боте" : "Открыть в боте (Stars / ключ)";
  } else {
    badge.className = "badge badge-own";
    badge.textContent = "⭐ Авторская карточка (RU · есть EN)";
    title.textContent = `${item.id} · ${item.title}`;
    desc.textContent = "Готовая авторская карточка с описанием, переменными в [СКОБКАХ], промптом и советами.";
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

function renderCard(titleText, descText, badgeHtml, payload) {
  const card = document.createElement("div");
  card.className = "card";
  card.innerHTML = `
    <div style="min-width:0">
      <p class="card-title">${escapeHtml(titleText)}</p>
      <p class="card-desc">${escapeHtml(descText)}</p>
    </div>
    <div class="card-right">${badgeHtml}</div>
  `;
  card.addEventListener("click", () => openSheet(payload));
  return card;
}

function renderFolder(mod) {
  const folder = document.createElement("div");
  const isOpen = openFolders.has(mod.id);
  folder.className = `folder${isOpen ? " open" : ""}`;

  const head = document.createElement("button");
  head.type = "button";
  head.className = "folder-head";
  head.innerHTML = `
    <div class="folder-left">
      <div class="folder-title">📁 ${escapeHtml(mod.short_title || mod.title)}</div>
      <div class="folder-sub">${escapeHtml(mod.description)}</div>
    </div>
    <div class="folder-right">
      <span class="badge badge-soft">${mod.skills.length}</span>
      <span class="chevron">▸</span>
    </div>
  `;
  head.addEventListener("click", () => {
    if (openFolders.has(mod.id)) {
      openFolders.delete(mod.id);
      folder.classList.remove("open");
    } else {
      openFolders.add(mod.id);
      folder.classList.add("open");
    }
  });

  const body = document.createElement("div");
  body.className = "folder-body";
  for (const sk of mod.skills) {
    body.appendChild(
      renderCard(
        sk.title_ru,
        sk.desc_ru,
        sk.demo ? `<span class="badge badge-demo">Демо</span>` : `<span class="badge badge-soft">🔒</span>`,
        { ...sk, kind: "mit_skill", mod_id: mod.id }
      )
    );
  }

  folder.appendChild(head);
  folder.appendChild(body);
  return folder;
}

function render() {
  if (!DATA) return;
  const q = searchQuery.trim().toLowerCase();
  elContent.innerHTML = "";

  if (q) {
    const seen = new Set();
    const ownHits = [];
    const skillHits = [];

    // 1. Поиск по живым запросам/интентам (роблокс, 3д, 2д, клод код, монетизация и т.д.)
    for (const intent of (DATA.intents || [])) {
      if ((intent.keywords || []).some(kw => q.includes(kw) || kw.includes(q))) {
        for (const cid of (intent.own_refs || [])) {
          const c = DATA.own_cards.find(x => x.id === cid);
          if (c && !seen.has("own:" + c.id)) {
            seen.add("own:" + c.id);
            ownHits.push(c);
          }
        }
        for (const [modId, slug] of (intent.skill_refs || [])) {
          const m = DATA.modules.find(x => x.id === modId);
          const sk = m && m.skills.find(s => s.slug === slug);
          if (sk && !seen.has("sk:" + sk.slug)) {
            seen.add("sk:" + sk.slug);
            skillHits.push({ ...sk, mod_id: m.id, mod_title: m.short_title || m.title });
          }
        }
      }
    }

    // 2. Обычный поиск по названию/описанию/ID
    for (const c of DATA.own_cards) {
      if (c.lang === "ru" && !seen.has("own:" + c.id) && `${c.id} ${c.title} ${c.category}`.toLowerCase().includes(q)) {
        seen.add("own:" + c.id);
        ownHits.push(c);
      }
    }
    for (const m of DATA.modules) {
      for (const sk of m.skills) {
        if (!seen.has("sk:" + sk.slug) && `${sk.slug} ${sk.title_ru} ${sk.desc_ru} ${m.title}`.toLowerCase().includes(q)) {
          seen.add("sk:" + sk.slug);
          skillHits.push({ ...sk, mod_id: m.id, mod_title: m.short_title || m.title });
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
      grid.appendChild(renderCard(`${c.id} · ${c.title}`, `Категория: ${c.category} · есть EN`, `<span class="badge badge-own">RU</span>`, { ...c, kind: "own_card" }));
    }
    for (const sk of skillHits.slice(0, 20)) {
      grid.appendChild(renderCard(sk.title_ru, `${sk.mod_title} — ${sk.desc_ru}`, sk.demo ? `<span class="badge badge-demo">🆓</span>` : `<span class="badge badge-soft">🔒</span>`, { ...sk, kind: "mit_skill" }));
    }
    elContent.appendChild(grid);
    return;
  }

  if (currentTab === "youtube" || currentTab === "business") {
    const mods = DATA.modules.filter(m => (m.section || "youtube") === currentTab);
    for (const m of mods) {
      elContent.appendChild(renderFolder(m));
    }
    return;
  }

  if (currentTab === "demo") {
    const grid = document.createElement("div");
    grid.className = "grid";
    for (const m of DATA.modules) {
      for (const sk of m.skills.filter(s => s.demo)) {
        grid.appendChild(renderCard(sk.title_ru, `${m.short_title || m.title} — ${sk.desc_ru}`, `<span class="badge badge-demo">🆓</span>`, { ...sk, kind: "mit_skill", mod_id: m.id }));
      }
    }
    elContent.appendChild(grid);
    return;
  }

  // Мои авторские карточки RU (без дублей EN)
  const grid = document.createElement("div");
  grid.className = "grid";
  for (const c of DATA.own_cards.filter(x => x.lang === "ru")) {
    grid.appendChild(renderCard(`${c.id} · ${c.title}`, `Категория: ${c.category} · есть EN-версия`, `<span class="badge badge-own">Own</span>`, { ...c, kind: "own_card" }));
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
  const payload = selectedItem.kind === "own_card"
    ? `own__${selectedItem.id}`
    : `s__${selectedItem.slug}`;
  const safeParam = payload.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
  openBotDeepLink(safeParam);
  closeSheet();
});

fetch("./data.json")
  .then(r => r.json())
  .then(json => {
    DATA = json;
    const s = json.stats;
    elStats.textContent = `${s.modules} модулей · ${s.mit_skills} скиллов · ${s.own_ru} RU-карточек (с EN)`;
    render();
  })
  .catch(() => {
    elContent.innerHTML = `<div class="empty">Не удалось загрузить каталог data.json.</div>`;
  });
