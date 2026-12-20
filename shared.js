// Storage: chrome.storage.sync, which the browser's sync service may copy to other computers
// (Chrome Sync does, for the same signed-in profile; see the README for other browsers). Layout:
//   "p:<country>/<slug>": { name: string, markedAt: number }   one entry per marked property
//   hideMarked: boolean   true = remove marked cards and map pins, false = dim them
// One entry per property because sync storage allows at most 8 KB per entry (and 100 KB and
// 512 entries in total), so a single list of all marks would fill up after about 100 properties.

const MARK_PREFIX = 'p:';

// Turns any Booking.com property URL into a stable id, e.g.
// https://www.booking.com/hotel/nl/bob-w-oosterpark.en-gb.html?aid=1 -> "nl/bob-w-oosterpark"
function propertyIdFromUrl(href) {
  try {
    const path = new URL(href, location.origin).pathname;
    const m = path.match(/^\/hotel\/([a-z]{2})\/([^./]+)/i);
    return m ? `${m[1].toLowerCase()}/${m[2].toLowerCase()}` : null;
  } catch {
    return null;
  }
}

function propertyUrlFromId(id) {
  return `https://www.booking.com/hotel/${id}.html`;
}

// Reads everything into { marked: { id: { name, markedAt } }, hideMarked }.
function loadState(callback) {
  chrome.storage.sync.get(null, (all) => {
    const marked = {};
    for (const [key, value] of Object.entries(all)) {
      if (key.startsWith(MARK_PREFIX)) marked[key.slice(MARK_PREFIX.length)] = value;
    }
    callback({ marked, hideMarked: Boolean(all.hideMarked) });
  });
}

// Applies a chrome.storage.onChanged event to a state object from loadState.
// Returns true if anything in it changed.
function applyStorageChanges(state, changes, area) {
  if (area !== 'sync') return false;
  let changed = false;
  for (const [key, { newValue }] of Object.entries(changes)) {
    if (key.startsWith(MARK_PREFIX)) {
      const id = key.slice(MARK_PREFIX.length);
      if (newValue) state.marked[id] = newValue;
      else delete state.marked[id];
      changed = true;
    } else if (key === 'hideMarked') {
      state.hideMarked = Boolean(newValue);
      changed = true;
    }
  }
  return changed;
}

function saveMark(id, info) {
  chrome.storage.sync.set({ [MARK_PREFIX + id]: info });
}

function removeMarks(ids) {
  chrome.storage.sync.remove(ids.map((id) => MARK_PREFIX + id));
}

function saveHideMarked(value) {
  chrome.storage.sync.set({ hideMarked: value });
}
