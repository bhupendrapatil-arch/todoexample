/* ── API helpers ── */
const API = 'http://localhost:3000/api';

async function apiFetch(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

const api = {
  getTasks:   (q)       => apiFetch(`/tasks${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  createTask: (data)    => apiFetch('/tasks',       { method: 'POST',   body: JSON.stringify(data) }),
  updateTask: (id, data)=> apiFetch(`/tasks/${id}`, { method: 'PUT',    body: JSON.stringify(data) }),
  deleteTask: (id)      => apiFetch(`/tasks/${id}`, { method: 'DELETE' }),
  clearAll:   ()        => apiFetch('/tasks',        { method: 'DELETE' }),
};

/* ── State ── */
let tasks = [];
let draggedId = null;
let editingId = null;
let searchQuery = '';
let confirmResolve = null;

/* ── DOM refs ── */
const lists    = { todo: document.getElementById('list-todo'), inprogress: document.getElementById('list-inprogress'), done: document.getElementById('list-done') };
const counts   = { todo: document.getElementById('count-todo'), inprogress: document.getElementById('count-inprogress'), done: document.getElementById('count-done') };
const columns  = document.querySelectorAll('.column');

const addInput    = document.getElementById('new-task-input');
const addPriority = document.getElementById('new-task-priority');
const addColumn   = document.getElementById('new-task-column');
const addBtn      = document.getElementById('add-task-btn');
const searchInput = document.getElementById('search-input');
const clearAllBtn = document.getElementById('clear-all-btn');

const editModal   = document.getElementById('edit-modal');
const editTitle   = document.getElementById('edit-title-input');
const editPri     = document.getElementById('edit-priority-select');
const editSaveBtn = document.getElementById('edit-save-btn');
const editCancel  = document.getElementById('edit-cancel-btn');

const confirmModal  = document.getElementById('confirm-modal');
const confirmMsg    = document.getElementById('confirm-message');
const confirmOkBtn  = document.getElementById('confirm-ok-btn');
const confirmCancel = document.getElementById('confirm-cancel-btn');

const toast = document.getElementById('toast');

/* ── Render ── */
function formatTime(iso) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function renderCard(task) {
  const card = document.createElement('div');
  card.className = 'card';
  card.dataset.id = task.id;
  card.dataset.priority = task.priority;
  card.draggable = true;

  card.innerHTML = `
    <div class="card-top">
      <span class="card-title" title="Click to edit">${escHtml(task.title)}</span>
      <div class="card-actions">
        <button class="card-btn edit-btn" title="Edit">✎</button>
        <button class="card-btn delete-btn" title="Delete">✕</button>
      </div>
    </div>
    <div class="card-meta">
      <span class="priority-pill ${task.priority}">${task.priority}</span>
      <span class="card-timestamp">${formatTime(task.updatedAt)}</span>
    </div>
  `;

  // Drag events
  card.addEventListener('dragstart', onDragStart);
  card.addEventListener('dragend',   onDragEnd);

  // Edit on title click
  card.querySelector('.card-title').addEventListener('click', () => openEdit(task));

  // Edit button
  card.querySelector('.edit-btn').addEventListener('click', (e) => { e.stopPropagation(); openEdit(task); });

  // Delete button
  card.querySelector('.delete-btn').addEventListener('click', async (e) => {
    e.stopPropagation();
    const ok = await confirm(`Delete "${task.title}"?`);
    if (!ok) return;
    await api.deleteTask(task.id);
    showToast('Task deleted');
    await loadTasks();
  });

  return card;
}

function renderBoard(taskList) {
  Object.values(lists).forEach(l => (l.innerHTML = ''));
  Object.entries(counts).forEach(([, el]) => (el.textContent = '0'));

  const colCounts = { todo: 0, inprogress: 0, done: 0 };

  taskList.forEach(task => {
    const col = task.column in lists ? task.column : 'todo';
    lists[col].appendChild(renderCard(task));
    colCounts[col]++;
  });

  Object.entries(colCounts).forEach(([col, n]) => {
    counts[col].textContent = n;
  });
}

/* ── Data load ── */
async function loadTasks() {
  try {
    tasks = await api.getTasks(searchQuery);
    renderBoard(tasks);
  } catch (err) {
    showToast(`Failed to load tasks: ${err.message}`, true);
  }
}

/* ── Add task ── */
addBtn.addEventListener('click', addTask);
addInput.addEventListener('keydown', e => { if (e.key === 'Enter') addTask(); });

async function addTask() {
  const title = addInput.value.trim();
  if (!title) { addInput.focus(); return; }
  try {
    await api.createTask({ title, column: addColumn.value, priority: addPriority.value });
    addInput.value = '';
    showToast('Task added');
    await loadTasks();
  } catch (err) {
    showToast(`Error: ${err.message}`, true);
  }
}

/* ── Edit modal ── */
function openEdit(task) {
  editingId = task.id;
  editTitle.value = task.title;
  editPri.value   = task.priority;
  editModal.hidden = false;
  editTitle.focus();
  editTitle.select();
}

editSaveBtn.addEventListener('click', saveEdit);
editTitle.addEventListener('keydown', e => { if (e.key === 'Enter') saveEdit(); });
editCancel.addEventListener('click', () => { editModal.hidden = true; editingId = null; });
editModal.addEventListener('click', e => { if (e.target === editModal) { editModal.hidden = true; editingId = null; } });

async function saveEdit() {
  const title = editTitle.value.trim();
  if (!title) { editTitle.focus(); return; }
  try {
    await api.updateTask(editingId, { title, priority: editPri.value });
    editModal.hidden = true;
    editingId = null;
    showToast('Task updated');
    await loadTasks();
  } catch (err) {
    showToast(`Error: ${err.message}`, true);
  }
}

/* ── Drag & drop ── */
function onDragStart(e) {
  draggedId = e.currentTarget.dataset.id;
  e.currentTarget.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', draggedId);
}

function onDragEnd(e) {
  e.currentTarget.classList.remove('dragging');
  columns.forEach(c => c.classList.remove('drag-over'));
}

columns.forEach(col => {
  col.addEventListener('dragover', e => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    col.classList.add('drag-over');
  });
  col.addEventListener('dragleave', e => {
    if (!col.contains(e.relatedTarget)) col.classList.remove('drag-over');
  });
  col.addEventListener('drop', async e => {
    e.preventDefault();
    col.classList.remove('drag-over');
    const targetColumn = col.dataset.column;
    if (!draggedId) return;

    const task = tasks.find(t => t.id === draggedId);
    if (!task || task.column === targetColumn) return;

    // Confirm before moving to Done
    if (targetColumn === 'done') {
      const ok = await confirm(`Mark "${task.title}" as Done?`);
      if (!ok) return;
    }

    try {
      await api.updateTask(draggedId, { column: targetColumn });
      showToast('Task moved');
      await loadTasks();
    } catch (err) {
      showToast(`Error: ${err.message}`, true);
    }
  });
});

/* ── Search ── */
let searchTimer;
searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    searchQuery = searchInput.value.trim();
    loadTasks();
  }, 250);
});

/* ── Clear all ── */
clearAllBtn.addEventListener('click', async () => {
  if (!tasks.length) return;
  const ok = await confirm('Remove ALL tasks from the board? This cannot be undone.');
  if (!ok) return;
  try {
    await api.clearAll();
    showToast('Board cleared');
    await loadTasks();
  } catch (err) {
    showToast(`Error: ${err.message}`, true);
  }
});

/* ── Confirm dialog ── */
function confirm(message) {
  return new Promise(resolve => {
    confirmMsg.textContent = message;
    confirmModal.hidden = false;
    confirmResolve = resolve;
  });
}

confirmOkBtn.addEventListener('click', () => {
  confirmModal.hidden = true;
  if (confirmResolve) { confirmResolve(true); confirmResolve = null; }
});

confirmCancel.addEventListener('click', () => {
  confirmModal.hidden = true;
  if (confirmResolve) { confirmResolve(false); confirmResolve = null; }
});

confirmModal.addEventListener('click', e => {
  if (e.target === confirmModal) {
    confirmModal.hidden = true;
    if (confirmResolve) { confirmResolve(false); confirmResolve = null; }
  }
});

/* ── Toast ── */
let toastTimer;
function showToast(msg, isError = false) {
  toast.textContent = msg;
  toast.className = `toast${isError ? ' error' : ''}`;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 2800);
}

/* ── Utility ── */
function escHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

/* ── Init ── */
loadTasks();
