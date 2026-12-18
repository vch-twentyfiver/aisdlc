/*
 * Kanban-Board mit Backlog-Ansicht
 * Reines JavaScript ohne Bibliotheken. Siehe SPEC.md.
 */
(function () {
  'use strict';

  // ---------- Konstanten ----------

  const STORAGE_KEY = 'kanban-board-v1';
  const BACKLOG = 'backlog';
  const NO_PERSON = '__ohne_person__';
  const PRIORITIES = ['hoch', 'mittel', 'niedrig'];
  const PRIORITY_LABEL = { hoch: 'Hoch', mittel: 'Mittel', niedrig: 'Niedrig' };

  // ---------- Zustand ----------

  let data = loadData();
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
      cards: []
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
    return { version: 1, columns, cards };
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = validateData(JSON.parse(raw));
        if (parsed) return parsed;
      }
    } catch (e) { /* kaputte Daten: mit Startdaten beginnen */ }
    const fresh = defaultData();
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh)); } catch (e) { /* ignorieren */ }
    return fresh;
  }

  function saveData() {
    syncDone();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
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
    for (const view of ['board', 'backlog', 'report']) {
      $('#view-' + view).hidden = currentView !== view;
      $('#tab-' + view).setAttribute('aria-selected', String(currentView === view));
    }
    $('#backlog-tab-count').textContent = String(cardsIn(BACKLOG).length);
    hideTooltip();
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
    const id = editingId;
    editingId = null;
    if (!id || !focusCard(id)) $('#btn-new').focus();
  });

  // ---------- Dialog: Spaltenname ----------

  let nameResolve = null;

  function askName(title, initial) {
    return new Promise((resolve) => {
      nameResolve = resolve;
      $('#name-dialog-title').textContent = title;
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

  function exportData() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = el('a', { href: url, download: 'kanban-' + todayStr() + '.json' });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Export erstellt: ' + data.cards.length + ' Karten, ' + data.columns.length + ' Spalten.');
  }

  const importInput = $('#import-file');

  importInput.addEventListener('change', () => {
    const file = importInput.files[0];
    importInput.value = ''; // damit dieselbe Datei erneut gewählt werden kann
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      let parsed = null;
      try { parsed = validateData(JSON.parse(reader.result)); } catch (e) { parsed = null; }
      if (!parsed) {
        showToast('Diese Datei ist kein gültiger Kanban-Export. Es wurde nichts geändert.', true);
        return;
      }
      if (!confirm('Aktuelle Daten werden ersetzt. Fortfahren?')) return;
      data = parsed;
      activeFilter = null;
      saveData();
      render();
      showToast('Import erfolgreich: ' + data.cards.length + ' Karten, ' + data.columns.length + ' Spalten.');
    };
    reader.onerror = () => showToast('Die Datei konnte nicht gelesen werden. Es wurde nichts geändert.', true);
    reader.readAsText(file);
  });

  // ---------- Ereignisse der Kopfzeile ----------

  $('#tab-board').addEventListener('click', () => { currentView = 'board'; renderView(); });
  $('#tab-backlog').addEventListener('click', () => { currentView = 'backlog'; renderView(); });
  $('#tab-report').addEventListener('click', () => { currentView = 'report'; renderView(); });
  $('#btn-new').addEventListener('click', () => openCardDialog(null));
  $('#btn-new-backlog').addEventListener('click', () => openCardDialog(null));
  $('#btn-export').addEventListener('click', exportData);
  $('#btn-import').addEventListener('click', () => importInput.click());

  // Wenn die App in einem zweiten Tab etwas ändert, hier nachziehen statt zu überschreiben
  window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_KEY || drag) return;
    data = loadData();
    render();
  });

  // ---------- Start ----------

  saveData(); // trägt bei älteren Daten das Feld „erledigt am“ nach
  render();
})();
