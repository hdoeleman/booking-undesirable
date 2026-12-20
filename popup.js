const hideBox = document.getElementById('hide');
const list = document.getElementById('list');
const count = document.getElementById('count');
const clearBtn = document.getElementById('clear');

// Filled by loadState (shared.js) and kept current by applyStorageChanges.
const state = { marked: {}, hideMarked: false };

function render() {
  const entries = Object.entries(state.marked).sort((a, b) => b[1].markedAt - a[1].markedAt);
  count.textContent = `${entries.length} marked`;
  clearBtn.hidden = entries.length === 0;
  hideBox.checked = state.hideMarked;
  list.replaceChildren();

  if (entries.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'Nothing marked yet. Use the "✕ Undesirable" button on a Booking.com listing.';
    list.append(li);
    return;
  }

  for (const [id, info] of entries) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = propertyUrlFromId(id);
    a.target = '_blank';
    a.textContent = info.name || id;
    a.title = `${info.name || id}, marked ${new Date(info.markedAt).toLocaleDateString()}`;
    const btn = document.createElement('button');
    btn.textContent = 'Unmark';
    btn.addEventListener('click', () => removeMarks([id]));
    li.append(a, btn);
    list.append(li);
  }
}

loadState((loaded) => {
  Object.assign(state, loaded);
  render();
});

// Changes made here, in a Booking.com tab or on another computer all arrive through this.
chrome.storage.onChanged.addListener((changes, area) => {
  if (applyStorageChanges(state, changes, area)) render();
});

hideBox.addEventListener('change', () => saveHideMarked(hideBox.checked));

clearBtn.addEventListener('click', () => {
  if (!confirm('Remove all undesirable marks? This also removes them on your other computers.')) return;
  removeMarks(Object.keys(state.marked));
});
