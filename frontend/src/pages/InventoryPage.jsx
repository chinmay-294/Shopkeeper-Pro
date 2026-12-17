import { useEffect, useState, useCallback } from 'react';
import { inventoryService, categoryService } from '../services/endpoints';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import { useDebounce } from '../hooks/useDebounce';
import { StatCard } from '../components/StatCard';
import { Modal } from '../components/Modal';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { EmptyState } from '../components/EmptyState';
import { Icon } from '../components/Icons';
import { formatCurrency, formatDateTime, formatNumber, getErrorMessage } from '../utils/formatters';

export function InventoryPage() {
  const { isManagerOrAdmin } = useAuth();
  const { notify } = useNotification();

  const [tab, setTab] = useState('stock');
  const [overview, setOverview] = useState({ summary: {}, products: [] });
  const [movements, setMovements] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [movementType, setMovementType] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const [adjustModal, setAdjustModal] = useState(null);
  const [adjustForm, setAdjustForm] = useState({ type: 'ADJUSTMENT_IN', quantity: '1', reason: '' });
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [invData, movData, catData] = await Promise.all([
        inventoryService.getOverview({
          search: debouncedSearch || undefined,
          categoryId: categoryFilter || undefined,
          status: statusFilter || undefined,
        }),
        inventoryService.getMovements({
          type: movementType || undefined,
        }),
        categoryService.list(),
      ]);
      setOverview(invData);
      setMovements(movData);
      setCategories(catData);
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to load inventory data.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, categoryFilter, statusFilter, movementType, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    if (!adjustModal) return;
    setSaving(true);
    try {
      await inventoryService.adjustStock({
        productId: adjustModal.id,
        type: adjustForm.type,
        quantity: Number(adjustForm.quantity),
        reason: adjustForm.reason,
      });
      notify(`Stock adjusted for "${adjustModal.name}".`, 'success');
      setAdjustModal(null);
      setAdjustForm({ type: 'ADJUSTMENT_IN', quantity: '1', reason: '' });
      loadData();
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to adjust stock.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const s = overview.summary || {};

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Inventory & Stock Control</h1>
          <p className="page-subtitle">Track live stock levels, low/out-of-stock alerts, adjustments, and movement ledger</p>
        </div>
      </div>

      <div className="stats-grid">
        <StatCard label="Active Products" value={formatNumber(s.totalProducts)} icon="products" tone="blue" />
        <StatCard label="Total Units in Stock" value={formatNumber(s.totalUnits)} icon="inventory" tone="sky" />
        <StatCard label="Stock Cost Value" value={formatCurrency(s.totalStockValue)} icon="reports" tone="green" />
        <StatCard
          label="Low / Out of Stock"
          value={`${s.lowStockCount || 0} / ${s.outOfStockCount || 0}`}
          hint={`${s.expiringSoonCount || 0} expiring within 30 days`}
          icon="alert"
          tone={(s.lowStockCount || 0) + (s.outOfStockCount || 0) > 0 ? 'red' : 'green'}
        />
      </div>

      <div className="tabs">
        <button type="button" className={`tab-btn ${tab === 'stock' ? 'active' : ''}`} onClick={() => setTab('stock')}>
          Current Stock & Alerts
        </button>
        <button type="button" className={`tab-btn ${tab === 'movements' ? 'active' : ''}`} onClick={() => setTab('movements')}>
          Stock Movement History ({movements.length})
        </button>
      </div>

      {tab === 'stock' ? (
        <div className="card">
          <div className="card-body">
            <div className="toolbar">
              <div className="toolbar-filters">
                <div className="search-input-wrap">
                  <Icon name="search" size={16} />
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Search product name, code, or barcode..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <select
                  className="form-control"
                  style={{ width: 190 }}
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                >
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <select
                  className="form-control"
                  style={{ width: 185 }}
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="">All Stock Status</option>
                  <option value="ALERT">Alerts (Low + Out)</option>
                  <option value="LOW_STOCK">Low Stock Only</option>
                  <option value="OUT_OF_STOCK">Out of Stock Only</option>
                  <option value="IN_STOCK">Healthy Stock</option>
                </select>
              </div>
            </div>

            {loading ? (
              <LoadingSpinner message="Loading inventory..." />
            ) : overview.products.length === 0 ? (
              <EmptyState title="No inventory items match your filter" />
            ) : (
              <div className="table-container">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Category</th>
                      <th className="text-right">Purchased</th>
                      <th className="text-right">Sold</th>
                      <th className="text-right">Current Stock</th>
                      <th className="text-right">Stock Value</th>
                      <th>Alert Status</th>
                      {isManagerOrAdmin ? <th className="text-right">Action</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {overview.products.map((p) => (
                      <tr key={p.id}>
                        <td>
                          <div className="font-semibold">{p.name}</div>
                          <div className="font-mono text-muted" style={{ fontSize: 12 }}>{p.productCode}</div>
                        </td>
                        <td>{p.category?.name || '-'}</td>
                        <td className="text-right">{p.totalPurchased}</td>
                        <td className="text-right">{p.totalSold}</td>
                        <td className="text-right font-semibold">
                          {p.quantity} {p.unit}
                          <div className="text-muted" style={{ fontSize: 11 }}>Min: {p.minStockLevel}</div>
                        </td>
                        <td className="text-right">{formatCurrency(p.stockValue)}</td>
                        <td>
                          <span
                            className={`badge ${
                              p.stockStatus === 'OUT_OF_STOCK'
                                ? 'badge-danger'
                                : p.stockStatus === 'LOW_STOCK'
                                ? 'badge-warning'
                                : 'badge-success'
                            }`}
                          >
                            {p.stockStatus === 'OUT_OF_STOCK'
                              ? 'Out of Stock'
                              : p.stockStatus === 'LOW_STOCK'
                              ? 'Low Stock'
                              : 'In Stock'}
                          </span>
                        </td>
                        {isManagerOrAdmin ? (
                          <td className="text-right">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setAdjustModal(p);
                                setAdjustForm({ type: 'ADJUSTMENT_IN', quantity: '1', reason: '' });
                              }}
                            >
                              Adjust Stock
                            </button>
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
      ) : (
        <div className="card">
          <div className="card-body">
            <div className="toolbar">
              <div className="toolbar-filters">
                <select
                  className="form-control"
                  style={{ width: 210 }}
                  value={movementType}
                  onChange={(e) => setMovementType(e.target.value)}
                >
                  <option value="">All Movement Types</option>
                  <option value="INITIAL">Initial Stock</option>
                  <option value="PURCHASE">Purchase In</option>
                  <option value="SALE">Sale Out</option>
                  <option value="RETURN">Customer Return</option>
                  <option value="CANCEL_RESTORE">Cancelled Sale Restore</option>
                  <option value="ADJUSTMENT_IN">Manual Add (+)</option>
                  <option value="ADJUSTMENT_OUT">Manual Deduct (-)</option>
                </select>
              </div>
            </div>

            {loading ? (
              <LoadingSpinner message="Loading stock movements..." />
            ) : movements.length === 0 ? (
              <EmptyState title="No stock movements recorded yet" />
            ) : (
              <div className="table-container">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Product</th>
                      <th>Type</th>
                      <th className="text-right">Change</th>
                      <th className="text-right">Previous</th>
                      <th className="text-right">New Stock</th>
                      <th>Reason</th>
                      <th>By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movements.map((m) => (
                      <tr key={m.id}>
                        <td style={{ fontSize: 12.5 }}>{formatDateTime(m.createdAt)}</td>
                        <td>
                          <div className="font-semibold">{m.product?.name}</div>
                          <div className="font-mono text-muted" style={{ fontSize: 11.5 }}>{m.product?.productCode}</div>
                        </td>
                        <td>
                          <span className={`badge ${m.quantityChange >= 0 ? 'badge-success' : 'badge-warning'}`}>
                            {m.type}
                          </span>
                        </td>
                        <td className={`text-right font-semibold ${m.quantityChange >= 0 ? 'text-success' : 'text-danger'}`}>
                          {m.quantityChange > 0 ? `+${m.quantityChange}` : m.quantityChange}
                        </td>
                        <td className="text-right">{m.previousStock}</td>
                        <td className="text-right font-semibold">{m.newStock}</td>
                        <td style={{ fontSize: 12.5 }}>{m.reason || '-'}</td>
                        <td style={{ fontSize: 12.5 }}>{m.user?.name || 'System'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      <Modal
        isOpen={Boolean(adjustModal)}
        onClose={() => setAdjustModal(null)}
        title={`Adjust Stock: ${adjustModal?.name || ''}`}
      >
        <form onSubmit={handleAdjustSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="alert-banner info">
            Current Stock: <strong>{adjustModal?.quantity} {adjustModal?.unit}</strong>
          </div>
          <div className="form-group">
            <label className="form-label">Adjustment Type</label>
            <select
              className="form-control"
              value={adjustForm.type}
              onChange={(e) => setAdjustForm({ ...adjustForm, type: e.target.value })}
            >
              <option value="ADJUSTMENT_IN">Add Stock (+)</option>
              <option value="ADJUSTMENT_OUT">Deduct Stock (-)</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Quantity <span className="required">*</span></label>
            <input
              type="number"
              min="1"
              className="form-control"
              value={adjustForm.quantity}
              onChange={(e) => setAdjustForm({ ...adjustForm, quantity: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Reason <span className="required">*</span></label>
            <input
              type="text"
              className="form-control"
              placeholder="e.g., Damaged goods write-off, stock count reconciliation"
              value={adjustForm.reason}
              onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
              required
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setAdjustModal(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Updating...' : 'Apply Adjustment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
