import { useEffect, useState, useCallback } from 'react';
import { supplierService } from '../services/endpoints';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import { useDebounce } from '../hooks/useDebounce';
import { Modal } from '../components/Modal';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { EmptyState } from '../components/EmptyState';
import { Icon } from '../components/Icons';
import { formatCurrency, formatDateTime, getErrorMessage } from '../utils/formatters';

const EMPTY_FORM = {
  name: '',
  contactPerson: '',
  phone: '',
  email: '',
  address: '',
  outstandingPayment: '0',
  notes: '',
};

export function SuppliersPage() {
  const { isManagerOrAdmin } = useAuth();
  const { notify } = useNotification();

  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [detailSupplier, setDetailSupplier] = useState(null);
  const [payForm, setPayForm] = useState({ amount: '', paymentMethod: 'CASH', notes: '' });

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await supplierService.list({ search: debouncedSearch || undefined });
      setSuppliers(data);
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to load suppliers.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, notify]);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (s) => {
    setEditing(s);
    setForm({
      name: s.name,
      contactPerson: s.contactPerson || '',
      phone: s.phone,
      email: s.email || '',
      address: s.address || '',
      outstandingPayment: String(s.outstandingPayment || 0),
      notes: s.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) {
      notify('Supplier name and contact number are required.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        contactPerson: form.contactPerson.trim() || null,
        phone: form.phone.trim(),
        email: form.email.trim() || null,
        address: form.address.trim() || null,
        outstandingPayment: Number(form.outstandingPayment) || 0,
        notes: form.notes.trim() || null,
      };

      if (editing) {
        await supplierService.update(editing.id, payload);
        notify('Supplier updated.', 'success');
      } else {
        await supplierService.create(payload);
        notify('Supplier added.', 'success');
      }
      setModalOpen(false);
      loadSuppliers();
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to save supplier.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (s) => {
    if (!window.confirm(`Delete supplier "${s.name}"?`)) return;
    try {
      await supplierService.remove(s.id);
      notify('Supplier deleted.', 'success');
      loadSuppliers();
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to delete supplier.'), 'error');
    }
  };

  const openDetails = async (id) => {
    try {
      const detail = await supplierService.getById(id);
      setDetailSupplier(detail);
      setPayForm({ amount: String(detail.outstandingPayment || ''), paymentMethod: 'CASH', notes: '' });
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to load supplier details.'), 'error');
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!detailSupplier) return;
    try {
      await supplierService.recordPayment(detailSupplier.id, {
        amount: Number(payForm.amount),
        paymentMethod: payForm.paymentMethod,
        notes: payForm.notes,
      });
      notify('Supplier payment recorded.', 'success');
      openDetails(detailSupplier.id);
      loadSuppliers();
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to record supplier payment.'), 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Suppliers</h1>
          <p className="page-subtitle">Manage wholesalers, purchase history, and outstanding supplier payables</p>
        </div>
        {isManagerOrAdmin ? (
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Icon name="plus" size={16} />
            Add Supplier
          </button>
        ) : null}
      </div>

      <div className="card">
        <div className="card-body">
          <div className="toolbar">
            <div className="search-input-wrap">
              <Icon name="search" size={16} />
              <input
                type="text"
                className="form-control"
                placeholder="Search supplier by name, contact, or phone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          {loading ? (
            <LoadingSpinner message="Loading suppliers..." />
          ) : suppliers.length === 0 ? (
            <EmptyState
              title="No suppliers found"
              description="Add suppliers to record stock purchases and manage payables."
              action={
                isManagerOrAdmin ? (
                  <button type="button" className="btn btn-primary" onClick={openCreate}>
                    <Icon name="plus" size={16} /> Add Supplier
                  </button>
                ) : null
              }
            />
          ) : (
            <div className="table-container">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Supplier</th>
                    <th>Contact</th>
                    <th>Email / Address</th>
                    <th className="text-right">Orders</th>
                    <th className="text-right">Total Purchases</th>
                    <th className="text-right">Outstanding</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {suppliers.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <div className="font-semibold">{s.name}</div>
                        {s.contactPerson ? <div className="text-muted" style={{ fontSize: 12 }}>Attn: {s.contactPerson}</div> : null}
                      </td>
                      <td>{s.phone}</td>
                      <td>
                        <div>{s.email || '-'}</div>
                        {s.address ? <div className="text-muted" style={{ fontSize: 12 }}>{s.address}</div> : null}
                      </td>
                      <td className="text-right">{s.purchaseCount}</td>
                      <td className="text-right font-semibold">{formatCurrency(s.totalPurchases)}</td>
                      <td className="text-right">
                        <span className={s.outstandingPayment > 0 ? 'text-danger font-semibold' : 'text-muted'}>
                          {formatCurrency(s.outstandingPayment)}
                        </span>
                      </td>
                      <td className="text-right">
                        <div className="action-group">
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => openDetails(s.id)}>
                            <Icon name="eye" size={14} /> History
                          </button>
                          {isManagerOrAdmin ? (
                            <>
                              <button type="button" className="btn btn-ghost btn-icon" onClick={() => openEdit(s)} title="Edit">
                                <Icon name="edit" size={15} />
                              </button>
                              <button type="button" className="btn btn-ghost btn-icon text-danger" onClick={() => handleDelete(s)} title="Delete">
                                <Icon name="trash" size={15} />
                              </button>
                            </>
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

      {/* Add/Edit Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Supplier' : 'Add Supplier'}
      >
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Supplier Name <span className="required">*</span></label>
              <input
                type="text"
                className="form-control"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Contact Person</label>
              <input
                type="text"
                className="form-control"
                value={form.contactPerson}
                onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Contact Number <span className="required">*</span></label>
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
              <label className="form-label">Outstanding Payment</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="form-control"
                value={form.outstandingPayment}
                onChange={(e) => setForm({ ...form, outstandingPayment: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Notes</label>
              <input
                type="text"
                className="form-control"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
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
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Supplier'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Supplier History Modal */}
      <Modal
        isOpen={Boolean(detailSupplier)}
        onClose={() => setDetailSupplier(null)}
        title={`Supplier Profile: ${detailSupplier?.name || ''}`}
        wide
      >
        {detailSupplier ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="form-grid-3">
              <div className="card" style={{ padding: 14 }}>
                <div className="text-muted" style={{ fontSize: 12 }}>Total Purchases</div>
                <div className="font-semibold" style={{ fontSize: 18 }}>{formatCurrency(detailSupplier.totalPurchases)}</div>
              </div>
              <div className="card" style={{ padding: 14 }}>
                <div className="text-muted" style={{ fontSize: 12 }}>Purchase Orders</div>
                <div className="font-semibold" style={{ fontSize: 18 }}>{detailSupplier.purchaseCount}</div>
              </div>
              <div className="card" style={{ padding: 14 }}>
                <div className="text-muted" style={{ fontSize: 12 }}>Outstanding Payable</div>
                <div className={`font-semibold ${detailSupplier.outstandingPayment > 0 ? 'text-danger' : 'text-success'}`} style={{ fontSize: 18 }}>
                  {formatCurrency(detailSupplier.outstandingPayment)}
                </div>
              </div>
            </div>

            {isManagerOrAdmin && detailSupplier.outstandingPayment > 0 ? (
              <form onSubmit={handleRecordPayment} className="card" style={{ padding: 14, background: 'var(--bg-muted)' }}>
                <div className="font-semibold" style={{ marginBottom: 10 }}>Record Supplier Payment</div>
                <div className="form-grid-3">
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={detailSupplier.outstandingPayment}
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
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="CARD">Card</option>
                  </select>
                  <button type="submit" className="btn btn-success">Pay Supplier</button>
                </div>
              </form>
            ) : null}

            <div>
              <h4 style={{ marginBottom: 10 }}>Purchase History</h4>
              {detailSupplier.purchases?.length === 0 ? (
                <p className="text-muted">No purchases recorded from this supplier yet.</p>
              ) : (
                <div className="table-container">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Purchase #</th>
                        <th>Date</th>
                        <th>Status</th>
                        <th className="text-right">Total</th>
                        <th className="text-right">Paid</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailSupplier.purchases.map((p) => (
                        <tr key={p.id}>
                          <td className="font-mono font-semibold">{p.purchaseNumber}</td>
                          <td style={{ fontSize: 12.5 }}>{formatDateTime(p.purchaseDate)}</td>
                          <td>
                            <span className={`badge ${p.paymentStatus === 'PAID' ? 'badge-success' : p.paymentStatus === 'PARTIAL' ? 'badge-warning' : 'badge-danger'}`}>
                              {p.paymentStatus}
                            </span>
                          </td>
                          <td className="text-right font-semibold">{formatCurrency(p.totalAmount)}</td>
                          <td className="text-right">{formatCurrency(p.paidAmount)}</td>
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
