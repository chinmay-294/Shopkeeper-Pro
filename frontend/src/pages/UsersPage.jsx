import { useEffect, useState, useCallback } from 'react';
import { authService } from '../services/endpoints';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import { Modal } from '../components/Modal';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { Icon } from '../components/Icons';
import { formatDate, getErrorMessage } from '../utils/formatters';

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const { notify } = useNotification();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'CASHIER' });
  const [saving, setSaving] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await authService.listUsers();
      setUsers(data);
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to load staff accounts.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await authService.createUser(form);
      notify('Staff account created.', 'success');
      setModalOpen(false);
      setForm({ name: '', email: '', password: '', role: 'CASHIER' });
      loadUsers();
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to create user.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (u) => {
    try {
      await authService.updateUser(u.id, { isActive: !u.isActive });
      notify(`User ${u.isActive ? 'deactivated' : 'activated'}.`, 'success');
      loadUsers();
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to update user status.'), 'error');
    }
  };

  const handleRoleChange = async (u, role) => {
    try {
      await authService.updateUser(u.id, { role });
      notify('Role updated.', 'success');
      loadUsers();
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to update role.'), 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Users & Access Control</h1>
          <p className="page-subtitle">Manage administrator, manager, and cashier accounts</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setModalOpen(true)}>
          <Icon name="plus" size={16} />
          Add Staff User
        </button>
      </div>

      <div className="card">
        <div className="card-body">
          {loading ? (
            <LoadingSpinner message="Loading users..." />
          ) : (
            <div className="table-container">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Created</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="font-semibold">
                        {u.name} {u.id === currentUser?.id ? <span className="badge badge-info">You</span> : null}
                      </td>
                      <td>{u.email}</td>
                      <td>
                        <select
                          className="form-control"
                          style={{ width: 140, padding: '5px 8px' }}
                          value={u.role}
                          disabled={u.id === currentUser?.id}
                          onChange={(e) => handleRoleChange(u, e.target.value)}
                        >
                          <option value="ADMIN">ADMIN</option>
                          <option value="MANAGER">MANAGER</option>
                          <option value="CASHIER">CASHIER</option>
                        </select>
                      </td>
                      <td>
                        <span className={`badge ${u.isActive ? 'badge-success' : 'badge-danger'}`}>
                          {u.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td>{formatDate(u.createdAt)}</td>
                      <td className="text-right">
                        {u.id !== currentUser?.id ? (
                          <button
                            type="button"
                            className={`btn btn-sm ${u.isActive ? 'btn-secondary' : 'btn-success'}`}
                            onClick={() => handleToggleActive(u)}
                          >
                            {u.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Create Staff Account">
        <form onSubmit={handleCreateUser} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-group">
            <label className="form-label">Full Name <span className="required">*</span></label>
            <input
              type="text"
              className="form-control"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Email <span className="required">*</span></label>
            <input
              type="email"
              className="form-control"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Password <span className="required">*</span></label>
            <input
              type="password"
              minLength={6}
              className="form-control"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Role</label>
            <select
              className="form-control"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            >
              <option value="CASHIER">CASHIER (POS, Sales, Customers, Expenses)</option>
              <option value="MANAGER">MANAGER (Full Store Operations)</option>
              <option value="ADMIN">ADMIN (Full Access + User Management)</option>
            </select>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Creating...' : 'Create User'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
