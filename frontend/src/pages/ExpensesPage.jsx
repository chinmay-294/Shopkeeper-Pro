import { useEffect, useState, useCallback } from 'react';
import { expenseService } from '../services/endpoints';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import { useDebounce } from '../hooks/useDebounce';
import { Modal } from '../components/Modal';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { EmptyState } from '../components/EmptyState';
import { Icon } from '../components/Icons';
import { formatCurrency, formatDate, toInputDate, getErrorMessage } from '../utils/formatters';

const EXPENSE_CATEGORIES = [
  'Rent',
  'Electricity & Utilities',
  'Staff Salaries',
  'Transport & Delivery',
  'Packaging Supplies',
  'Maintenance & Repairs',
  'Marketing',
  'Miscellaneous',
];

const INITIAL_FORM = {
  category: 'Electricity & Utilities',
  description: '',
  amount: '',
  expenseDate: new Date().toISOString().split('T')[0],
  paymentMethod: 'CASH',
  notes: '',
};

export function ExpensesPage() {
  const { isManagerOrAdmin } = useAuth();
  const { notify } = useNotification();

  const [expenses, setExpenses] = useState([]);
  const [totalAmount, setTotalAmount] = useState(0);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    try {
      const data = await expenseService.list({
        search: debouncedSearch || undefined,
        category: categoryFilter || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      setExpenses(data.expenses);
      setTotalAmount(data.totalAmount);
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to load expenses.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, categoryFilter, startDate, endDate, notify]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...INITIAL_FORM, expenseDate: new Date().toISOString().split('T')[0] });
    setModalOpen(true);
  };

  const openEdit = (exp) => {
    setEditing(exp);
    setForm({
      category: exp.category,
      description: exp.description,
      amount: String(exp.amount),
      expenseDate: toInputDate(exp.expenseDate),
      paymentMethod: exp.paymentMethod,
      notes: exp.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.category.trim() || !form.description.trim() || Number(form.amount) <= 0) {
      notify('Category, description, and a positive amount are required.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        category: form.category.trim(),
        description: form.description.trim(),
        amount: Number(form.amount),
        expenseDate: form.expenseDate,
        paymentMethod: form.paymentMethod,
        notes: form.notes.trim() || null,
      };
      if (editing) {
        await expenseService.update(editing.id, payload);
        notify('Expense updated.', 'success');
      } else {
        await expenseService.create(payload);
        notify('Expense recorded.', 'success');
      }
      setModalOpen(false);
      loadExpenses();
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to save expense.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (exp) => {
    if (!window.confirm(`Delete expense "${exp.description}"?`)) return;
    try {
      await expenseService.remove(exp.id);
      notify('Expense deleted.', 'success');
      loadExpenses();
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to delete expense.'), 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Expenses</h1>
          <p className="page-subtitle">Track store overheads, rent, utilities, and operating expenses</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          <Icon name="plus" size={16} />
          Add Expense
        </button>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Expense Ledger</h2>
            <p className="card-subtitle">
              Filtered Total: <strong className="text-danger">{formatCurrency(totalAmount)}</strong>
            </p>
          </div>
        </div>
        <div className="card-body">
          <div className="toolbar">
            <div className="toolbar-filters">
              <div className="search-input-wrap">
                <Icon name="search" size={16} />
                <input
                  type="text"
                  className="form-control"
                  placeholder="Search description or category..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <select
                className="form-control"
                style={{ width: 200 }}
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="">All Categories</option>
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>

              <input
                type="date"
                className="form-control"
                style={{ width: 155 }}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
              <input
                type="date"
                className="form-control"
                style={{ width: 155 }}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>

          {loading ? (
            <LoadingSpinner message="Loading expenses..." />
          ) : expenses.length === 0 ? (
            <EmptyState
              title="No expenses recorded"
              description="Add store expenses to track operating costs and net profit accurately."
              action={
                <button type="button" className="btn btn-primary" onClick={openCreate}>
                  <Icon name="plus" size={16} /> Add Expense
                </button>
              }
            />
          ) : (
            <div className="table-container">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Category</th>
                    <th>Description</th>
                    <th>Payment</th>
                    <th>Recorded By</th>
                    <th className="text-right">Amount</th>
                    {isManagerOrAdmin ? <th className="text-right">Actions</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {expenses.map((exp) => (
                    <tr key={exp.id}>
                      <td>{formatDate(exp.expenseDate)}</td>
                      <td><span className="badge badge-neutral">{exp.category}</span></td>
                      <td>
                        <div className="font-semibold">{exp.description}</div>
                        {exp.notes ? <div className="text-muted" style={{ fontSize: 12 }}>{exp.notes}</div> : null}
                      </td>
                      <td>{exp.paymentMethod}</td>
                      <td>{exp.user?.name || '-'}</td>
                      <td className="text-right font-semibold text-danger">{formatCurrency(exp.amount)}</td>
                      {isManagerOrAdmin ? (
                        <td className="text-right">
                          <div className="action-group">
                            <button type="button" className="btn btn-ghost btn-icon" onClick={() => openEdit(exp)} title="Edit">
                              <Icon name="edit" size={15} />
                            </button>
                            <button type="button" className="btn btn-ghost btn-icon text-danger" onClick={() => handleDelete(exp)} title="Delete">
                              <Icon name="trash" size={15} />
                            </button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Add/Edit Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Expense' : 'Add New Expense'}
      >
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Category <span className="required">*</span></label>
              <select
                className="form-control"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Amount <span className="required">*</span></label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                className="form-control"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Expense Date <span className="required">*</span></label>
              <input
                type="date"
                className="form-control"
                value={form.expenseDate}
                onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Payment Method</label>
              <select
                className="form-control"
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="CARD">Card</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
              </select>
            </div>
            <div className="form-group full-width">
              <label className="form-label">Description <span className="required">*</span></label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g., Monthly store electricity bill"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                required
              />
            </div>
            <div className="form-group full-width">
              <label className="form-label">Notes</label>
              <input
                type="text"
                className="form-control"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Expense'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
