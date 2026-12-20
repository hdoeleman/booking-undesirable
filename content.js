(() => {
  // Result list cards, and the cards in the list beside the map.
  const CARD = '[data-testid="property-card"], [data-testid="property-list-map-card"]';
  const CARD_LINK = 'a[href*="/hotel/"]';
  const TITLE = '[data-testid="title"], [data-testid="header-title"]';
  // Map pins; each sits inside a button labelled like
  // "Property marker: <name>, available for € 181 total".
  const MARKER = '[data-testid="marker-base"]';

  // Filled by loadState (shared.js) and kept current by applyStorageChanges.
  const state = { marked: {}, hideMarked: false };

  function toggle(id, name) {
    if (state.marked[id]) {
      delete state.marked[id];
      removeMarks([id]);
    } else {
      state.marked[id] = { name, markedAt: Date.now() };
      saveMark(id, state.marked[id]);
    }
    render();
  }

  // Keeps the stored name equal to the name Booking.com shows, so the popup and the map pin
  // matching use the current name, also after Booking.com renames a property. At most once per
  // property per page load, so two places on the page that show the name slightly differently
  // cannot make it write back and forth (sync storage limits writes to 120 a minute).
  const namesRefreshed = new Set();
  function refreshStoredName(id, name) {
    const info = state.marked[id];
    if (info && name && info.name !== name && !namesRefreshed.has(id)) {
      namesRefreshed.add(id);
      info.name = name;
      saveMark(id, info);
    }
  }

  function makeButton(id, getName) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bu-btn';
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggle(id, getName());
    });
    return btn;
  }

  function updateButton(btn, isMarked) {
    btn.textContent = isMarked ? '↺ Undo undesirable' : '✕ Undesirable';
    btn.classList.toggle('bu-btn--marked', isMarked);
    btn.title = isMarked
      ? 'Remove this property from your undesirable list'
      : 'Mark this property as undesirable';
  }

  // Property name -> id for every property card on the page, used to recognise map markers.
  let namesOnPage = new Map();

  // Search results and the map's list: one button per property card.
  function renderCards() {
    namesOnPage = new Map();
    for (const card of document.querySelectorAll(CARD)) {
      const link = card.querySelector(CARD_LINK);
      const id = link && propertyIdFromUrl(link.href);
      if (!id) continue;

      let btn = card.querySelector(':scope > .bu-btn');
      // Booking.com re-uses card elements when results change; rebuild if the property differs.
      if (btn && btn.dataset.buId !== id) {
        btn.remove();
        btn = null;
      }
      if (!btn) {
        btn = makeButton(id, () => card.querySelector(TITLE)?.textContent.trim() || id);
        btn.dataset.buId = id;
        card.classList.add('bu-card');
        card.prepend(btn);
      }

      const name = card.querySelector(TITLE)?.textContent.trim();
      if (name) namesOnPage.set(name, id);
      refreshStoredName(id, name);

      const isMarked = Boolean(state.marked[id]);
      updateButton(btn, isMarked);
      card.classList.toggle('bu-marked', isMarked);
      card.classList.toggle('bu-hidden', isMarked && state.hideMarked);
    }
  }

  // Map pins carry no property URL, only the name in their aria-label, so they are matched by
  // name. The longest matching name wins, so a pin for "Hotel A, Amsterdam" is not taken for
  // "Hotel A".
  function renderMarkers() {
    const names = new Map(namesOnPage);
    for (const [id, info] of Object.entries(state.marked)) {
      if (info.name && !names.has(info.name)) names.set(info.name, id);
    }
    for (const base of document.querySelectorAll(MARKER)) {
      const pin = base.closest('button') || base;
      const label = pin.getAttribute('aria-label') || '';
      let best = null;
      for (const [name, id] of names) {
        if (label.includes(`: ${name},`) && (!best || name.length > best.name.length)) {
          best = { name, id };
        }
      }
      const isMarked = Boolean(best && state.marked[best.id]);
      pin.classList.toggle('bu-pin-marked', isMarked);
      pin.classList.toggle('bu-hidden', isMarked && state.hideMarked);
      if (isMarked) pin.setAttribute('tabindex', '-1');
      else if (pin.getAttribute('tabindex') === '-1') pin.removeAttribute('tabindex');
    }
  }

  // The property's name on its own page: from the page's structured data (schema.org JSON-LD),
  // else from the page heading.
  function propertyPageName() {
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const name = JSON.parse(script.textContent).name;
        if (typeof name === 'string' && name.trim()) return name.trim();
      } catch {
        // Not valid JSON; try the next one.
      }
    }
    return document.querySelector('h1.pp-header__title, #hp_hotel_name h1, #hp_hotel_name h2')
      ?.textContent.trim() || null;
  }

  // Property detail page: one floating button.
  function renderPropertyPage() {
    const id = propertyIdFromUrl(location.href);
    if (!id) return;
    let btn = document.getElementById('bu-page-btn');
    if (!btn) {
      btn = makeButton(id, () => propertyPageName() || id);
      btn.id = 'bu-page-btn';
      btn.classList.add('bu-btn--floating');
      document.body.append(btn);
    }
    refreshStoredName(id, propertyPageName());
    updateButton(btn, Boolean(state.marked[id]));
  }

  function render() {
    renderCards();
    renderMarkers();
    renderPropertyPage();
  }

  loadState((loaded) => {
    Object.assign(state, loaded);
    render();

    // Results load and re-render dynamically (filters, sorting, "load more").
    let scheduled = false;
    new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        render();
      });
    }).observe(document.body, { childList: true, subtree: true });
  });

  // Keep every open tab in step with changes made elsewhere (other tabs, the popup, other
  // computers through the browser's sync).
  chrome.storage.onChanged.addListener((changes, area) => {
    if (applyStorageChanges(state, changes, area)) render();
  });
})();
