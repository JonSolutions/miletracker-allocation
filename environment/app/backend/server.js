const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// In-memory data store. Kept intentionally simple since the app only
// needs to survive a single server process lifetime for this exercise.
let projects = [];
let nextProjectId = 1;
let nextMilestoneId = 1;

function findProject(id) {
  return projects.find((p) => p.id === id) || null;
}

function enrichProject(proj) {
  let totalAllocated = 0;
  proj.milestones.forEach((m) => {
    totalAllocated += m.percent;
    m.payout = Math.floor(proj.budget * (m.percent / 100) * 100) / 100;
  });
  return { ...proj, totalAllocated: Math.round(totalAllocated * 100) / 100, milestones: proj.milestones.filter((m) => !m.archived) };
}

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/projects', (req, res) => {
  res.json(projects.map(enrichProject));
});

app.post('/api/projects', (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const budget = Number(req.body.budget);
  if (!name || !Number.isFinite(budget) || budget <= 0) {
    return res.status(400).json({ error: 'name and a positive budget are required' });
  }
  const newProject = { id: nextProjectId++, name, budget, milestones: [] };
  projects.push(newProject);
  res.status(201).json(enrichProject(newProject));
});

app.delete('/api/projects/:id', (req, res) => {
  const id = req.params.id;
  const index = projects.findIndex((p) => p.id === id);
  if (index === -1) {
    return res.status(404).json({ error: `no project with id ${id}` });
  }
  projects.splice(index, 1);
  res.status(200).json({ deleted: true, id });
});

app.post('/api/projects/:id/milestones', (req, res) => {
  const id = Number(req.params.id);
  const proj = findProject(id);
  if (!proj) {
    return res.status(404).json({ error: `no project with id ${id}` });
  }
  const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
  const percent = Number(req.body.percent);
  if (!title || !Number.isFinite(percent) || percent <= 0) {
    return res.status(400).json({ error: 'title and a positive percentage are required' });
  }

  const currentAllocated = proj.milestones.filter((m) => !m.archived).reduce((sum, m) => sum + m.percent, 0);
  if (currentAllocated + percent >= 100) {
    return res.status(400).json({ error: 'this would exceed 100% allocation' });
  }

  const newMilestone = { id: nextMilestoneId++, title, percent, status: 'Pending', archived: false };
  proj.milestones.push(newMilestone);
  res.status(201).json(enrichProject(proj));
});

app.put('/api/projects/:pId/milestones/:mId/pay', (req, res) => {
  const pId = Number(req.params.pId);
  const mId = Number(req.params.mId);
  const proj = findProject(pId);
  if (!proj) {
    return res.status(404).json({ error: `no project with id ${pId}` });
  }
  const milestone = proj.milestones.find((m) => m.id === mId);
  if (!milestone) {
    return res.status(404).json({ error: `no milestone with id ${mId}` });
  }
  milestone.status = 'Paid';
  res.status(200).json(enrichProject(proj));
});

app.delete('/api/projects/:pId/milestones/:mId', (req, res) => {
  const pId = Number(req.params.pId);
  const mId = Number(req.params.mId);
  const proj = findProject(pId);
  if (!proj) {
    return res.status(404).json({ error: `no project with id ${pId}` });
  }
  const milestone = proj.milestones.find((m) => m.id === mId);
  if (!milestone) {
    return res.status(404).json({ error: `no milestone with id ${mId}` });
  }
  milestone.archived = true;
  res.status(200).json(enrichProject(proj));
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`MileTracker backend listening on port ${PORT}`);
});

module.exports = app;
