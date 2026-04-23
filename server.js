const express = require('express');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// In-memory store (persists while server is running)
let tasks = [
  {
    id: uuidv4(),
    title: 'Design mockups',
    column: 'todo',
    priority: 'high',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: uuidv4(),
    title: 'Set up project repo',
    column: 'inprogress',
    priority: 'medium',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: uuidv4(),
    title: 'Write project brief',
    column: 'done',
    priority: 'low',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

// GET /api/tasks — list all tasks
app.get('/api/tasks', (req, res) => {
  const { q } = req.query;
  let result = tasks;
  if (q) {
    const lc = q.toLowerCase();
    result = tasks.filter(t => t.title.toLowerCase().includes(lc));
  }
  res.json(result);
});

// POST /api/tasks — create a task
app.post('/api/tasks', (req, res) => {
  const { title, column = 'todo', priority = 'medium' } = req.body;
  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'title is required' });
  }
  const task = {
    id: uuidv4(),
    title: title.trim(),
    column,
    priority,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  tasks.push(task);
  res.status(201).json(task);
});

// PUT /api/tasks/:id — update a task
app.put('/api/tasks/:id', (req, res) => {
  const idx = tasks.findIndex(t => t.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'not found' });

  const { title, column, priority } = req.body;
  if (title !== undefined) tasks[idx].title = title.trim();
  if (column !== undefined) tasks[idx].column = column;
  if (priority !== undefined) tasks[idx].priority = priority;
  tasks[idx].updatedAt = new Date().toISOString();

  res.json(tasks[idx]);
});

// DELETE /api/tasks — clear all tasks
app.delete('/api/tasks', (req, res) => {
  tasks = [];
  res.json({ deleted: true });
});

// DELETE /api/tasks/:id — delete a single task
app.delete('/api/tasks/:id', (req, res) => {
  const idx = tasks.findIndex(t => t.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'not found' });
  tasks.splice(idx, 1);
  res.json({ deleted: true });
});

app.listen(PORT, () => {
  console.log(`Kanban API running at http://localhost:${PORT}`);
});
