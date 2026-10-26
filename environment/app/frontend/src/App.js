import React, { useCallback, useEffect, useState } from 'react';
import * as api from './api';
import './App.css';

function ProjectCard({ proj, formValue, onFormChange, onDelete, onAddMilestone, onPay, onRemove }) {
  async function handleAddSubmit(e) {
    e.preventDefault();
    await onAddMilestone(proj.id);
  }

  return (
    <div className="card" data-testid={`proj-${proj.id}`}>
      <div className="header-row">
        <h2 style={{ margin: 0 }}>{proj.name}</h2>
        <div>
          <span style={{ marginRight: '20px', fontSize: '18px', fontWeight: 'bold' }}>
            Budget: ${proj.budget.toFixed(2)}
          </span>
          <button className="btn-danger" onClick={() => onDelete(proj.id)} data-testid={`del-proj-${proj.id}`}>
            Delete Project
          </button>
        </div>
      </div>

      <div style={{ marginBottom: '5px', fontSize: '14px', color: '#666' }} data-testid={`alloc-${proj.id}`}>
        Allocated: {proj.totalAllocated.toFixed(2)}%
      </div>

      <div className="progress-track" data-testid={`prog-bar-${proj.id}`}>
        <div className="progress-fill" style={{ width: `${Math.min(100, proj.totalAllocated)}%` }} />
      </div>

      <div style={{ marginBottom: '20px' }}>
        {proj.milestones.length === 0 && <p style={{ color: '#6c757d' }}>No milestones defined.</p>}
        {proj.milestones.map((m) => (
          <div key={m.id} className="milestone-row" data-testid={`mile-${m.id}`}>
            <div style={{ flexGrow: 1 }}>
              <span className={`status-badge status-${m.status}`} data-testid={`status-${m.id}`}>
                {m.status}
              </span>
              <strong>{m.title}</strong> ({m.percent}%)
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
              <span data-testid={`payout-${m.id}`}>Payout: ${m.payout.toFixed(2)}</span>
              <div>
                {m.status === 'Pending' && (
                  <button
                    className="btn-small btn-success"
                    onClick={() => onPay(proj.id, m.id)}
                    data-testid={`pay-${m.id}`}
                  >
                    Mark Paid
                  </button>
                )}
                <button
                  className="btn-small btn-danger"
                  onClick={() => onRemove(proj.id, m.id)}
                  data-testid={`del-mile-${m.id}`}
                >
                  Remove
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <form
        onSubmit={handleAddSubmit}
        style={{ background: '#f8f9fa', padding: '15px', borderRadius: '6px', border: '1px solid #dee2e6' }}
      >
        <input
          value={formValue.title || ''}
          onChange={(e) => onFormChange(proj.id, 'title', e.target.value)}
          placeholder="Milestone Name"
          required
          style={{ width: '250px' }}
        />
        <input
          value={formValue.percent || ''}
          onChange={(e) => onFormChange(proj.id, 'percent', e.target.value)}
          type="number"
          step="0.01"
          placeholder="Percentage (%)"
          required
          style={{ width: '120px' }}
        />
        <button type="submit" data-testid={`add-mile-btn-${proj.id}`}>
          Add Milestone
        </button>
      </form>
    </div>
  );
}

export default function App() {
  const [projects, setProjects] = useState([]);
  const [newProjName, setNewProjName] = useState('');
  const [newBudget, setNewBudget] = useState('');
  const [forms, setForms] = useState({});
  const [error, setError] = useState('');

  const fetchProjects = useCallback(async () => {
    setProjects(await api.getProjects());
  }, []);

  useEffect(() => {
    fetchProjects().catch((e) => setError(e.message));
  }, [fetchProjects]);

  async function handleCreateProject(e) {
    e.preventDefault();
    setError('');
    try {
      await api.createProject(newProjName, newBudget);
      setNewProjName('');
      setNewBudget('');
      await fetchProjects();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteProject(id) {
    setError('');
    try {
      await api.deleteProject(id);
      await fetchProjects();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAddMilestone(projId) {
    setError('');
    try {
      const form = forms[projId] || {};
      await api.addMilestone(projId, form.title, form.percent);
      setForms((prev) => ({ ...prev, [projId]: { title: '', percent: '' } }));
      await fetchProjects();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handlePay(projId, milestoneId) {
    setError('');
    try {
      await api.payMilestone(projId, milestoneId);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRemove(projId, milestoneId) {
    setError('');
    try {
      await api.removeMilestone(projId, milestoneId);
      await fetchProjects();
    } catch (err) {
      setError(err.message);
    }
  }

  function updateForm(id, field, value) {
    setForms((prev) => ({ ...prev, [id]: { ...(prev[id] || {}), [field]: value } }));
  }

  return (
    <div className="container">
      <h1>MileTracker Dashboard</h1>

      {error && (
        <div className="banner banner--error" data-testid="error-banner">
          {error}
        </div>
      )}

      <form className="card" onSubmit={handleCreateProject} style={{ background: '#fff' }}>
        <input
          value={newProjName}
          onChange={(e) => setNewProjName(e.target.value)}
          placeholder="Project Name"
          required
          style={{ width: '250px' }}
        />
        <input
          value={newBudget}
          onChange={(e) => setNewBudget(e.target.value)}
          type="number"
          step="0.01"
          placeholder="Total Budget ($)"
          required
        />
        <button type="submit" data-testid="create-proj-btn">
          Create Project
        </button>
      </form>

      {projects.map((proj) => (
        <ProjectCard
          key={proj.id}
          proj={proj}
          formValue={forms[proj.id] || {}}
          onFormChange={updateForm}
          onDelete={handleDeleteProject}
          onAddMilestone={handleAddMilestone}
          onPay={handlePay}
          onRemove={handleRemove}
        />
      ))}
    </div>
  );
}
