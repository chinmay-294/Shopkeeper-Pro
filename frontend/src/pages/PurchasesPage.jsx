import { useEffect, useState, useCallback, useMemo } from 'react';
import { purchaseService, supplierService, productService } from '../services/endpoints';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import { useDebounce } from '../hooks/useDebounce';
import { Modal } from '../components/Modal';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { EmptyState } from '../components/EmptyState';
import { Icon } from '../components/Icons';
import { formatCurrency, formatDateTime, getErrorMessage } from '../utils/formatters';

export function PurchasesPage() {
  const { isManagerOrAdmin } = useAuth();
  const { notify } = useNotification();

  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const [createOpen, setCreateOpen] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [items, setItems] = useState([{ productId: '', quantity: 1, unitCost: '' }]);
  const [paidAmount, setPaidAmount] = useState('');
  const [paidTouched, setPaidTouched] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [detailPurchase, setDetailPurchase] = useState(null);
  const [duePayAmount, setDuePayAmount] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [purList, supList, prodList] = await Promise.all([
        purchaseService.list({
          search: debouncedSearch || undefined,
          supplierId: supplierFilter || undefined,
          paymentStatus: statusFilter || undefined,
        }),
        supplierService.list({}),
        productService.list({}),
      ]);
      setPurchases(purList);
      setSuppliers(supList);
      setProducts(prodList);
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to load purchases.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, supplierFilter, statusFilter, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totalPurchaseAmount = useMemo(() => {
    return Math.round(
      items.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitCost) || 0), 0) * 100
    ) / 100;
  }, [items]);

  useEffect(() => {
    if (!paidTouched) {
      setPaidAmount(String(totalPurchaseAmount));
    }
  }, [totalPurchaseAmount, paidTouched]);

  const openCreateModal = () => {
    setSupplierId(suppliers[0]?.id ? String(suppliers[0].id) : '');
    const firstProd = products[0];
    setItems([
      {
        productId: firstProd ? String(firstProd.id) : '',
        quantity: 1,
        unitCost: firstProd ? String(firstProd.purchasePrice) : '',
      },
    ]);
    setPaidTouched(false);
    setNotes('');
    setCreateOpen(true);
  };

  const handleItemChange = (idx, field, value) => {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, [field]: value };
        if (field === 'productId') {
          const prod = products.find((p) => String(p.id) === String(value));
          if (prod) {
            next.unitCost = String(prod.purchasePrice);
          }
        }
        return next;
      })
    );
  };

  const addItemRow = () => {
    setItems((prev) => [...prev, { productId: '', quantity: 1, unitCost: '' }]);
  };

  const removeItemRow = (idx) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCreatePurchase = async (e) => {
    e.preventDefault();
    if (!supplierId) {
      notify('Please select a supplier.', 'error');
      return;
    }
    const validItems = items.filter((i) => i.productId && Number(i.quantity) > 0);
    if (validItems.length === 0) {
      notify('Add at least one valid product and quantity.', 'error');
      return;
    }

    setSaving(true);
    try {
      await purchaseService.create({
        supplierId: Number(supplierId),
        items: validItems.map((i) => ({
          productId: Number(i.productId),
          quantity: Number(i.quantity),
          unitCost: Number(i.unitCost) || 0,
        })),
        paidAmount: paidAmount === '' ? totalPurchaseAmount : Number(paidAmount),
        paymentMethod,
        notes,
      });
      notify('Purchase recorded and product stock updated.', 'success');
      setCreateOpen(false);
      loadData();
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to record purchase.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const openDetails = async (id) => {
    try {
      const detail = await purchaseService.getById(id);
      setDetailPurchase(detail);
      setDuePayAmount(String(Math.max(0, detail.totalAmount - detail.paidAmount)));
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to fetch purchase details.'), 'error');
    }
  };

  const handleSettleDue = async (e) => {
    e.preventDefault();
    if (!detailPurchase) return;
    try {
      await purchaseService.recordPayment(detailPurchase.id, {
        amount: Number(duePayAmount),
        paymentMethod: 'CASH',
      });
      notify('Purchase payment recorded.', 'success');
      openDetails(detailPurchase.id);
      loadData();
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to record payment.'), 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Purchases</h1>
          <p className="page-subtitle">Record stock purchases from suppliers and automatically replenish inventory</p>
        </div>
        {isManagerOrAdmin ? (
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <Icon name="plus" size={16} />
            New Purchase
          </button>
        ) : null}
      </div>

      <div className="card">
        <div className="card-body">
          <div className="toolbar">
            <div className="toolbar-filters">
              <div className="search-input-wrap">
                <Icon name="search" size={16} />
                <input
                  type="text"
                  className="form-control"
                  placeholder="Search purchase # or supplier..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <select
                className="form-control"
                style={{ width: 200 }}
                value={supplierFilter}
                onChange={(e) => setSupplierFilter(e.target.value)}
              >
                <option value="">All Suppliers</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>

              <select
                className="form-control"
                style={{ width: 165 }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">All Payment Status</option>
                <option value="PAID">Paid</option>
                <option value="PARTIAL">Partial</option>
                <option value="PENDING">Pending</option>
              </select>
            </div>
          </div>

          {loading ? (
            <LoadingSpinner message="Loading purchase history..." />
          ) : purchases.length === 0 ? (
            <EmptyState
              title="No purchases recorded"
              description="Record supplier purchases to replenish product stock automatically."
              action={
                isManagerOrAdmin ? (
                  <button type="button" className="btn btn-primary" onClick={openCreateModal}>
                    <Icon name="plus" size={16} /> Record Purchase
                  </button>
                ) : null
              }
            />
          ) : (
            <div className="table-container">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Purchase #</th>
                    <th>Date</th>
                    <th>Supplier</th>
                    <th>Items</th>
                    <th>Payment Status</th>
                    <th className="text-right">Total</th>
                    <th className="text-right">Paid</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {purchases.map((p) => (
                    <tr key={p.id}>
                      <td className="font-mono font-semibold">{p.purchaseNumber}</td>
                      <td style={{ fontSize: 12.5 }}>{formatDateTime(p.purchaseDate)}</td>
                      <td className="font-semibold">{p.supplier?.name || '-'}</td>
                      <td>{p.items?.length || 0} products</td>
                      <td>
                        <span
                          className={`badge ${
                            p.paymentStatus === 'PAID'
                              ? 'badge-success'
                              : p.paymentStatus === 'PARTIAL'
                              ? 'badge-warning'
                              : 'badge-danger'
                          }`}
                        >
                          {p.paymentStatus}
                        </span>
                      </td>
                      <td className="text-right font-semibold">{formatCurrency(p.totalAmount)}</td>
                      <td className="text-right">{formatCurrency(p.paidAmount)}</td>
                      <td className="text-right">
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => openDetails(p.id)}>
                          <Icon name="eye" size={14} /> View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Create Purchase Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Record Supplier Purchase"
        wide
      >
        <form onSubmit={handleCreatePurchase} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Supplier <span className="required">*</span></label>
              <select
                className="form-control"
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                required
              >
                <option value="">Select supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Payment Method</label>
              <select
                className="form-control"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="CARD">Card</option>
              </select>
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span className="form-label">Purchased Products</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={addItemRow}>
                + Add Line Item
              </button>
            </div>
            <div className="table-container">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th style={{ width: 95 }}>Qty</th>
                    <th style={{ width: 130 }}>Unit Cost</th>
                    <th className="text-right">Line Total</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, idx) => (
                    <tr key={idx}>
                      <td>
                        <select
                          className="form-control"
                          value={item.productId}
                          onChange={(e) => handleItemChange(idx, 'productId', e.target.value)}
                          required
                        >
                          <option value="">Select product</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.productCode})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input
                          type="number"
                          min="1"
                          className="form-control"
                          value={item.quantity}
                          onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                          required
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className="form-control"
                          value={item.unitCost}
                          onChange={(e) => handleItemChange(idx, 'unitCost', e.target.value)}
                          required
                        />
                      </td>
                      <td className="text-right font-semibold">
                        {formatCurrency((Number(item.quantity) || 0) * (Number(item.unitCost) || 0))}
                      </td>
                      <td className="text-right">
                        {items.length > 1 ? (
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon text-danger"
                            onClick={() => removeItemRow(idx)}
                          >
                            ×
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Paid Amount (Total: {formatCurrency(totalPurchaseAmount)})</label>
              <input
                type="number"
                min="0"
                max={totalPurchaseAmount}
                step="0.01"
                className="form-control"
                value={paidAmount}
                onChange={(e) => {
                  setPaidTouched(true);
                  setPaidAmount(e.target.value);
                }}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Notes</label>
              <input
                type="text"
                className="form-control"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Supplier bill reference / notes"
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setCreateOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Recording...' : `Save Purchase (${formatCurrency(totalPurchaseAmount)})`}
            </button>
          </div>
        </form>
      </Modal>

      {/* Purchase Detail Modal */}
      <Modal
        isOpen={Boolean(detailPurchase)}
        onClose={() => setDetailPurchase(null)}
        title={`Purchase ${detailPurchase?.purchaseNumber || ''}`}
        wide
      >
        {detailPurchase ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <div className="text-muted" style={{ fontSize: 12 }}>Supplier</div>
                <div className="font-semibold">{detailPurchase.supplier?.name}</div>
                <div className="text-muted" style={{ fontSize: 12.5 }}>{detailPurchase.supplier?.phone}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div>Date: {formatDateTime(detailPurchase.purchaseDate)}</div>
                <div>
                  Status:{' '}
                  <span className={`badge ${detailPurchase.paymentStatus === 'PAID' ? 'badge-success' : 'badge-warning'}`}>
                    {detailPurchase.paymentStatus}
                  </span>
                </div>
              </div>
            </div>

            <div className="table-container">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th className="text-right">Qty</th>
                    <th className="text-right">Unit Cost</th>
                    <th className="text-right">Total Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {detailPurchase.items?.map((item) => (
                    <tr key={item.id}>
                      <td>{item.productName}</td>
                      <td className="text-right">{item.quantity}</td>
                      <td className="text-right">{formatCurrency(item.unitCost)}</td>
                      <td className="text-right font-semibold">{formatCurrency(item.totalCost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 12, background: 'var(--bg-muted)', borderRadius: 'var(--radius-sm)' }}>
              <span>Total: <strong>{formatCurrency(detailPurchase.totalAmount)}</strong></span>
              <span>Paid: <strong className="text-success">{formatCurrency(detailPurchase.paidAmount)}</strong></span>
              <span>Due: <strong className="text-danger">{formatCurrency(detailPurchase.totalAmount - detailPurchase.paidAmount)}</strong></span>
            </div>

            {isManagerOrAdmin && detailPurchase.totalAmount - detailPurchase.paidAmount > 0 ? (
              <form onSubmit={handleSettleDue} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={detailPurchase.totalAmount - detailPurchase.paidAmount}
                  className="form-control"
                  value={duePayAmount}
                  onChange={(e) => setDuePayAmount(e.target.value)}
                  required
                />
                <button type="submit" className="btn btn-success">Pay Due Amount</button>
              </form>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
