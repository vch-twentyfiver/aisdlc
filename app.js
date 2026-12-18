/*
 * Kanban-Board mit Backlog-Ansicht
 * Reines JavaScript ohne Bibliotheken. Siehe SPEC.md.
 */
(function () {
  'use strict';

  // ---------- Konstanten ----------

  const STORAGE_KEY = 'kanban-board-v1';  // alter Speicher (vor den Spaces), nur noch zum Umziehen
  const SPACES_KEY = 'kanban-spaces-v1';  // aktueller Speicher mit allen Spaces
  const BACKLOG = 'backlog';
  const NO_PERSON = '__ohne_person__';
  const PRIORITIES = ['hoch', 'mittel', 'niedrig'];
  const PRIORITY_LABEL = { hoch: 'Hoch', mittel: 'Mittel', niedrig: 'Niedrig' };

  // Whiteboard
  const WB_TYPES = ['note', 'rect', 'ellipse', 'text'];
  const WB_TYPE_LABEL = { note: 'Notiz', rect: 'Rechteck', ellipse: 'Ellipse', text: 'Text' };
  const WB_SIZES = { note: [180, 140], rect: [180, 100], ellipse: [170, 110], text: [220, 50] };
  const WB_W = 3000;
  const WB_H = 2000;
  const WB_COLORS = {
    gelb:   { name: 'Gelb',   fill: '#fef08a', light: '#fefce8', dark: '#ca8a04' },
    orange: { name: 'Orange', fill: '#fed7aa', light: '#fff7ed', dark: '#ea580c' },
    rosa:   { name: 'Rosa',   fill: '#fbcfe8', light: '#fdf2f8', dark: '#db2777' },
    gruen:  { name: 'Grün',   fill: '#bbf7d0', light: '#f0fdf4', dark: '#16a34a' },
    blau:   { name: 'Blau',   fill: '#bfdbfe', light: '#eff6ff', dark: '#2563eb' },
    lila:   { name: 'Lila',   fill: '#ddd6fe', light: '#f5f3ff', dark: '#7c3aed' },
    grau:   { name: 'Grau',   fill: '#e5e7eb', light: '#f9fafb', dark: '#4b5563' }
  };

  // ---------- Zustand ----------

  let store = loadStore();        // alle Spaces
  let data = activeSpace().data;  // Daten des aktuellen Space
  let currentView = 'board';
  let activeFilter = null; // null = alle, NO_PERSON oder ein Personen-Schlüssel
  let editingId = null;    // ID der Karte im Bearbeiten-Dialog (null = neue Karte)
  let drag = null;         // Infos zur Karte, die gerade gezogen wird

  // ---------- DOM-Elemente ----------

  const $ = (sel) => document.querySelector(sel);
  const board = $('#board');
  const backlogList = $('#backlog-list');
  const filterChips = $('#filter-chips');
  const personList = $('#person-list');
  const toast = $('#toast');

  const cardDialog = $('#card-dialog');
  const cardForm = $('#card-form');
  const fTitle = $('#f-title');
  const fDescription = $('#f-description');
  const fAssignee = $('#f-assignee');
  const fPriority = $('#f-priority');
  const fDue = $('#f-due');
  const fLocation = $('#f-location');
  const fError = $('#f-error');
  const fDelete = $('#f-delete');

  const nameDialog = $('#name-dialog');
  const nameForm = $('#name-form');
  const nameInput = $('#name-input');
  const nameError = $('#name-error');

  // ---------- Hilfsfunktionen ----------

  /** Baut ein DOM-Element. Texte werden immer als Text eingefügt, nie als HTML. */
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [key, value] of Object.entries(attrs)) {
        if (value == null || value === false) continue;
        if (key === 'class') node.className = value;
        else if (key === 'dataset') Object.assign(node.dataset, value);
        else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
        else node.setAttribute(key, value === true ? '' : value);
      }
    }
    for (const child of children.flat()) {
      if (child != null && child !== false) node.append(child);
    }
    return node;
  }

  function newId(prefix) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function pad(n) { return String(n).padStart(2, '0'); }

  function todayStr() {
    const d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function formatDate(iso) {
    const [y, m, d] = iso.split('-');
    return d + '.' + m + '.' + y;
  }

  function cleanName(name) {
    return String(name || '').trim().replace(/\s+/g, ' ');
  }

  /** „Anna“, „anna“ und „ Anna “ ergeben denselben Schlüssel. */
  function personKey(name) {
    return cleanName(name).toLocaleLowerCase('de');
  }

  /** Feste Farbe pro Person: aus dem Namen berechnet, darum nach dem Neuladen gleich. */
  function personHue(key) {
    let hash = 0;
    for (const ch of key) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
    return hash % 360;
  }

  function reduceMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  let toastTimer = null;
  function showToast(message, isError) {
    toast.textContent = message;
    toast.classList.toggle('error', !!isError);
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), isError ? 5000 : 3000);
  }

  // ---------- Daten laden, prüfen, speichern ----------

  function defaultData() {
    return {
      version: 1,
      columns: [
        { id: newId('c'), name: 'Zu erledigen' },
        { id: newId('c'), name: 'In Arbeit' },
        { id: newId('c'), name: 'Erledigt' }
      ],
      cards: [],
      whiteboards: []
    };
  }

  function clampNum(value, min, max, fallback) {
    return Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
  }

  /** Prüft ein Whiteboard. Fehlerhafte Elemente werden weggelassen statt alles abzulehnen. */
  function validateBoard(b) {
    if (!b || typeof b.id !== 'string' || !b.id || typeof b.name !== 'string') return null;
    const ids = new Set();
    const items = [];
    for (const it of Array.isArray(b.items) ? b.items : []) {
      if (!it || typeof it.id !== 'string' || !it.id || ids.has(it.id) || !WB_TYPES.includes(it.type)) continue;
      ids.add(it.id);
      const w = clampNum(it.w, 40, WB_W, WB_SIZES[it.type][0]);
      const h = clampNum(it.h, 30, WB_H, WB_SIZES[it.type][1]);
      items.push({
        id: it.id,
        type: it.type,
        x: clampNum(it.x, 0, WB_W - w, 0),
        y: clampNum(it.y, 0, WB_H - h, 0),
        w, h,
        text: typeof it.text === 'string' ? it.text.slice(0, 2000) : '',
        color: WB_COLORS[it.color] ? it.color : 'gelb',
        cardId: typeof it.cardId === 'string' ? it.cardId : null
      });
    }
    const arrowIds = new Set();
    const arrows = [];
    for (const a of Array.isArray(b.arrows) ? b.arrows : []) {
      if (!a || typeof a.id !== 'string' || arrowIds.has(a.id) || !ids.has(a.from) || !ids.has(a.to) || a.from === a.to) continue;
      arrowIds.add(a.id);
      arrows.push({ id: a.id, from: a.from, to: a.to });
    }
    return {
      id: b.id,
      name: b.name.trim() || 'Whiteboard',
      createdAt: typeof b.createdAt === 'string' ? b.createdAt : new Date().toISOString(),
      items,
      arrows
    };
  }

  /** Prüft Daten (aus dem Speicher oder einer Import-Datei). Gibt saubere Daten oder null zurück. */
  function validateData(obj) {
    if (!obj || typeof obj !== 'object' || obj.version !== 1) return null;
    if (!Array.isArray(obj.columns) || !Array.isArray(obj.cards)) return null;

    const columnIds = new Set();
    const columns = [];
    for (const c of obj.columns) {
      if (!c || typeof c.id !== 'string' || !c.id || c.id === BACKLOG) return null;
      if (typeof c.name !== 'string' || columnIds.has(c.id)) return null;
      columnIds.add(c.id);
      columns.push({ id: c.id, name: c.name.trim() || 'Ohne Namen' });
    }

    const cardIds = new Set();
    const cards = [];
    for (const k of obj.cards) {
      if (!k || typeof k.id !== 'string' || !k.id || cardIds.has(k.id)) return null;
      if (typeof k.title !== 'string' || !k.title.trim()) return null;
      if (k.location !== BACKLOG && !columnIds.has(k.location)) return null;
      cardIds.add(k.id);
      cards.push({
        id: k.id,
        title: k.title.trim(),
        description: typeof k.description === 'string' ? k.description : '',
        assignee: typeof k.assignee === 'string' ? cleanName(k.assignee) : '',
        priority: PRIORITIES.includes(k.priority) ? k.priority : 'mittel',
        due: typeof k.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k.due) ? k.due : null,
        location: k.location,
        order: Number.isFinite(k.order) ? k.order : 0,
        createdAt: typeof k.createdAt === 'string' ? k.createdAt : new Date().toISOString(),
        doneAt: typeof k.doneAt === 'string' ? k.doneAt : null
      });
    }

    // Whiteboards sind optional, damit ältere Exporte gültig bleiben
    const boardIds = new Set();
    const whiteboards = [];
    for (const b of Array.isArray(obj.whiteboards) ? obj.whiteboards : []) {
      const board = validateBoard(b);
      if (board && !boardIds.has(board.id)) {
        boardIds.add(board.id);
        whiteboards.push(board);
      }
    }
    return { version: 1, columns, cards, whiteboards };
  }

  // ---------- Spaces: jeder Space hat eigene Spalten, Karten und Whiteboards ----------

  function newSpace(name, spaceData) {
    return { id: newId('s'), name, createdAt: new Date().toISOString(), data: spaceData };
  }

  /** Prüft den gesamten Speicher mit allen Spaces. Kaputte Spaces werden weggelassen. */
  function validateStore(obj) {
    if (!obj || obj.version !== 2 || !Array.isArray(obj.spaces)) return null;
    const ids = new Set();
    const spaces = [];
    for (const s of obj.spaces) {
      if (!s || typeof s.id !== 'string' || !s.id || ids.has(s.id) || typeof s.name !== 'string') continue;
      const spaceData = validateData(s.data);
      if (!spaceData) continue;
      ids.add(s.id);
      spaces.push({
        id: s.id,
        name: s.name.trim() || 'Ohne Namen',
        createdAt: typeof s.createdAt === 'string' ? s.createdAt : new Date().toISOString(),
        data: spaceData
      });
    }
    if (!spaces.length) return null;
    return { version: 2, activeSpaceId: ids.has(obj.activeSpaceId) ? obj.activeSpaceId : spaces[0].id, spaces };
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(SPACES_KEY);
      if (raw) {
        const parsed = validateStore(JSON.parse(raw));
        if (parsed) return parsed;
      }
    } catch (e) { /* kaputte Daten: neu beginnen */ }

    // Umzug: Daten aus der Zeit vor den Spaces werden zum ersten Space.
    // Der alte Eintrag bleibt als Sicherung im Browser liegen.
    let oldData = null;
    try {
      const old = localStorage.getItem(STORAGE_KEY);
      if (old) oldData = validateData(JSON.parse(old));
    } catch (e) { oldData = null; }

    const space = newSpace('Mein Projekt', oldData || defaultData());
    const fresh = { version: 2, activeSpaceId: space.id, spaces: [space] };
    try { localStorage.setItem(SPACES_KEY, JSON.stringify(fresh)); } catch (e) { /* ignorieren */ }
    return fresh;
  }

  function activeSpace() {
    return store.spaces.find((s) => s.id === store.activeSpaceId) || store.spaces[0];
  }

  function saveData() {
    syncDone();
    const space = activeSpace();
    space.data = data;
    store.activeSpaceId = space.id;
    try {
      localStorage.setItem(SPACES_KEY, JSON.stringify(store));
    } catch (e) {
      showToast('Speichern im Browser ist fehlgeschlagen. Bitte exportieren Sie Ihre Daten.', true);
    }
  }

  // ---------- Daten-Abfragen und Änderungen ----------

  function findCard(id) { return data.cards.find((c) => c.id === id); }
  function findColumn(id) { return data.columns.find((c) => c.id === id); }

  function cardsIn(location) {
    return data.cards.filter((c) => c.location === location).sort((a, b) => a.order - b.order);
  }

  function nextOrder(location) {
    return data.cards.reduce((max, c) => (c.location === location ? Math.max(max, c.order + 1) : max), 0);
  }

  function renumber(location) {
    cardsIn(location).forEach((c, i) => { c.order = i; });
  }

  /** Legt eine Karte an Position „index“ in „location“. */
  function moveCard(id, location, index) {
    const card = findCard(id);
    if (!card) return;
    const from = card.location;
    const list = cardsIn(location).filter((c) => c.id !== id);
    index = Math.max(0, Math.min(index, list.length));
    list.splice(index, 0, card);
    card.location = location;
    list.forEach((c, i) => { c.order = i; });
    if (from !== location) renumber(from);
  }

  /** „Erledigt“ heißt: Die Karte liegt in der letzten Spalte des Boards. */
  function isDone(card) {
    const last = data.columns[data.columns.length - 1];
    return !!last && card.location === last.id;
  }

  function isOverdue(card) {
    if (!card.due || isDone(card)) return false;
    return card.due < todayStr();
  }

  /** Merkt sich, seit wann eine Karte erledigt ist (für den Verlauf im Reporting). */
  function syncDone() {
    const now = new Date().toISOString();
    for (const card of data.cards) {
      if (isDone(card)) { if (!card.doneAt) card.doneAt = now; }
      else card.doneAt = null;
    }
  }

  function matchesFilter(card) {
    if (activeFilter === null) return true;
    return (card.assignee ? personKey(card.assignee) : NO_PERSON) === activeFilter;
  }

  /** Alle Personen aus den Karten: Schlüssel → erste Schreibweise. */
  function getPersons() {
    const persons = new Map();
    const byAge = [...data.cards].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
    for (const card of byAge) {
      if (!card.assignee) continue;
      const key = personKey(card.assignee);
      if (!persons.has(key)) persons.set(key, card.assignee);
    }
    return persons;
  }

  function backlogSort(a, b) {
    const p = PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority);
    if (p !== 0) return p;
    if (a.due !== b.due) {
      if (!a.due) return 1;
      if (!b.due) return -1;
      return a.due < b.due ? -1 : 1;
    }
    return a.createdAt < b.createdAt ? -1 : 1;
  }

  // ---------- Anzeige ----------

  function render() {
    const persons = getPersons();
    // Filter aufheben, wenn es die gefilterte Person nicht mehr gibt
    if (activeFilter === NO_PERSON && !data.cards.some((c) => !c.assignee)) activeFilter = null;
    if (activeFilter && activeFilter !== NO_PERSON && !persons.has(activeFilter)) activeFilter = null;

    renderFilterBar(persons);
    renderBoard(persons);
    renderBacklog(persons);
    renderPersonList(persons);
    renderView();
    applyFilter(); // zeichnet auch das Reporting
  }

  function renderView() {
    for (const view of ['board', 'backlog', 'report', 'whiteboard']) {
      $('#view-' + view).hidden = currentView !== view;
      $('#tab-' + view).setAttribute('aria-selected', String(currentView === view));
    }
    document.body.dataset.view = currentView;
    $('#backlog-tab-count').textContent = String(cardsIn(BACKLOG).length);
    hideTooltip();
    if (currentView === 'whiteboard') {
      ensureBoard();
      renderWhiteboard();
    }
  }

  function personChip(card, persons) {
    if (!card.assignee) return null;
    const key = personKey(card.assignee);
    return el('span', { class: 'person-chip', style: '--hue:' + personHue(key) }, persons.get(key) || card.assignee);
  }

  function cardMeta(card, persons) {
    const overdue = isOverdue(card);
    return el('div', { class: 'card-meta' },
      el('span', { class: 'prio-badge prio-' + card.priority, title: 'Priorität' }, PRIORITY_LABEL[card.priority]),
      personChip(card, persons),
      card.due ? el('span', { class: 'due' + (overdue ? ' is-overdue' : '') },
        (overdue ? 'Überfällig: ' : 'Fällig: ') + formatDate(card.due)) : null
    );
  }

  /** Gemeinsame Merkmale für Board-Karten und Backlog-Zeilen (für Filter und Farben). */
  function cardAttrs(card, baseClass) {
    const key = card.assignee ? personKey(card.assignee) : NO_PERSON;
    return {
      class: baseClass + ' prio-' + card.priority + (isOverdue(card) ? ' overdue' : ''),
      dataset: { cardId: card.id, person: key },
      style: card.assignee ? '--hue:' + personHue(key) : null
    };
  }

  function openOnKey(e, id) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openCardDialog(id);
    }
  }

  function renderBoard(persons) {
    board.replaceChildren();
    const lastIndex = data.columns.length - 1;

    data.columns.forEach((col, i) => {
      const cards = cardsIn(col.id);
      const list = el('div', { class: 'card-list' }, cards.map((card) => boardCard(card, persons)));
      if (!cards.length) list.append(el('p', { class: 'empty-hint' }, 'Noch keine Karten'));

      board.append(el('section', { class: 'column', dataset: { columnId: col.id }, 'aria-label': 'Spalte ' + col.name },
        el('header', { class: 'column-header' },
          el('h2', { class: 'column-title', title: col.name }, col.name),
          el('span', { class: 'count', title: cards.length + ' Karten' }, String(cards.length)),
          el('div', { class: 'column-actions' },
            iconButton('✎', 'Spalte „' + col.name + '“ umbenennen', () => renameColumn(col.id)),
            iconButton('◀', 'Spalte „' + col.name + '“ nach links', () => moveColumn(col.id, -1), i === 0),
            iconButton('▶', 'Spalte „' + col.name + '“ nach rechts', () => moveColumn(col.id, 1), i === lastIndex),
            iconButton('✕', 'Spalte „' + col.name + '“ löschen', () => deleteColumn(col.id))
          )
        ),
        list
      ));
    });

    board.append(el('button', { type: 'button', class: 'add-column', onclick: addColumn }, '+ Spalte'));
  }

  function iconButton(symbol, label, onClick, disabled) {
    return el('button', {
      type: 'button', class: 'icon-btn', title: label, 'aria-label': label,
      disabled: !!disabled, onclick: onClick
    }, symbol);
  }

  function boardCard(card, persons) {
    const attrs = cardAttrs(card, 'card');
    return el('article', Object.assign(attrs, {
      tabindex: '0',
      draggable: 'true',
      'aria-label': card.title + ', Priorität ' + PRIORITY_LABEL[card.priority],
      onclick: () => openCardDialog(card.id),
      onkeydown: (e) => openOnKey(e, card.id),
      ondragstart: (e) => onDragStart(e, card.id),
      ondragend: onDragEnd
    }),
      el('div', { class: 'card-title' }, card.title),
      cardMeta(card, persons)
    );
  }

  function renderBacklog(persons) {
    const items = cardsIn(BACKLOG).sort(backlogSort);
    $('#backlog-count').textContent = items.length === 1 ? '1 Aufgabe' : items.length + ' Aufgaben';
    backlogList.replaceChildren();

    if (!items.length) {
      backlogList.append(el('li', { class: 'empty-hint' },
        'Das Backlog ist leer. Legen Sie mit „+ Neue Aufgabe“ eine Aufgabe an.'));
      return;
    }

    for (const card of items) {
      const firstLine = card.description.split('\n')[0].trim();
      backlogList.append(el('li', cardAttrs(card, 'backlog-item'),
        el('div', {
          class: 'backlog-main',
          tabindex: '0',
          role: 'button',
          'aria-label': card.title + ' bearbeiten',
          onclick: () => openCardDialog(card.id),
          onkeydown: (e) => openOnKey(e, card.id)
        },
          el('div', { class: 'card-title' }, card.title),
          firstLine ? el('p', { class: 'backlog-desc' }, firstLine) : null,
          cardMeta(card, persons)
        ),
        el('button', {
          type: 'button', class: 'btn small',
          'aria-label': '„' + card.title + '“ aufs Board legen',
          onclick: () => moveToBoard(card.id)
        }, 'Aufs Board →')
      ));
    }
  }

  function renderPersonList(persons) {
    personList.replaceChildren(...[...persons.values()].map((name) => el('option', { value: name })));
  }

  // ---------- Filter nach Person (Highlight 2) ----------

  function renderFilterBar(persons) {
    filterChips.replaceChildren();
    filterChips.append(filterButton('Alle', null));
    [...persons.entries()]
      .sort((a, b) => a[1].localeCompare(b[1], 'de'))
      .forEach(([key, name]) => filterChips.append(filterButton(name, key, personHue(key))));
    if (data.cards.some((c) => !c.assignee)) filterChips.append(filterButton('Ohne Person', NO_PERSON));
  }

  function filterButton(label, key, hue) {
    return el('button', {
      type: 'button',
      class: 'filter-chip' + (hue != null ? ' person' : ''),
      style: hue != null ? '--hue:' + hue : null,
      dataset: { filter: key === null ? '' : key },
      onclick: () => {
        activeFilter = key === null || activeFilter === key ? null : key;
        applyFilter();
      }
    }, label);
  }

  /** Setzt nur Klassen um, damit das Ein- und Ausblenden weich animiert wird. */
  function applyFilter() {
    for (const btn of filterChips.children) {
      const key = btn.dataset.filter || null;
      const active = key === activeFilter;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    for (const node of document.querySelectorAll('[data-card-id]')) {
      const match = activeFilter === null || node.dataset.person === activeFilter;
      node.classList.toggle('dimmed', !match);
      node.classList.toggle('highlighted', activeFilter !== null && match);
    }
    renderReport();
  }

  // ---------- Reporting ----------

  const reportRoot = $('#report');
  const tooltip = $('#chart-tooltip');
  const tableViews = new Set(); // Bereiche, die gerade als Tabelle gezeigt werden

  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function pct(n, total) { return total ? Math.round((n / total) * 100) + ' %' : '0 %'; }

  /** Breite eines waagerechten Balkens; 48px bleiben rechts frei für die Zahl. */
  function barWidth(fraction) { return 'width: calc((100% - 48px) * ' + fraction.toFixed(4) + ')'; }

  function renderReport() {
    const persons = getPersons();
    const cards = data.cards.filter(matchesFilter);
    const lastCol = data.columns[data.columns.length - 1];
    const focused = document.activeElement;
    const focusedToggle = focused && reportRoot.contains(focused) ? focused.dataset.toggle : null;
    hideTooltip();

    const filterName = activeFilter === NO_PERSON ? 'Ohne Person' : persons.get(activeFilter);

    reportRoot.replaceChildren(
      el('div', { class: 'report-head' },
        el('h2', null, 'Reporting'),
        el('p', null, lastCol
          ? 'Als erledigt zählen Karten in der letzten Spalte („' + lastCol.name + '“).'
          : 'Das Board hat keine Spalte, darum zählt keine Karte als erledigt.'),
        activeFilter !== null
          ? el('span', { class: 'report-filter-note' },
            'Gefiltert nach: ' + filterName + '. „Arbeit pro Person“ zeigt immer alle.')
          : null
      ),
      reportTiles(cards),
      el('div', { class: 'panel-grid' }, locationPanel(cards), personPanel(persons)),
      weekPanel(cards)
    );

    if (focusedToggle) {
      const btn = reportRoot.querySelector('[data-toggle="' + focusedToggle + '"]');
      if (btn) btn.focus();
    }
  }

  function reportTiles(cards) {
    const backlog = cards.filter((c) => c.location === BACKLOG).length;
    const done = cards.filter(isDone).length;
    const overdue = cards.filter(isOverdue).length;
    return el('div', { class: 'tiles' },
      tile('Aufgaben gesamt', cards.length),
      tile('Im Backlog', backlog),
      tile('Auf dem Board, offen', cards.length - backlog - done),
      tile('Erledigt', done, cards.length ? pct(done, cards.length) + ' aller Aufgaben' : null),
      tile([el('span', { class: 'status-icon', 'aria-hidden': 'true' }, '⚠ '), 'Überfällig'], overdue,
        overdue ? 'Fälligkeitsdatum überschritten' : 'Nichts überfällig')
    );
  }

  function tile(label, value, note) {
    return el('div', { class: 'tile' },
      el('div', { class: 'tile-label' }, label),
      el('div', { class: 'tile-value' }, String(value)),
      note ? el('div', { class: 'tile-note' }, note) : null
    );
  }

  /** Ein Bereich mit Überschrift und Umschalter zwischen Diagramm und Tabelle. */
  function panel(id, title, subtitle, legendNode, chart, tableNode) {
    const showTable = tableViews.has(id);
    return el('section', { class: 'panel', 'aria-labelledby': 'panel-' + id },
      el('div', { class: 'panel-head' },
        el('div', null,
          el('h3', { id: 'panel-' + id }, title),
          subtitle ? el('p', null, subtitle) : null
        ),
        el('button', {
          type: 'button', class: 'btn small', dataset: { toggle: id }, 'aria-pressed': String(showTable),
          onclick: () => {
            if (tableViews.has(id)) tableViews.delete(id); else tableViews.add(id);
            renderReport();
          }
        }, showTable ? 'Als Diagramm' : 'Als Tabelle')
      ),
      showTable ? tableNode : [legendNode, chart]
    );
  }

  function legend(items) {
    return el('div', { class: 'legend' }, items.map(([cls, label]) =>
      el('span', { class: 'legend-item' }, el('span', { class: 'swatch ' + cls, 'aria-hidden': 'true' }), label)));
  }

  function dataTable(headers, rows) {
    return el('table', { class: 'data-table' },
      el('thead', null, el('tr', null, headers.map((h, i) => el('th', { scope: 'col', class: i ? 'num' : null }, h)))),
      el('tbody', null, rows.map((row) => el('tr', null, row.map((value, i) => (i
        ? el('td', { class: 'num' }, String(value))
        : el('th', { scope: 'row' }, value))))))
    );
  }

  function tipAttrs(text, cls, style) {
    return { class: cls, style, tabindex: '0', 'data-tip': text, 'aria-label': text };
  }

  // Diagramm 1: Karten pro Ort
  function locationPanel(cards) {
    const rows = [{ name: 'Backlog', n: cards.filter((c) => c.location === BACKLOG).length }]
      .concat(data.columns.map((col) => ({ name: col.name, n: cards.filter((c) => c.location === col.id).length })));
    const total = cards.length;
    const max = Math.max(1, ...rows.map((r) => r.n));

    const chart = total === 0
      ? el('p', { class: 'chart-empty' }, 'Noch keine Aufgaben.')
      : el('div', { class: 'hbar-chart' }, rows.map((r) => el('div', { class: 'hbar-row' },
        el('div', { class: 'hbar-label', title: r.name }, r.name),
        el('div', { class: 'hbar-track' },
          r.n ? el('div', tipAttrs(r.name + ': ' + plural(r.n, 'Karte', 'Karten') + ' (' + pct(r.n, total) + ')',
            'hbar', barWidth(r.n / max))) : null,
          el('span', { class: 'hbar-value' }, String(r.n))
        )
      )));

    return panel('orte', 'Karten pro Ort', 'Wo liegen die Aufgaben gerade? Zeigt Staus auf einen Blick.',
      null, chart, dataTable(['Ort', 'Karten', 'Anteil'], rows.map((r) => [r.name, r.n, pct(r.n, total)])));
  }

  // Diagramm 2: Arbeit pro Person
  function personStats(key, name) {
    const cards = data.cards.filter((c) => (c.assignee ? personKey(c.assignee) : NO_PERSON) === key);
    const done = cards.filter(isDone).length;
    return { key, name, open: cards.length - done, done, overdue: cards.filter(isOverdue).length };
  }

  function personPanel(persons) {
    const rows = [...persons.entries()].map(([key, name]) => personStats(key, name));
    if (data.cards.some((c) => !c.assignee)) rows.push(personStats(NO_PERSON, 'Ohne Person'));
    rows.sort((a, b) => (b.open + b.done) - (a.open + a.done) || a.name.localeCompare(b.name, 'de'));
    const max = Math.max(1, ...rows.map((r) => r.open + r.done));

    const chart = rows.length === 0
      ? el('p', { class: 'chart-empty' }, 'Noch keine Aufgaben.')
      : el('div', { class: 'hbar-chart' }, rows.map((r) => {
        const total = r.open + r.done;
        return el('div', { class: 'hbar-row' },
          el('div', { class: 'hbar-label' + (activeFilter === r.key ? ' active' : ''), title: r.name },
            r.name,
            r.overdue ? el('span', { class: 'hbar-sub' },
              el('span', { class: 'status-icon', 'aria-hidden': 'true' }, '⚠ '), r.overdue + ' überfällig') : null
          ),
          el('div', { class: 'hbar-track' },
            el('div', { class: 'stack', style: barWidth(total / max) },
              r.open ? el('div', tipAttrs(r.name + ': ' + r.open + ' offen', 'stack-seg seg-1', 'flex: ' + r.open + ' 1 0')) : null,
              r.done ? el('div', tipAttrs(r.name + ': ' + r.done + ' erledigt', 'stack-seg seg-2', 'flex: ' + r.done + ' 1 0')) : null
            ),
            el('span', { class: 'hbar-value' }, String(total))
          )
        );
      }));

    return panel('personen', 'Arbeit pro Person', 'Offen heißt: im Backlog oder auf dem Board, aber noch nicht erledigt.',
      legend([['sw-1', 'Offen'], ['sw-2', 'Erledigt']]), chart,
      dataTable(['Person', 'Offen', 'Erledigt', 'Überfällig', 'Gesamt'],
        rows.map((r) => [r.name, r.open, r.done, r.overdue, r.open + r.done])));
  }

  // Diagramm 3: Verlauf über die Zeit
  function isoWeek(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  }

  function shortDate(d) { return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.'; }

  /** Die letzten n Kalenderwochen (Montag bis Sonntag), die aktuelle zuletzt. */
  function lastWeeks(n) {
    const now = new Date();
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    const weeks = [];
    for (let i = n - 1; i >= 0; i--) {
      const start = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 7 * i);
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);
      const sunday = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
      weeks.push({ start, end, label: 'KW ' + isoWeek(start), range: shortDate(start) + '–' + shortDate(sunday) });
    }
    return weeks;
  }

  function inWeek(iso, week) {
    const t = new Date(iso);
    return t >= week.start && t < week.end;
  }

  /** Runde Achsenschritte: 1, 2, 5, 10, 20, … */
  function niceScale(max) {
    const raw = Math.max(max, 4) / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw);
    return { step, top: Math.max(step, Math.ceil(max / step) * step) };
  }

  function columnBar(value, top, cls, text) {
    return value
      ? el('div', tipAttrs(text, 'col ' + cls, 'height:' + ((value / top) * 100).toFixed(2) + '%'))
      : el('div', { class: 'col', 'aria-hidden': 'true' }); // hält den Platz frei
  }

  function weekPanel(cards) {
    const weeks = lastWeeks(8).map((w) => Object.assign(w, {
      created: cards.filter((c) => inWeek(c.createdAt, w)).length,
      done: cards.filter((c) => c.doneAt && inWeek(c.doneAt, w)).length
    }));
    const { step, top } = niceScale(Math.max(...weeks.map((w) => Math.max(w.created, w.done))));
    const ticks = [];
    for (let v = 0; v <= top; v += step) ticks.push(v);
    const at = (v) => 'bottom:' + ((v / top) * 100).toFixed(2) + '%';

    const chart = el('div', { class: 'col-chart', role: 'group', 'aria-label': 'Angelegte und erledigte Aufgaben pro Woche' },
      el('div', { class: 'col-axis', 'aria-hidden': 'true' }, ticks.map((v) => el('span', { style: at(v) }, String(v)))),
      el('div', { class: 'col-plot' },
        ticks.filter((v) => v > 0).map((v) => el('div', { class: 'gridline', style: at(v) })),
        el('div', { class: 'col-groups' }, weeks.map((w) => el('div', { class: 'col-group' },
          columnBar(w.created, top, 'seg-1', w.label + ' (' + w.range + '): ' + plural(w.created, 'Aufgabe', 'Aufgaben') + ' angelegt'),
          columnBar(w.done, top, 'seg-2', w.label + ' (' + w.range + '): ' + plural(w.done, 'Aufgabe', 'Aufgaben') + ' erledigt')
        )))
      ),
      el('div', { class: 'col-xlabels', 'aria-hidden': 'true' },
        weeks.map((w, i) => el('span', { class: i === weeks.length - 1 ? 'current' : null }, w.label)))
    );

    return panel('verlauf', 'Verlauf der letzten 8 Wochen',
      'Angelegte und erledigte Aufgaben pro Kalenderwoche. Das Erledigt-Datum wird seit Einführung des Reportings mitgeschrieben.',
      legend([['sw-1', 'Angelegt'], ['sw-2', 'Erledigt']]), chart,
      dataTable(['Woche', 'Angelegt', 'Erledigt'], weeks.map((w) => [w.label + ' (' + w.range + ')', w.created, w.done])));
  }

  // Hinweise beim Zeigen mit der Maus oder beim Fokus mit der Tastatur
  function showTooltip(text, x, y) {
    tooltip.textContent = text;
    tooltip.hidden = false;
    const r = tooltip.getBoundingClientRect();
    let left = x + 12;
    let top = y - r.height - 12;
    if (left + r.width > window.innerWidth - 8) left = x - r.width - 12;
    if (top < 8) top = y + 16;
    tooltip.style.left = Math.max(8, left) + 'px';
    tooltip.style.top = top + 'px';
  }

  function hideTooltip() { tooltip.hidden = true; }

  reportRoot.addEventListener('mousemove', (e) => {
    const target = e.target.closest('[data-tip]');
    if (target) showTooltip(target.dataset.tip, e.clientX, e.clientY);
    else hideTooltip();
  });
  reportRoot.addEventListener('mouseleave', hideTooltip);
  reportRoot.addEventListener('focusin', (e) => {
    const target = e.target.closest('[data-tip]');
    if (!target) return;
    const r = target.getBoundingClientRect();
    showTooltip(target.dataset.tip, r.left + r.width / 2, r.top);
  });
  reportRoot.addEventListener('focusout', hideTooltip);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTooltip(); });

  // ---------- Assistent (ohne KI, feste Fragemuster) ----------

  const fab = $('#assistant-fab');
  const assistantPanel = $('#assistant-panel');
  const assistantLog = $('#assistant-log');
  const assistantSuggestions = $('#assistant-suggestions');
  const assistantForm = $('#assistant-form');
  const assistantInput = $('#assistant-input');
  const MAX_LISTED = 8;
  let assistantGreeted = false;

  /** Vereinfacht Text für den Vergleich: klein, ohne Umlaute und Satzzeichen. */
  function norm(text) {
    return String(text).toLocaleLowerCase('de')
      .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, ' ').trim();
  }

  /** Kommt das Wort oder die Wortgruppe als Ganzes im Text vor? (beides schon vereinfacht) */
  function hasWords(text, phrase) {
    return phrase !== '' && (' ' + text + ' ').includes(' ' + phrase + ' ');
  }

  function locationName(card) {
    if (card.location === BACKLOG) return 'Backlog';
    const col = findColumn(card.location);
    return col ? col.name : '?';
  }

  function byDue(a, b) {
    if (a.due === b.due) return 0;
    if (!a.due) return 1;
    if (!b.due) return -1;
    return a.due < b.due ? -1 : 1;
  }

  function cardOwnerKey(card) { return card.assignee ? personKey(card.assignee) : NO_PERSON; }

  function helpText() {
    const persons = [...getPersons().values()];
    const name = persons[0] || 'Anna';
    const col = data.columns[1] || data.columns[0];
    return 'Ich beantworte Fragen zu Ihrem Board, zum Beispiel:\n' +
      '• Was ist überfällig?\n' +
      '• Was hat ' + name + ' offen?\n' +
      (col ? '• Was liegt in „' + col.name + '“?\n' : '') +
      '• Was ist im Backlog am wichtigsten?\n' +
      '• Was ist diese Woche fällig?\n' +
      '• Was ist erledigt?\n' +
      '• Wie ist der Stand?\n' +
      '• Suche Startseite\n' +
      'Klicken Sie auf eine Aufgabe in meiner Antwort, um sie zu öffnen.';
  }

  /** Sucht die passende Antwort. Gibt { text, cards } zurück. */
  function answer(question) {
    const q = norm(question);
    const persons = getPersons();
    const today = todayStr();

    if (!q) return { text: 'Bitte geben Sie eine Frage ein.' };
    if (/^(hallo|hi|hey|moin|servus|guten (morgen|tag|abend))( |$)/.test(q)) {
      return { text: 'Hallo! Fragen Sie mich etwas zu Ihrem Board, zum Beispiel „Was ist überfällig?“.' };
    }
    if (/(^| )danke/.test(q)) return { text: 'Gern geschehen!' };
    if (/hilfe|was kannst|was kann ich|wie funktioniert|befehle/.test(q)) return { text: helpText() };

    const wantsOverdue = /ueberfaellig|verspaetet|zu spaet|verpasst|ueberzogen/.test(q);
    const wantsDone = /erledigt|fertig|geschafft|abgeschlossen/.test(q);

    // 1. Fragen zu einer Person
    let who = null;
    if (/ohne person|niemand|nicht zugewiesen|unzugewiesen|keine person|ohne zustaendig/.test(q)) {
      who = NO_PERSON;
    } else {
      const keys = [...persons.keys()].sort((a, b) => b.length - a.length);
      who = keys.find((key) => hasWords(q, norm(key)) || hasWords(q, norm(key) + 's')) || null;
    }
    if (who) {
      const label = who === NO_PERSON ? 'Ohne zuständige Person' : persons.get(who);
      const mine = data.cards.filter((c) => cardOwnerKey(c) === who);
      if (wantsOverdue) {
        const list = mine.filter(isOverdue).sort(byDue);
        return { text: label + ': ' + (list.length ? plural(list.length, 'Aufgabe', 'Aufgaben') + ' überfällig.' : 'nichts überfällig.'), cards: list };
      }
      if (wantsDone) {
        const list = mine.filter(isDone);
        return { text: label + ': ' + (list.length ? list.length + ' erledigt.' : 'noch nichts erledigt.'), cards: list };
      }
      const open = mine.filter((c) => !isDone(c)).sort(backlogSort);
      const overdue = mine.filter(isOverdue).length;
      return {
        text: label + ': ' + open.length + ' offen, ' + (mine.length - open.length) + ' erledigt' +
          (overdue ? ', davon ' + overdue + ' überfällig' : '') + '.' + (open.length ? '\nDie offenen Aufgaben:' : ''),
        cards: open
      };
    }

    // 2. Überfällige Aufgaben
    if (wantsOverdue) {
      const list = data.cards.filter(isOverdue).sort(byDue);
      return list.length
        ? { text: plural(list.length, 'Aufgabe ist', 'Aufgaben sind') + ' überfällig:', cards: list }
        : { text: 'Es ist nichts überfällig. Gut gemacht!' };
    }

    // 3. Suche nach Text
    const search = q.match(/^(suche?|finde|wo ist|wo liegt|gibt es)( nach)?( die| den| das| eine?n?)?( aufgabe| karte)? (.+)$/);
    if (search) {
      const term = search[5];
      // Für die Antwort den Begriff so zeigen, wie er eingetippt wurde
      const typed = question.replace(/[?!.„“"]/g, ' ').trim().split(/\s+/).slice(-term.split(' ').length).join(' ');
      const list = data.cards.filter((c) => norm(c.title + ' ' + c.description).includes(term));
      return list.length
        ? { text: 'Zu „' + typed + '“ habe ich ' + plural(list.length, 'Aufgabe', 'Aufgaben') + ' gefunden:', cards: list }
        : { text: 'Zu „' + typed + '“ habe ich keine Aufgabe gefunden.' };
    }

    // 4. Fragen zu einer Spalte
    const columns = [...data.columns].sort((a, b) => b.name.length - a.name.length);
    const col = columns.find((c) => hasWords(q, norm(c.name)));
    if (col) {
      const list = cardsIn(col.id);
      return {
        text: 'In „' + col.name + '“ ' + (list.length === 1 ? 'liegt ' : 'liegen ') + plural(list.length, 'Karte', 'Karten') + (list.length ? ':' : '.'),
        cards: list
      };
    }

    // 5. Backlog und Priorität
    if (/backlog|als naechstes|naechste aufgabe|wichtigste|prioritaet|was sollen wir|was soll ich/.test(q)) {
      const list = cardsIn(BACKLOG).sort(backlogSort);
      return list.length
        ? { text: 'Im Backlog ' + (list.length === 1 ? 'liegt ' : 'liegen ') + plural(list.length, 'Aufgabe', 'Aufgaben') + '. Am wichtigsten:', cards: list.slice(0, 5) }
        : { text: 'Das Backlog ist leer.' };
    }

    // 6. Bald fällig
    if (/diese woche|naechste woche|bald|faellig|deadline|termin|frist/.test(q)) {
      const end = new Date();
      end.setDate(end.getDate() + 7);
      const limit = end.getFullYear() + '-' + pad(end.getMonth() + 1) + '-' + pad(end.getDate());
      const list = data.cards.filter((c) => c.due && !isDone(c) && c.due >= today && c.due <= limit).sort(byDue);
      return list.length
        ? { text: 'In den nächsten 7 Tagen ' + (list.length === 1 ? 'ist ' : 'sind ') + plural(list.length, 'Aufgabe', 'Aufgaben') + ' fällig:', cards: list }
        : { text: 'In den nächsten 7 Tagen ist nichts fällig.' };
    }

    // 7. Erledigtes
    if (wantsDone) {
      const list = data.cards.filter(isDone).sort((a, b) => ((a.doneAt || '') < (b.doneAt || '') ? 1 : -1));
      return {
        text: list.length + ' von ' + plural(data.cards.length, 'Aufgabe', 'Aufgaben') + ' erledigt (' + pct(list.length, data.cards.length) + ').' +
          (list.length ? '\nZuletzt erledigt:' : ''),
        cards: list
      };
    }

    // 8. Überblick
    if (/wie viele|anzahl|ueberblick|stand|status|zusammenfassung|wie laeuft|insgesamt|statistik/.test(q)) {
      const total = data.cards.length;
      const backlog = cardsIn(BACKLOG).length;
      const done = data.cards.filter(isDone).length;
      const overdue = data.cards.filter(isOverdue).length;
      return {
        text: 'Aktueller Stand:\n' +
          '• ' + plural(total, 'Aufgabe', 'Aufgaben') + ' insgesamt\n' +
          '• ' + backlog + ' im Backlog\n' +
          '• ' + (total - backlog - done) + ' offen auf dem Board\n' +
          '• ' + done + ' erledigt (' + pct(done, total) + ')\n' +
          '• ' + overdue + ' überfällig' +
          (overdue ? '\nFragen Sie „Was ist überfällig?“ für Details.' : '')
      };
    }

    return { text: 'Das habe ich leider nicht verstanden. Probieren Sie einen Vorschlag unten oder schreiben Sie „Hilfe“.' };
  }

  function cardSummary(card) {
    const persons = getPersons();
    const overdue = isOverdue(card);
    return el('span', { class: 'msg-card-meta' },
      [
        card.assignee ? persons.get(personKey(card.assignee)) || card.assignee : 'ohne Person',
        PRIORITY_LABEL[card.priority],
        locationName(card)
      ].join(' · '),
      card.due ? el('span', { class: overdue ? 'is-overdue' : null }, ' · ' + (overdue ? 'überfällig seit ' : 'fällig ') + formatDate(card.due)) : null
    );
  }

  function addMessage(who, text, cards) {
    const msg = el('div', { class: 'msg msg-' + who }, el('p', null, text));
    if (cards && cards.length) {
      msg.append(el('ul', { class: 'msg-cards' }, cards.slice(0, MAX_LISTED).map((card) => el('li', null,
        el('button', {
          type: 'button',
          class: 'msg-card prio-' + card.priority,
          'aria-label': card.title + ' öffnen',
          onclick: () => openCardDialog(card.id)
        }, el('span', { class: 'msg-card-title' }, card.title), cardSummary(card))
      ))));
      if (cards.length > MAX_LISTED) msg.append(el('p', { class: 'msg-more' }, '… und ' + (cards.length - MAX_LISTED) + ' weitere.'));
    }
    assistantLog.append(msg);
    assistantLog.scrollTop = assistantLog.scrollHeight;
  }

  function ask(question) {
    const text = question.trim();
    if (!text) return;
    addMessage('user', text);
    const typing = el('div', { class: 'msg msg-bot typing', 'aria-hidden': 'true' }, el('span'), el('span'), el('span'));
    assistantLog.append(typing);
    assistantLog.scrollTop = assistantLog.scrollHeight;
    setTimeout(() => {
      typing.remove();
      const reply = answer(text);
      addMessage('bot', reply.text, reply.cards);
      renderSuggestions();
    }, reduceMotion() ? 0 : 400);
  }

  function renderSuggestions() {
    const persons = [...getPersons().values()];
    const list = ['Was ist überfällig?', 'Wie ist der Stand?', 'Was ist im Backlog am wichtigsten?', 'Was ist diese Woche fällig?'];
    if (persons.length) list.splice(1, 0, 'Was hat ' + persons[0] + ' offen?');
    list.push('Hilfe');
    assistantSuggestions.replaceChildren(...list.map((s) =>
      el('button', { type: 'button', class: 'suggestion', onclick: () => ask(s) }, s)));
  }

  function openAssistant() {
    assistantPanel.hidden = false;
    fab.setAttribute('aria-expanded', 'true');
    fab.setAttribute('aria-label', 'Assistent schließen');
    if (!assistantGreeted) {
      assistantGreeted = true;
      addMessage('bot', 'Hallo! Ich bin der Board-Assistent. Ich beantworte Fragen zu Ihren Aufgaben. ' +
        'Tippen Sie eine Frage oder wählen Sie einen Vorschlag.');
    }
    renderSuggestions();
    assistantInput.focus();
  }

  function closeAssistant() {
    assistantPanel.hidden = true;
    fab.setAttribute('aria-expanded', 'false');
    fab.setAttribute('aria-label', 'Assistent öffnen');
    fab.focus();
  }

  fab.addEventListener('click', () => (assistantPanel.hidden ? openAssistant() : closeAssistant()));
  $('#assistant-close').addEventListener('click', closeAssistant);
  assistantPanel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); closeAssistant(); }
  });
  assistantForm.addEventListener('submit', (e) => {
    e.preventDefault();
    ask(assistantInput.value);
    assistantInput.value = '';
  });

  // ---------- Whiteboard ----------

  const wbSelect = $('#wb-select');
  const wbCanvas = $('#wb-canvas');
  const wbItems = $('#wb-items');
  const wbArrows = $('#wb-arrows');
  const wbScroll = $('#wb-scroll');
  const wbHint = $('#wb-hint');
  const WB_HINTS = {
    select: 'Klicken: auswählen · Ziehen: verschieben · Doppelklick: Text schreiben · Ecke unten rechts: Größe ändern · Entf: löschen · Doppelklick auf freie Fläche: neue Notiz',
    note: 'Klicken Sie auf die Fläche, um eine Notiz zu setzen.',
    rect: 'Klicken Sie auf die Fläche, um ein Rechteck zu setzen.',
    ellipse: 'Klicken Sie auf die Fläche, um eine Ellipse zu setzen.',
    text: 'Klicken Sie auf die Fläche, um einen Text zu setzen.',
    arrow: 'Ziehen Sie von einer Notiz oder Form zu einer anderen. Escape beendet das Pfeil-Werkzeug.'
  };

  const wb = {
    boardId: null,
    tool: 'select',
    color: 'gelb',
    selected: null,   // { kind: 'item' | 'arrow', id }
    editing: null,    // Element, dessen Text gerade bearbeitet wird
    drag: null,       // Verschieben oder Größe ändern
    arrowDraft: null, // Pfeil, der gerade gezogen wird
    undo: [],
    redo: []
  };

  function wbReset() {
    if (wb.editing) wb.editing.listeners.abort();
    wb.selected = null;
    wb.editing = null;
    wb.drag = null;
    wb.arrowDraft = null;
    wb.undo = [];
    wb.redo = [];
  }

  function currentBoard() {
    let board = data.whiteboards.find((b) => b.id === wb.boardId);
    if (!board && data.whiteboards.length) {
      board = data.whiteboards[0];
      wb.boardId = board.id;
      wbReset();
    }
    return board || null;
  }

  function newBoard(name) {
    return { id: newId('w'), name, createdAt: new Date().toISOString(), items: [], arrows: [] };
  }

  function ensureBoard() {
    if (!data.whiteboards.length) {
      data.whiteboards.push(newBoard('Whiteboard 1'));
      saveData();
    }
    return currentBoard();
  }

  function itemById(id) {
    const board = currentBoard();
    return board ? board.items.find((i) => i.id === id) : null;
  }

  function itemNodeById(id) {
    return wbItems.querySelector('[data-id="' + CSS.escape(id) + '"]');
  }

  function selectedItem() {
    return wb.selected && wb.selected.kind === 'item' ? itemById(wb.selected.id) : null;
  }

  // Rückgängig: vor jeder Änderung wird der Stand des Whiteboards gemerkt
  function snapshot(board) { return JSON.stringify({ items: board.items, arrows: board.arrows }); }

  function pushUndo(snap) {
    wb.undo.push(snap);
    if (wb.undo.length > 50) wb.undo.shift();
    wb.redo = [];
  }

  function change(mutate) {
    const board = currentBoard();
    if (!board) return;
    pushUndo(snapshot(board));
    mutate(board);
    saveData();
    renderWhiteboard();
  }

  function applySnapshot(board, snap) {
    const state = JSON.parse(snap);
    board.items = state.items;
    board.arrows = state.arrows;
    saveData();
    renderWhiteboard();
  }

  function undo() {
    finishEditing(); // eine laufende Textänderung zählt als eigener Schritt
    const board = currentBoard();
    if (!board || !wb.undo.length) return;
    wb.redo.push(snapshot(board));
    applySnapshot(board, wb.undo.pop());
  }

  function redo() {
    finishEditing();
    const board = currentBoard();
    if (!board || !wb.redo.length) return;
    wb.undo.push(snapshot(board));
    applySnapshot(board, wb.redo.pop());
  }

  // --- Anzeige ---

  function colorStyle(key) {
    const c = WB_COLORS[key] || WB_COLORS.gelb;
    return '--c:' + c.fill + ';--c-light:' + c.light + ';--c-dark:' + c.dark;
  }

  function itemLabel(item) {
    return WB_TYPE_LABEL[item.type] + ': ' + (item.text.trim() || 'leer');
  }

  function itemNode(item) {
    const selected = !!wb.selected && wb.selected.kind === 'item' && wb.selected.id === item.id;
    return el('div', {
      class: 'wb-item wb-' + item.type + (selected ? ' selected' : ''),
      dataset: { id: item.id },
      tabindex: '0',
      role: 'group',
      'aria-label': itemLabel(item),
      style: 'left:' + item.x + 'px;top:' + item.y + 'px;width:' + item.w + 'px;height:' + item.h + 'px;' + colorStyle(item.color)
    },
      el('div', { class: 'wb-text-content' }, item.text),
      item.cardId && findCard(item.cardId) ? el('span', { class: 'wb-badge', title: 'Ist als Aufgabe angelegt' }, '✓ Aufgabe') : null,
      selected ? el('div', { class: 'wb-handle', 'aria-hidden': 'true' }) : null
    );
  }

  function renderWhiteboard() {
    const board = currentBoard();
    wbSelect.replaceChildren(...data.whiteboards.map((b) => el('option', { value: b.id }, b.name)));
    if (board) wbSelect.value = board.id;

    if (wb.selected) {
      const exists = board && (wb.selected.kind === 'item'
        ? board.items.some((i) => i.id === wb.selected.id)
        : board.arrows.some((a) => a.id === wb.selected.id));
      if (!exists) wb.selected = null;
    }

    wbItems.replaceChildren(...(board ? board.items.map(itemNode) : []));
    drawArrows();
    updateToolbar();
  }

  /** Markiert die Auswahl, ohne alles neu zu zeichnen (sonst gehen Doppelklicks verloren). */
  function applySelection() {
    for (const node of wbItems.children) {
      const on = !!wb.selected && wb.selected.kind === 'item' && wb.selected.id === node.dataset.id;
      node.classList.toggle('selected', on);
      const handle = node.querySelector('.wb-handle');
      if (on && !handle) node.append(el('div', { class: 'wb-handle', 'aria-hidden': 'true' }));
      if (!on && handle) handle.remove();
    }
    drawArrows();
    updateToolbar();
  }

  function updateToolbar() {
    for (const btn of document.querySelectorAll('.wb-tool')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.tool === wb.tool));
    }
    wbCanvas.dataset.tool = wb.tool;
    const item = selectedItem();
    const activeColor = item && item.type !== 'text' ? item.color : wb.color;
    for (const sw of document.querySelectorAll('.wb-swatch')) {
      sw.setAttribute('aria-pressed', String(sw.dataset.color === activeColor));
    }
    $('#wb-undo').disabled = !wb.undo.length;
    $('#wb-redo').disabled = !wb.redo.length;
    $('#wb-remove').disabled = !wb.selected;
    $('#wb-to-task').disabled = !(item && item.text.trim());
    $('#wb-delete').disabled = !currentBoard();
    $('#wb-rename').disabled = !currentBoard();
    wbHint.textContent = WB_HINTS[wb.tool];
  }

  // --- Pfeile ---

  const svgNs = wbArrows.namespaceURI;
  function svgEl(tag, attrs) {
    const node = document.createElementNS(svgNs, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
  }

  /** Punkt auf dem Rand eines Elements in Richtung (tx, ty), plus kleiner Abstand. */
  function edgePoint(item, tx, ty, gap) {
    const cx = item.x + item.w / 2;
    const cy = item.y + item.h / 2;
    const dx = tx - cx;
    const dy = ty - cy;
    const len = Math.hypot(dx, dy);
    if (len < 1) return [cx, cy];
    let t;
    if (item.type === 'ellipse') {
      t = 1 / Math.sqrt((dx / (item.w / 2)) ** 2 + (dy / (item.h / 2)) ** 2);
    } else {
      t = Math.min(Math.abs(dx) > 0.001 ? (item.w / 2) / Math.abs(dx) : Infinity,
        Math.abs(dy) > 0.001 ? (item.h / 2) / Math.abs(dy) : Infinity);
    }
    return [cx + dx * t + (dx / len) * gap, cy + dy * t + (dy / len) * gap];
  }

  function drawArrows() {
    wbArrows.querySelectorAll('.wb-arrow, .wb-draft').forEach((n) => n.remove());
    const board = currentBoard();
    if (!board) return;

    for (const arrow of board.arrows) {
      const from = itemById(arrow.from);
      const to = itemById(arrow.to);
      if (!from || !to) continue;
      const [x1, y1] = edgePoint(from, to.x + to.w / 2, to.y + to.h / 2, 4);
      const [x2, y2] = edgePoint(to, from.x + from.w / 2, from.y + from.h / 2, 6);
      const selected = !!wb.selected && wb.selected.kind === 'arrow' && wb.selected.id === arrow.id;
      const g = svgEl('g', { class: 'wb-arrow' + (selected ? ' selected' : ''), 'data-arrow-id': arrow.id });
      g.append(
        svgEl('line', { x1, y1, x2, y2, class: 'wb-arrow-hit' }),
        svgEl('line', { x1, y1, x2, y2, class: 'wb-arrow-line', 'marker-end': selected ? 'url(#wb-head-sel)' : 'url(#wb-head)' })
      );
      wbArrows.append(g);
    }

    if (wb.arrowDraft) {
      const from = itemById(wb.arrowDraft.from);
      if (from) {
        const [x1, y1] = edgePoint(from, wb.arrowDraft.x, wb.arrowDraft.y, 4);
        wbArrows.append(svgEl('line', {
          x1, y1, x2: wb.arrowDraft.x, y2: wb.arrowDraft.y, class: 'wb-draft', 'marker-end': 'url(#wb-head-sel)'
        }));
      }
    }
  }

  // --- Werkzeuge und Farben ---

  function setTool(tool) {
    wb.tool = tool;
    wb.arrowDraft = null;
    updateToolbar();
    drawArrows();
  }

  $('#wb-colors').append(...Object.entries(WB_COLORS).map(([key, c]) => el('button', {
    type: 'button',
    class: 'wb-swatch',
    dataset: { color: key },
    style: colorStyle(key),
    title: c.name,
    'aria-label': 'Farbe ' + c.name,
    onclick: () => {
      wb.color = key;
      const item = selectedItem();
      if (item && item.type !== 'text' && item.color !== key) {
        change(() => { item.color = key; });
      } else {
        updateToolbar();
      }
    }
  })));

  for (const btn of document.querySelectorAll('.wb-tool')) {
    btn.addEventListener('click', () => setTool(btn.dataset.tool));
  }

  // --- Elemente anlegen, bearbeiten, löschen ---

  function addItem(type, cx, cy) {
    const [w, h] = WB_SIZES[type];
    const item = {
      id: newId('i'),
      type,
      x: Math.min(WB_W - w, Math.max(0, Math.round(cx - w / 2))),
      y: Math.min(WB_H - h, Math.max(0, Math.round(cy - h / 2))),
      w, h,
      text: '',
      color: type === 'text' ? 'grau' : wb.color,
      cardId: null
    };
    wb.selected = { kind: 'item', id: item.id };
    change((board) => board.items.push(item));
    setTool('select');
    startEditing(item.id);
  }

  function startEditing(id) {
    const node = itemNodeById(id);
    const item = itemById(id);
    if (!node || !item) return;
    finishEditing();
    const content = node.querySelector('.wb-text-content');
    const listeners = new AbortController(); // entfernt alle Listener am Ende der Bearbeitung
    const signal = listeners.signal;
    wb.editing = { id, before: snapshot(currentBoard()), listeners };
    node.classList.add('editing');
    content.setAttribute('contenteditable', 'true');
    content.setAttribute('role', 'textbox');
    content.setAttribute('aria-multiline', 'true');
    content.setAttribute('aria-label', 'Text von ' + WB_TYPE_LABEL[item.type]);
    content.focus();
    const range = document.createRange();
    range.selectNodeContents(content);
    range.collapse(false);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);

    content.addEventListener('blur', finishEditing, { signal });
    content.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        e.stopPropagation();
        finishEditing();
        node.focus();
      }
    }, { signal });
    // Nur reinen Text einfügen, keine Formatierungen
    content.addEventListener('paste', (e) => {
      e.preventDefault();
      document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
    }, { signal });
  }

  function finishEditing() {
    const ed = wb.editing;
    if (!ed) return;
    wb.editing = null;
    ed.listeners.abort();
    const node = itemNodeById(ed.id);
    const board = currentBoard();
    const item = itemById(ed.id);
    if (!node || !item || !board) return;

    const content = node.querySelector('.wb-text-content');
    const text = content.innerText.replace(/\u00a0/g, ' ').replace(/\n+$/, '').slice(0, 2000);
    content.removeAttribute('contenteditable');
    content.removeAttribute('role');
    content.removeAttribute('aria-multiline');
    content.removeAttribute('aria-label');
    node.classList.remove('editing');

    if (item.type === 'text' && !text.trim()) {
      // Leeres Textfeld wieder entfernen
      board.items = board.items.filter((i) => i.id !== item.id);
      board.arrows = board.arrows.filter((a) => a.from !== item.id && a.to !== item.id);
      if (wb.selected && wb.selected.id === item.id) wb.selected = null;
      node.remove();
      pushUndo(ed.before);
      saveData();
      drawArrows();
      updateToolbar();
      return;
    }
    if (text !== item.text) {
      pushUndo(ed.before);
      item.text = text;
      saveData();
    }
    content.textContent = item.text;
    node.setAttribute('aria-label', itemLabel(item));
    updateToolbar();
  }

  function removeSelected() {
    const sel = wb.selected;
    if (!sel) return;
    wb.selected = null;
    change((board) => {
      if (sel.kind === 'item') {
        board.items = board.items.filter((i) => i.id !== sel.id);
        board.arrows = board.arrows.filter((a) => a.from !== sel.id && a.to !== sel.id);
      } else {
        board.arrows = board.arrows.filter((a) => a.id !== sel.id);
      }
    });
  }

  function noteToTask() {
    finishEditing();
    const item = selectedItem();
    if (!item || !item.text.trim()) return;
    if (item.cardId && findCard(item.cardId) &&
      !confirm('Diese Notiz liegt schon als Aufgabe im Board. Noch eine Aufgabe daraus anlegen?')) return;

    const lines = item.text.trim().split('\n');
    const title = lines[0].trim().slice(0, 200);
    const card = {
      id: newId('k'),
      title,
      description: lines.slice(1).join('\n').trim(),
      assignee: '',
      priority: 'mittel',
      due: null,
      location: BACKLOG,
      order: nextOrder(BACKLOG),
      createdAt: new Date().toISOString(),
      doneAt: null
    };
    data.cards.push(card);
    change(() => { item.cardId = card.id; });
    render();
    showToast('„' + title + '“ liegt jetzt als Aufgabe im Backlog.');
  }

  // --- Maus und Stift ---

  /** Mauszeiger festhalten, damit das Ziehen auch außerhalb des Elements weiterläuft. */
  function capturePointer(e) {
    try { wbCanvas.setPointerCapture(e.pointerId); } catch (err) { /* nicht schlimm */ }
  }

  function canvasPoint(e) {
    const r = wbCanvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  wbCanvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const board = currentBoard();
    if (!board) return;
    // Klick in das gerade bearbeitete Textfeld: normal weiterschreiben
    if (wb.editing && e.target.closest('[contenteditable]')) return;
    finishEditing();

    const pt = canvasPoint(e);
    const itemEl = e.target.closest('.wb-item');
    const arrowEl = e.target.closest('[data-arrow-id]');

    if (WB_TYPES.includes(wb.tool)) {
      e.preventDefault();
      addItem(wb.tool, pt.x, pt.y);
      return;
    }

    if (wb.tool === 'arrow') {
      e.preventDefault();
      if (!itemEl) return;
      wb.arrowDraft = { from: itemEl.dataset.id, x: pt.x, y: pt.y };
      capturePointer(e);
      drawArrows();
      return;
    }

    if (itemEl) {
      const item = itemById(itemEl.dataset.id);
      if (!item) return;
      wb.selected = { kind: 'item', id: item.id };
      applySelection();
      itemEl.focus({ preventScroll: true });
      e.preventDefault(); // kein Markieren von Text beim Ziehen
      wb.drag = {
        id: item.id,
        resizing: e.target.classList.contains('wb-handle'),
        startX: pt.x,
        startY: pt.y,
        orig: { x: item.x, y: item.y, w: item.w, h: item.h },
        snap: snapshot(board),
        moved: false
      };
      capturePointer(e);
      return;
    }

    wb.selected = arrowEl ? { kind: 'arrow', id: arrowEl.getAttribute('data-arrow-id') } : null;
    applySelection();
  });

  wbCanvas.addEventListener('pointermove', (e) => {
    const pt = canvasPoint(e);
    if (wb.arrowDraft) {
      wb.arrowDraft.x = pt.x;
      wb.arrowDraft.y = pt.y;
      drawArrows();
      return;
    }
    const d = wb.drag;
    if (!d) return;
    const dx = pt.x - d.startX;
    const dy = pt.y - d.startY;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
    d.moved = true;
    const item = itemById(d.id);
    const node = itemNodeById(d.id);
    if (!item || !node) return;
    if (d.resizing) {
      item.w = Math.min(WB_W - item.x, Math.max(60, Math.round(d.orig.w + dx)));
      item.h = Math.min(WB_H - item.y, Math.max(36, Math.round(d.orig.h + dy)));
      node.style.width = item.w + 'px';
      node.style.height = item.h + 'px';
    } else {
      item.x = Math.min(WB_W - item.w, Math.max(0, Math.round(d.orig.x + dx)));
      item.y = Math.min(WB_H - item.h, Math.max(0, Math.round(d.orig.y + dy)));
      node.style.left = item.x + 'px';
      node.style.top = item.y + 'px';
    }
    drawArrows();
  });

  function endPointer(e) {
    if (wb.arrowDraft) {
      const draft = wb.arrowDraft;
      wb.arrowDraft = null;
      const hit = e.type === 'pointerup' ? document.elementFromPoint(e.clientX, e.clientY) : null;
      const toEl = hit && hit.closest ? hit.closest('.wb-item') : null;
      const board = currentBoard();
      if (board && toEl && toEl.dataset.id !== draft.from &&
        !board.arrows.some((a) => a.from === draft.from && a.to === toEl.dataset.id)) {
        const arrow = { id: newId('a'), from: draft.from, to: toEl.dataset.id };
        wb.selected = { kind: 'arrow', id: arrow.id };
        change((b) => b.arrows.push(arrow));
      } else {
        drawArrows();
      }
      return;
    }
    const d = wb.drag;
    wb.drag = null;
    if (d && d.moved) {
      pushUndo(d.snap);
      saveData();
      updateToolbar();
    }
  }
  wbCanvas.addEventListener('pointerup', endPointer);
  wbCanvas.addEventListener('pointercancel', endPointer);

  wbCanvas.addEventListener('dblclick', (e) => {
    if (wb.tool !== 'select') return;
    const itemEl = e.target.closest('.wb-item');
    if (itemEl) {
      startEditing(itemEl.dataset.id);
    } else if (!e.target.closest('[data-arrow-id]')) {
      const pt = canvasPoint(e);
      addItem('note', pt.x, pt.y);
    }
  });

  // Mit Tab auf ein Element springen wählt es aus
  wbItems.addEventListener('focusin', (e) => {
    const itemEl = e.target.closest('.wb-item');
    if (!itemEl || wb.editing) return;
    if (!wb.selected || wb.selected.id !== itemEl.dataset.id) {
      wb.selected = { kind: 'item', id: itemEl.dataset.id };
      applySelection();
    }
  });

  // --- Tastatur ---

  document.addEventListener('keydown', (e) => {
    if (currentView !== 'whiteboard' || wb.editing) return;
    if (document.querySelector('dialog[open]')) return;
    const t = e.target;
    if (t && t.closest && t.closest('input, textarea, select, [contenteditable], #assistant-panel')) return;

    const key = e.key.toLowerCase();
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return; }
    if (ctrl && (key === 'y' || (key === 'z' && e.shiftKey))) { e.preventDefault(); redo(); return; }
    if (ctrl || e.altKey) return;

    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (wb.selected) { e.preventDefault(); removeSelected(); }
      return;
    }
    if (e.key === 'Escape') {
      wb.selected = null;
      setTool('select');
      applySelection();
      return;
    }
    const item = selectedItem();
    if (e.key === 'Enter' && item) {
      e.preventDefault();
      startEditing(item.id);
      return;
    }
    const moves = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
    if (moves[key] && item) {
      e.preventDefault();
      const step = e.shiftKey ? 1 : 10;
      change(() => {
        item.x = Math.min(WB_W - item.w, Math.max(0, item.x + moves[key][0] * step));
        item.y = Math.min(WB_H - item.h, Math.max(0, item.y + moves[key][1] * step));
      });
      const node = itemNodeById(item.id);
      if (node) node.focus({ preventScroll: true });
      return;
    }
    const tools = { v: 'select', n: 'note', r: 'rect', e: 'ellipse', t: 'text', p: 'arrow' };
    if (tools[key] && !e.shiftKey) setTool(tools[key]);
  });

  // --- Whiteboards verwalten ---

  wbSelect.addEventListener('change', () => {
    finishEditing();
    wb.boardId = wbSelect.value;
    wbReset();
    renderWhiteboard();
    wbScroll.scrollTo(0, 0);
  });

  $('#wb-new').addEventListener('click', async () => {
    finishEditing();
    const name = await askName('Neues Whiteboard', 'Whiteboard ' + (data.whiteboards.length + 1), 'Name des Whiteboards');
    if (!name) return;
    const board = newBoard(name);
    data.whiteboards.push(board);
    wb.boardId = board.id;
    wbReset();
    saveData();
    renderWhiteboard();
    wbScroll.scrollTo(0, 0);
  });

  $('#wb-rename').addEventListener('click', async () => {
    const board = currentBoard();
    if (!board) return;
    const name = await askName('Whiteboard umbenennen', board.name, 'Name des Whiteboards');
    if (!name) return;
    board.name = name;
    saveData();
    renderWhiteboard();
  });

  $('#wb-delete').addEventListener('click', () => {
    const board = currentBoard();
    if (!board) return;
    if (!confirm('Whiteboard „' + board.name + '“ löschen? Alles darauf geht verloren. Aufgaben im Board bleiben erhalten.')) return;
    data.whiteboards = data.whiteboards.filter((b) => b.id !== board.id);
    wb.boardId = null;
    wbReset();
    ensureBoard();
    saveData();
    renderWhiteboard();
    showToast('Whiteboard „' + board.name + '“ gelöscht.');
  });

  $('#wb-undo').addEventListener('click', undo);
  $('#wb-redo').addEventListener('click', redo);
  $('#wb-remove').addEventListener('click', removeSelected);
  $('#wb-to-task').addEventListener('click', noteToTask);

  // ---------- Fokus ----------

  function focusCard(id) {
    const node = document.querySelector('[data-card-id="' + CSS.escape(id) + '"]');
    if (!node || node.offsetParent === null) return false;
    const target = node.matches('[tabindex]') ? node : node.querySelector('[tabindex]');
    if (target) target.focus();
    return !!target;
  }

  // ---------- Dialog: Aufgabe ----------

  function openCardDialog(id) {
    const card = id ? findCard(id) : null;
    editingId = card ? card.id : null;

    $('#card-dialog-title').textContent = card ? 'Aufgabe bearbeiten' : 'Neue Aufgabe';
    fTitle.value = card ? card.title : '';
    fDescription.value = card ? card.description : '';
    fAssignee.value = card ? card.assignee : '';
    fPriority.value = card ? card.priority : 'mittel';
    fDue.value = card && card.due ? card.due : '';

    fLocation.replaceChildren(
      el('option', { value: BACKLOG }, 'Backlog'),
      ...data.columns.map((col) => el('option', { value: col.id }, 'Board: ' + col.name))
    );
    fLocation.value = card ? card.location : BACKLOG;

    fDelete.hidden = !card;
    fError.hidden = true;
    cardDialog.showModal();
    fTitle.focus();
  }

  cardForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = fTitle.value.trim();
    if (!title) {
      fError.textContent = 'Bitte geben Sie einen Titel ein.';
      fError.hidden = false;
      fTitle.focus();
      return;
    }

    let location = fLocation.value;
    if (location !== BACKLOG && !findColumn(location)) location = BACKLOG;

    const values = {
      title,
      description: fDescription.value.trim(),
      assignee: cleanName(fAssignee.value),
      priority: PRIORITIES.includes(fPriority.value) ? fPriority.value : 'mittel',
      due: fDue.value || null
    };

    let card = editingId ? findCard(editingId) : null;
    if (card) {
      const from = card.location;
      Object.assign(card, values);
      if (from !== location) {
        card.order = nextOrder(location);
        card.location = location;
        renumber(from);
      }
    } else {
      card = Object.assign({
        id: newId('k'),
        location,
        order: nextOrder(location),
        createdAt: new Date().toISOString(),
        doneAt: null
      }, values);
      data.cards.push(card);
    }

    editingId = card.id;
    saveData();
    render();
    cardDialog.close();
  });

  fDelete.addEventListener('click', () => {
    const card = editingId && findCard(editingId);
    if (!card) return;
    if (!confirm('Aufgabe „' + card.title + '“ wirklich löschen?')) return;
    const from = card.location;
    data.cards = data.cards.filter((c) => c.id !== card.id);
    renumber(from);
    editingId = null;
    saveData();
    render();
    cardDialog.close();
  });

  $('#f-cancel').addEventListener('click', () => cardDialog.close());

  // Nach dem Schließen (auch mit Escape) den Fokus zur Karte zurückgeben
  cardDialog.addEventListener('close', () => {
    // Verspätete Meldung, während der Dialog schon wieder offen ist: sonst ginge die bearbeitete Karte verloren
    if (cardDialog.open) return;
    const id = editingId;
    editingId = null;
    if (!id || !focusCard(id)) $('#btn-new').focus();
  });

  // ---------- Dialog: Spaltenname ----------

  let nameResolve = null;

  function askName(title, initial, label) {
    return new Promise((resolve) => {
      nameResolve = resolve;
      $('#name-dialog-title').textContent = title;
      $('#name-label').textContent = label || 'Name der Spalte';
      nameInput.value = initial || '';
      nameError.hidden = true;
      nameDialog.showModal();
      nameInput.select();
    });
  }

  nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = cleanName(nameInput.value);
    if (!name) {
      nameError.textContent = 'Bitte geben Sie einen Namen ein.';
      nameError.hidden = false;
      nameInput.focus();
      return;
    }
    const resolve = nameResolve;
    nameResolve = null;
    nameDialog.close();
    if (resolve) resolve(name);
  });

  $('#name-cancel').addEventListener('click', () => nameDialog.close());

  nameDialog.addEventListener('close', () => {
    // Eine verspätete Meldung von einem früheren Schließen ignorieren, wenn der Dialog schon wieder offen ist
    if (nameDialog.open) return;
    if (nameResolve) {
      const resolve = nameResolve;
      nameResolve = null;
      resolve(null);
    }
  });

  // ---------- Spalten ----------

  async function addColumn() {
    const name = await askName('Neue Spalte', '');
    if (!name) return;
    data.columns.push({ id: newId('c'), name });
    saveData();
    render();
    board.scrollTo({ left: board.scrollWidth, behavior: reduceMotion() ? 'auto' : 'smooth' });
  }

  async function renameColumn(id) {
    const col = findColumn(id);
    if (!col) return;
    const name = await askName('Spalte umbenennen', col.name);
    if (!name) return;
    col.name = name;
    saveData();
    render();
  }

  function moveColumn(id, direction) {
    const i = data.columns.findIndex((c) => c.id === id);
    const j = i + direction;
    if (i < 0 || j < 0 || j >= data.columns.length) return;
    [data.columns[i], data.columns[j]] = [data.columns[j], data.columns[i]];
    saveData();
    render();
    // Fokus auf demselben Knopf der verschobenen Spalte lassen
    const colEl = board.querySelector('[data-column-id="' + CSS.escape(id) + '"]');
    const buttons = colEl ? colEl.querySelectorAll('.icon-btn') : [];
    const btn = buttons[direction < 0 ? 1 : 2];
    if (btn && !btn.disabled) btn.focus();
    else if (buttons[0]) buttons[0].focus();
  }

  function deleteColumn(id) {
    const col = findColumn(id);
    if (!col) return;
    const cards = cardsIn(id);
    const message = cards.length
      ? 'Spalte „' + col.name + '“ löschen?\n\n' +
        (cards.length === 1 ? 'Ihre 1 Karte wandert' : 'Ihre ' + cards.length + ' Karten wandern') +
        ' zurück ins Backlog.'
      : 'Spalte „' + col.name + '“ löschen?';
    if (!confirm(message)) return;

    let order = nextOrder(BACKLOG);
    for (const card of cards) {
      card.location = BACKLOG;
      card.order = order++;
    }
    data.columns = data.columns.filter((c) => c.id !== id);
    saveData();
    render();
    if (cards.length) showToast(cards.length === 1 ? '1 Karte liegt jetzt im Backlog.' : cards.length + ' Karten liegen jetzt im Backlog.');
  }

  // ---------- Backlog → Board ----------

  function moveToBoard(id) {
    const card = findCard(id);
    const first = data.columns[0];
    if (!card) return;
    if (!first) {
      showToast('Das Board hat keine Spalte. Bitte legen Sie zuerst eine Spalte an.', true);
      return;
    }
    // Fokus merken, damit er nach dem Neuzeichnen in der Liste bleibt
    const buttons = [...backlogList.querySelectorAll('.backlog-item .btn')];
    const index = buttons.findIndex((b) => b.closest('[data-card-id]').dataset.cardId === id);

    card.location = first.id;
    card.order = nextOrder(first.id);
    renumber(BACKLOG);
    saveData();
    render();
    showToast('„' + card.title + '“ liegt jetzt in „' + first.name + '“.');

    const remaining = backlogList.querySelectorAll('.backlog-item .btn');
    const next = remaining[Math.min(index, remaining.length - 1)];
    if (next) next.focus();
    else $('#btn-new-backlog').focus();
  }

  // ---------- Drag & Drop (Highlight 1) ----------

  /** Merkt sich die Position aller Board-Karten (für die Gleit-Animation). */
  function captureRects() {
    const rects = new Map();
    for (const node of board.querySelectorAll('.card[data-card-id]')) {
      rects.set(node.dataset.cardId, node.getBoundingClientRect());
    }
    return rects;
  }

  /** Lässt Karten von ihrer alten zur neuen Position gleiten (FLIP-Technik). */
  function animateFrom(before) {
    if (reduceMotion()) return;
    for (const node of board.querySelectorAll('.card[data-card-id]')) {
      const prev = before.get(node.dataset.cardId);
      if (!prev) continue;
      node.getAnimations().forEach((a) => a.cancel());
      const now = node.getBoundingClientRect();
      if (!now.width) continue;
      const dx = prev.left - now.left;
      const dy = prev.top - now.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      node.animate(
        [{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }],
        { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' }
      );
    }
  }

  function onDragStart(e, id) {
    const node = e.currentTarget;
    const rect = node.getBoundingClientRect();
    drag = {
      id,
      node,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
      placeholder: el('div', { class: 'placeholder', 'aria-hidden': 'true' })
    };
    drag.placeholder.style.height = rect.height + 'px';

    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id); // nötig für Firefox
    document.body.classList.add('is-dragging');

    // Erst nach dem Start ausblenden, sonst bricht der Browser das Ziehen ab
    setTimeout(() => {
      if (!drag || drag.node !== node) return;
      node.after(drag.placeholder);
      node.classList.add('drag-hidden');
      setDropTarget(node.closest('.column'));
    }, 0);
  }

  function onDragEnd() {
    // Wird nur gebraucht, wenn das Ziehen abgebrochen wurde (Escape oder außerhalb losgelassen)
    if (!drag) return;
    endDrag();
    render();
  }

  function endDrag() {
    drag = null;
    document.body.classList.remove('is-dragging');
    board.querySelectorAll('.drop-target').forEach((n) => n.classList.remove('drop-target'));
  }

  function setDropTarget(colEl) {
    board.querySelectorAll('.drop-target').forEach((n) => { if (n !== colEl) n.classList.remove('drop-target'); });
    if (colEl) colEl.classList.add('drop-target');
  }

  function isVisibleCard(node) {
    return node.classList.contains('card') && !node.classList.contains('drag-hidden');
  }

  /** Die erste Karte, deren Mitte unter dem Mauszeiger liegt. Nutzt offsetTop, damit laufende Animationen nicht stören. */
  function cardBelowPointer(list, clientY) {
    const y = clientY - list.getBoundingClientRect().top;
    for (const node of list.children) {
      if (!isVisibleCard(node)) continue;
      if (y < node.offsetTop + node.offsetHeight / 2) return node;
    }
    return null;
  }

  function nextVisibleCard(node) {
    let next = node.nextElementSibling;
    while (next && !isVisibleCard(next)) next = next.nextElementSibling;
    return next;
  }

  board.addEventListener('dragover', (e) => {
    if (!drag) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';

    const colEl = e.target.closest && e.target.closest('.column');
    if (!colEl) return; // zwischen den Spalten: Platzhalter bleibt, wo er ist
    setDropTarget(colEl);

    const list = colEl.querySelector('.card-list');
    const before = cardBelowPointer(list, e.clientY);
    const ph = drag.placeholder;
    if (ph.parentElement === list && nextVisibleCard(ph) === before) return;

    const rects = captureRects();
    const hint = list.querySelector('.empty-hint');
    if (hint) hint.remove();
    if (before) list.insertBefore(ph, before);
    else list.append(ph);
    animateFrom(rects);
  });

  board.addEventListener('drop', (e) => {
    if (!drag) return;
    e.preventDefault();

    const ph = drag.placeholder;
    const colEl = ph.closest('.column');
    if (!colEl) { endDrag(); render(); return; }

    const list = ph.parentElement;
    const index = [...list.children].filter((n) => n === ph || isVisibleCard(n)).indexOf(ph);
    const id = drag.id;

    // Startpunkt der Lande-Animation: dort, wo die Karte losgelassen wurde
    const phRect = ph.getBoundingClientRect();
    const from = (e.clientX || e.clientY)
      ? { left: e.clientX - drag.offsetX, top: e.clientY - drag.offsetY }
      : { left: phRect.left, top: phRect.top };

    const rects = captureRects();
    rects.delete(id);

    moveCard(id, colEl.dataset.columnId, index);
    saveData();
    endDrag();
    render();
    animateFrom(rects);

    const node = board.querySelector('.card[data-card-id="' + CSS.escape(id) + '"]');
    if (!node || reduceMotion()) return;
    const now = node.getBoundingClientRect();
    node.animate(
      [
        { transform: 'translate(' + (from.left - now.left) + 'px,' + (from.top - now.top) + 'px) rotate(2deg) scale(1.04)' },
        { transform: 'none' }
      ],
      { duration: 340, easing: 'cubic-bezier(.2,.9,.3,1.2)' }
    );
    node.classList.add('just-dropped');
    node.addEventListener('animationend', () => node.classList.remove('just-dropped'), { once: true });
  });

  // ---------- Export und Import ----------

  /** Dateiname aus dem Space-Namen: „Projekt A“ → „projekt-a“. */
  function fileSlug(name) {
    return norm(name).replace(/ /g, '-').slice(0, 40) || 'space';
  }

  /** Exportiert nur den aktuellen Space. */
  function exportData() {
    finishEditing();
    const space = activeSpace();
    const content = Object.assign({ name: space.name }, data);
    const blob = new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = el('a', { href: url, download: 'kanban-' + fileSlug(space.name) + '-' + todayStr() + '.json' });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Space „' + space.name + '“ exportiert: ' + data.cards.length + ' Karten, ' +
      data.columns.length + ' Spalten, ' + data.whiteboards.length + ' Whiteboards.');
  }

  function uniqueSpaceName(base) {
    const taken = new Set(store.spaces.map((s) => s.name.toLocaleLowerCase('de')));
    if (!taken.has(base.toLocaleLowerCase('de'))) return base;
    let i = 2;
    while (taken.has((base + ' (' + i + ')').toLocaleLowerCase('de'))) i++;
    return base + ' (' + i + ')';
  }

  const importInput = $('#import-file');

  /** Ein Import legt immer einen neuen Space an. Bestehende Spaces bleiben unberührt. */
  importInput.addEventListener('change', () => {
    const file = importInput.files[0];
    importInput.value = ''; // damit dieselbe Datei erneut gewählt werden kann
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      let raw = null;
      let parsed = null;
      try {
        raw = JSON.parse(reader.result);
        parsed = validateData(raw);
      } catch (e) { parsed = null; }
      if (!parsed) {
        showToast('Diese Datei ist kein gültiger Kanban-Export. Es wurde nichts geändert.', true);
        return;
      }
      // Name aus der Datei; ältere Exporte haben keinen, dann zählt der Dateiname
      const fromFile = typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim()
        : file.name.replace(/\.json$/i, '').trim() || 'Importiert';
      const space = newSpace(uniqueSpaceName(fromFile.slice(0, 60)), parsed);
      store.spaces.push(space);
      switchSpace(space.id);
      showToast('Als neuer Space „' + space.name + '“ importiert: ' + parsed.cards.length + ' Karten, ' +
        parsed.columns.length + ' Spalten, ' + parsed.whiteboards.length + ' Whiteboards.');
    };
    reader.onerror = () => showToast('Die Datei konnte nicht gelesen werden. Es wurde nichts geändert.', true);
    reader.readAsText(file);
  });

  // ---------- Spaces verwalten ----------

  const spaceSelect = $('#space-select');

  function renderSpaces() {
    const space = activeSpace();
    spaceSelect.replaceChildren(...[...store.spaces]
      .sort((a, b) => a.name.localeCompare(b.name, 'de'))
      .map((s) => el('option', { value: s.id }, s.name)));
    spaceSelect.value = space.id;
    document.title = space.name + ' – Kanban-Board';
  }

  /** Wechselt in einen anderen Space. Board, Backlog, Reporting und Whiteboard zeigen dann dessen Daten. */
  function switchSpace(id) {
    finishEditing();
    if (cardDialog.open) cardDialog.close();
    if (nameDialog.open) nameDialog.close();
    const target = store.spaces.find((s) => s.id === id);
    if (!target) return;
    store.activeSpaceId = target.id;
    data = target.data;
    activeFilter = null;
    tableViews.clear();
    wb.boardId = null;
    wbReset();
    saveData();
    renderSpaces();
    render();
    if (assistantGreeted) addMessage('bot', 'Sie sind jetzt im Space „' + target.name + '“. Meine Antworten beziehen sich ab jetzt auf ihn.');
  }

  spaceSelect.addEventListener('change', () => switchSpace(spaceSelect.value));

  $('#space-new').addEventListener('click', async () => {
    finishEditing();
    const name = await askName('Neuer Space', uniqueSpaceName('Projekt ' + (store.spaces.length + 1)), 'Name des Space');
    if (!name) return;
    const space = newSpace(uniqueSpaceName(name), defaultData());
    store.spaces.push(space);
    switchSpace(space.id);
    showToast('Space „' + space.name + '“ angelegt.');
  });

  $('#space-rename').addEventListener('click', async () => {
    const space = activeSpace();
    const name = await askName('Space umbenennen', space.name, 'Name des Space');
    if (!name || name === space.name) return;
    space.name = name;
    saveData();
    renderSpaces();
  });

  $('#space-delete').addEventListener('click', () => {
    const space = activeSpace();
    if (!confirm('Space „' + space.name + '“ löschen?\n\nBoard, Backlog und Whiteboards darin gehen verloren. ' +
      'Tipp: Vorher mit „Export“ sichern.')) return;
    store.spaces = store.spaces.filter((s) => s.id !== space.id);
    if (!store.spaces.length) store.spaces.push(newSpace('Mein Projekt', defaultData()));
    switchSpace(store.spaces[0].id);
    showToast('Space „' + space.name + '“ gelöscht.');
  });

  // ---------- Ereignisse der Kopfzeile ----------

  $('#tab-board').addEventListener('click', () => { currentView = 'board'; renderView(); });
  $('#tab-backlog').addEventListener('click', () => { currentView = 'backlog'; renderView(); });
  $('#tab-report').addEventListener('click', () => { currentView = 'report'; renderView(); });
  $('#tab-whiteboard').addEventListener('click', () => { currentView = 'whiteboard'; renderView(); });
  $('#btn-new').addEventListener('click', () => openCardDialog(null));
  $('#btn-new-backlog').addEventListener('click', () => openCardDialog(null));
  $('#btn-export').addEventListener('click', exportData);
  $('#btn-import').addEventListener('click', () => importInput.click());

  // Wenn die App in einem zweiten Tab etwas ändert, hier nachziehen statt zu überschreiben
  window.addEventListener('storage', (e) => {
    if (e.key !== SPACES_KEY || drag || wb.drag || wb.editing) return;
    const myActiveId = store.activeSpaceId; // jeder Tab bleibt in seinem Space
    store = loadStore();
    if (store.spaces.some((s) => s.id === myActiveId)) store.activeSpaceId = myActiveId;
    data = activeSpace().data;
    wbReset();
    renderSpaces();
    render();
  });

  // ---------- Start ----------

  saveData(); // trägt bei älteren Daten das Feld „erledigt am“ nach
  renderSpaces();
  render();
})();
