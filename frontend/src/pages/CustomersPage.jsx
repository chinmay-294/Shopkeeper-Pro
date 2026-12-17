import { useEffect, useState, useCallback } from 'react';
import { customerService } from '../services/endpoints';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import { useDebounce } from '../hooks/useDebounce';
import { Modal } from '../components/Modal';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { EmptyState } from '../components/EmptyState';
import { Icon } from '../components/Icons';
import { formatCurrency, formatDateTime, getErrorMessage } from '../utils/formatters';

const EMPTY_FORM = { name: '', phone: '', email: '', address: '', outstandingBalance: '0', notes: '' };

export function CustomersPage() {
  const { isManagerOrAdmin } = useAuth();
  const { notify } = useNotification();

  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [detailCustomer, setDetailCustomer] = useState(null);
  const [payForm, setPayForm] = useState({ amount: '', paymentMethod: 'CASH', notes: '' });

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await customerService.list({ search: debouncedSearch || undefined });
      setCustomers(data);
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to load customers.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, notify]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (c) => {
    setEditing(c);
    setForm({
      name: c.name,
      phone: c.phone,
      email: c.email || '',
      address: c.address || '',
      outstandingBalance: String(c.outstandingBalance || 0),
      notes: c.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) {
      notify('Name and phone number are required.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || null,
        address: form.address.trim() || null,
        outstandingBalance: Number(form.outstandingBalance) || 0,
        notes: form.notes.trim() || null,
      };
      if (editing) {
        await customerService.update(editing.id, payload);
        notify('Customer updated.', 'success');
      } else {
        await customerService.create(payload);
        notify('Customer added.', 'success');
      }
      setModalOpen(false);
      loadCustomers();
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to save customer.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c) => {
    if (!window.confirm(`Delete customer "${c.name}"?`)) return;
    try {
      await customerService.remove(c.id);
      notify('Customer deleted.', 'success');
      loadCustomers();
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to delete customer.'), 'error');
    }
  };

  const openDetails = async (id) => {
    try {
      const detail = await customerService.getById(id);
      setDetailCustomer(detail);
      setPayForm({ amount: String(detail.outstandingBalance || ''), paymentMethod: 'CASH', notes: '' });
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to load customer details.'), 'error');
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!detailCustomer) return;
    try {
      await customerService.recordPayment(detailCustomer.id, {
        amount: Number(payForm.amount),
        paymentMethod: payForm.paymentMethod,
        notes: payForm.notes,
      });
      notify('Payment recorded and balance updated.', 'success');
      openDetails(detailCustomer.id);
      loadCustomers();
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to record payment.'), 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Customers</h1>
          <p className="page-subtitle">Manage customer profiles, purchase history, and credit balances</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          <Icon name="plus" size={16} />
          Add Customer
        </button>
      </div>

      <div className="card">
        <div className="card-body">
          <div className="toolbar">
            <div className="search-input-wrap">
              <Icon name="search" size={16} />
              <input
                type="text"
                className="form-control"
                placeholder="Search customer by name, phone, or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          {loading ? (
            <LoadingSpinner message="Loading customers..." />
          ) : customers.length === 0 ? (
            <EmptyState
              title="No customers found"
              description="Add customers to track purchase history and credit balances."
              action={
                <button type="button" className="btn btn-primary" onClick={openCreate}>
                  <Icon name="plus" size={16} /> Add Customer
                </button>
              }
            />
          ) : (
            <div className="table-container">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Phone</th>
                    <th>Email / Address</th>
                    <th className="text-right">Orders</th>
                    <th className="text-right">Total Purchases</th>
                    <th className="text-right">Outstanding</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((c) => (
                    <tr key={c.id}>
                      <td className="font-semibold">{c.name}</td>
                      <td>{c.phone}</td>
                      <td>
                        <div>{c.email || '-'}</div>
                        {c.address ? <div className="text-muted" style={{ fontSize: 12 }}>{c.address}</div> : null}
                      </td>
                      <td className="text-right">{c.purchaseCount}</td>
                      <td className="text-right font-semibold">{formatCurrency(c.totalPurchases)}</td>
                      <td className="text-right">
                        <span className={c.outstandingBalance > 0 ? 'text-danger font-semibold' : 'text-muted'}>
                          {formatCurrency(c.outstandingBalance)}
                        </span>
                      </td>
                      <td className="text-right">
                        <div className="action-group">
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => openDetails(c.id)}>
                            <Icon name="eye" size={14} /> History
                          </button>
                          <button type="button" className="btn btn-ghost btn-icon" onClick={() => openEdit(c)} title="Edit">
                            <Icon name="edit" size={15} />
                          </button>
                          {isManagerOrAdmin ? (
                            <button type="button" className="btn btn-ghost btn-icon text-danger" onClick={() => handleDelete(c)} title="Delete">
                              <Icon name="trash" size={15} />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Add/Edit Customer Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Customer' : 'Add Customer'}
      >
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Name <span className="required">*</span></label>
              <input
                type="text"
                className="form-control"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Phone Number <span className="required">*</span></label>
              <input
                type="text"
                className="form-control"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Email</label>
              <input
                type="email"
                className="form-control"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Outstanding Balance</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="form-control"
                value={form.outstandingBalance}
                onChange={(e) => setForm({ ...form, outstandingBalance: e.target.value })}
              />
            </div>
            <div className="form-group full-width">
              <label className="form-label">Address</label>
              <textarea
                rows={2}
                className="form-control"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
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
              {saving ? 'Saving...' : 'Save Customer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Customer Purchase History & Settlement Modal */}
      <Modal
        isOpen={Boolean(detailCustomer)}
        onClose={() => setDetailCustomer(null)}
        title={`Customer Profile: ${detailCustomer?.name || ''}`}
        wide
      >
        {detailCustomer ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="form-grid-3">
              <div className="card" style={{ padding: 14 }}>
                <div className="text-muted" style={{ fontSize: 12 }}>Total Purchases</div>
                <div className="font-semibold" style={{ fontSize: 18 }}>{formatCurrency(detailCustomer.totalPurchases)}</div>
              </div>
              <div className="card" style={{ padding: 14 }}>
                <div className="text-muted" style={{ fontSize: 12 }}>Completed Orders</div>
                <div className="font-semibold" style={{ fontSize: 18 }}>{detailCustomer.purchaseCount}</div>
              </div>
              <div className="card" style={{ padding: 14 }}>
                <div className="text-muted" style={{ fontSize: 12 }}>Outstanding Balance</div>
                <div className={`font-semibold ${detailCustomer.outstandingBalance > 0 ? 'text-danger' : 'text-success'}`} style={{ fontSize: 18 }}>
                  {formatCurrency(detailCustomer.outstandingBalance)}
                </div>
              </div>
            </div>

            {detailCustomer.outstandingBalance > 0 ? (
              <form onSubmit={handleRecordPayment} className="card" style={{ padding: 14, background: 'var(--bg-muted)' }}>
                <div className="font-semibold" style={{ marginBottom: 10 }}>Settle Outstanding Balance</div>
                <div className="form-grid-3">
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={detailCustomer.outstandingBalance}
                    className="form-control"
                    placeholder="Amount"
                    value={payForm.amount}
                    onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                    required
                  />
                  <select
                    className="form-control"
                    value={payForm.paymentMethod}
                    onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })}
                  >
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="CARD">Card</option>
                  </select>
                  <button type="submit" className="btn btn-success">Record Payment</button>
                </div>
              </form>
            ) : null}

            <div>
              <h4 style={{ marginBottom: 10 }}>Purchase History</h4>
              {detailCustomer.sales?.length === 0 ? (
                <p className="text-muted">No invoices recorded for this customer yet.</p>
              ) : (
                <div className="table-container">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Invoice #</th>
                        <th>Date</th>
                        <th>Status</th>
                        <th className="text-right">Total</th>
                        <th className="text-right">Paid</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailCustomer.sales.map((s) => (
                        <tr key={s.id}>
                          <td className="font-mono font-semibold">{s.invoiceNumber}</td>
                          <td style={{ fontSize: 12.5 }}>{formatDateTime(s.saleDate)}</td>
                          <td>
                            <span className={`badge ${s.status === 'COMPLETED' ? 'badge-success' : 'badge-danger'}`}>
                              {s.status}
                            </span>
                          </td>
                          <td className="text-right font-semibold">{formatCurrency(s.totalAmount)}</td>
                          <td className="text-right">{formatCurrency(s.paidAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
