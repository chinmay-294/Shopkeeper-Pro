import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { saleService } from '../services/endpoints';
import { useNotification } from '../context/NotificationContext';
import { useDebounce } from '../hooks/useDebounce';
import { Modal } from '../components/Modal';
import { InvoiceView } from '../components/InvoiceModal';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { EmptyState } from '../components/EmptyState';
import { Icon } from '../components/Icons';
import { formatCurrency, formatDateTime, getErrorMessage } from '../utils/formatters';

export function SalesPage() {
  const { notify } = useNotification();
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const [selectedSale, setSelectedSale] = useState(null);
  const [returnTarget, setReturnTarget] = useState(null);
  const [returnAction, setReturnAction] = useState('RETURNED');
  const [returnReason, setReturnReason] = useState('');
  const [processingReturn, setProcessingReturn] = useState(false);

  const loadSales = useCallback(async () => {
    setLoading(true);
    try {
      const data = await saleService.list({
        search: debouncedSearch || undefined,
        status: statusFilter || undefined,
        paymentMethod: paymentMethod || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      setSales(data);
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to load sales history.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, paymentMethod, startDate, endDate, notify]);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  const handleViewInvoice = async (saleId) => {
    try {
      const detail = await saleService.getById(saleId);
      setSelectedSale(detail);
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to fetch invoice.'), 'error');
    }
  };

  const handleReturnSubmit = async (e) => {
    e.preventDefault();
    if (!returnTarget) return;
    setProcessingReturn(true);
    try {
      await saleService.returnOrCancel(returnTarget.id, {
        action: returnAction,
        reason: returnReason.trim() || undefined,
      });
      notify(`Sale ${returnTarget.invoiceNumber} marked as ${returnAction.toLowerCase()} and stock restored.`, 'success');
      setReturnTarget(null);
      setReturnReason('');
      loadSales();
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to process return/cancellation.'), 'error');
    } finally {
      setProcessingReturn(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Sales & Invoices</h1>
          <p className="page-subtitle">View billing history, print invoices, and process returns or cancellations</p>
        </div>
        <Link to="/billing" className="btn btn-primary">
          <Icon name="plus" size={16} />
          New Sale / Bill
        </Link>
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
                  placeholder="Search invoice # or customer..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <select
                className="form-control"
                style={{ width: 155 }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">All Statuses</option>
                <option value="COMPLETED">Completed</option>
                <option value="RETURNED">Returned</option>
                <option value="CANCELLED">Cancelled</option>
              </select>

              <select
                className="form-control"
                style={{ width: 150 }}
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
              >
                <option value="">All Methods</option>
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="CARD">Card</option>
              </select>

              <input
                type="date"
                className="form-control"
                style={{ width: 155 }}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                title="From date"
              />
              <input
                type="date"
                className="form-control"
                style={{ width: 155 }}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                title="To date"
              />
            </div>
          </div>

          {loading ? (
            <LoadingSpinner message="Loading sales..." />
          ) : sales.length === 0 ? (
            <EmptyState
              title="No sales found"
              description="Create a new bill from the POS & Billing screen."
            />
          ) : (
            <div className="table-container">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Invoice #</th>
                    <th>Date</th>
                    <th>Customer</th>
                    <th>Items</th>
                    <th>Method</th>
                    <th>Payment</th>
                    <th>Status</th>
                    <th className="text-right">Total</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {sales.map((sale) => (
                    <tr key={sale.id}>
                      <td className="font-mono font-semibold">{sale.invoiceNumber}</td>
                      <td style={{ fontSize: 12.5 }}>{formatDateTime(sale.saleDate)}</td>
                      <td>{sale.customer?.name || 'Walk-in'}</td>
                      <td>{sale.items?.length || 0} items</td>
                      <td>{sale.paymentMethod}</td>
                      <td>
                        <span
                          className={`badge ${
                            sale.paymentStatus === 'PAID'
                              ? 'badge-success'
                              : sale.paymentStatus === 'PARTIAL'
                              ? 'badge-warning'
                              : 'badge-danger'
                          }`}
                        >
                          {sale.paymentStatus}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            sale.status === 'COMPLETED'
                              ? 'badge-success'
                              : sale.status === 'RETURNED'
                              ? 'badge-warning'
                              : 'badge-danger'
                          }`}
                        >
                          {sale.status}
                        </span>
                      </td>
                      <td className="text-right font-semibold">{formatCurrency(sale.totalAmount)}</td>
                      <td className="text-right">
                        <div className="action-group">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleViewInvoice(sale.id)}
                          >
                            <Icon name="printer" size={14} />
                            Invoice
                          </button>
                          {sale.status === 'COMPLETED' ? (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm text-danger"
                              onClick={() => {
                                setReturnTarget(sale);
                                setReturnAction('RETURNED');
                              }}
                            >
                              Return / Cancel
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

      {/* Invoice Modal */}
      <Modal
        isOpen={Boolean(selectedSale)}
        onClose={() => setSelectedSale(null)}
        title="Invoice Details"
        wide
      >
        <InvoiceView sale={selectedSale} onClose={() => setSelectedSale(null)} />
      </Modal>

      {/* Return / Cancel Modal */}
      <Modal
        isOpen={Boolean(returnTarget)}
        onClose={() => setReturnTarget(null)}
        title={`Return or Cancel ${returnTarget?.invoiceNumber || ''}`}
      >
        <form onSubmit={handleReturnSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="alert-banner warning">
            This will restore all item quantities back into inventory stock and adjust customer balances/refunds.
          </div>

          <div className="form-group">
            <label className="form-label">Action</label>
            <select
              className="form-control"
              value={returnAction}
              onChange={(e) => setReturnAction(e.target.value)}
            >
              <option value="RETURNED">Mark as Returned (Customer Return)</option>
              <option value="CANCELLED">Mark as Cancelled (Void Invoice)</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Reason (Optional)</label>
            <textarea
              rows={2}
              className="form-control"
              placeholder="e.g., Damaged packaging / customer changed mind"
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setReturnTarget(null)}>
              Close
            </button>
            <button type="submit" className="btn btn-danger" disabled={processingReturn}>
              {processingReturn ? 'Processing...' : 'Confirm & Restore Stock'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
