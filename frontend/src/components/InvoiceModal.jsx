import { formatCurrency, formatDateTime } from '../utils/formatters';
import { Icon } from './Icons';

export function InvoiceView({ sale, onClose }) {
  if (!sale) return null;

  const store = sale.store || {
    name: import.meta.env.VITE_STORE_NAME || 'Shopkeeper Pro Retail Store',
    address: '123 Market Street, City Center',
    phone: '+91 98765 43210',
    gstin: '',
  };

  return (
    <div>
      <div className="no-print" style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBottom: 14 }}>
        <button type="button" className="btn btn-primary" onClick={() => window.print()}>
          <Icon name="printer" size={16} />
          Print Invoice
        </button>
        {onClose ? (
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
        ) : null}
      </div>

      <div className="invoice-box">
        <div className="invoice-header">
          <div>
            <h2 style={{ fontSize: 20, marginBottom: 4 }}>{store.name}</h2>
            <p className="text-muted" style={{ fontSize: 12.5 }}>{store.address}</p>
            <p className="text-muted" style={{ fontSize: 12.5 }}>Phone: {store.phone}</p>
            {store.gstin ? (
              <p className="text-muted" style={{ fontSize: 12.5 }}>GSTIN: {store.gstin}</p>
            ) : null}
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: '0.04em' }}>TAX INVOICE</div>
            <div className="font-mono font-semibold" style={{ marginTop: 4 }}>{sale.invoiceNumber}</div>
            <div className="text-muted" style={{ fontSize: 12.5, marginTop: 4 }}>
              Date: {formatDateTime(sale.saleDate)}
            </div>
            <div style={{ marginTop: 6 }}>
              <span className={`badge ${sale.status === 'COMPLETED' ? 'badge-success' : 'badge-danger'}`}>
                {sale.status}
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 18, fontSize: 13 }}>
          <div>
            <div className="text-muted" style={{ fontSize: 12 }}>BILL TO</div>
            <div className="font-semibold">{sale.customer ? sale.customer.name : 'Walk-in Customer'}</div>
            {sale.customer?.phone ? <div>Phone: {sale.customer.phone}</div> : null}
            {sale.customer?.address ? <div className="text-muted">{sale.customer.address}</div> : null}
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="text-muted" style={{ fontSize: 12 }}>PAYMENT DETAILS</div>
            <div>Method: <strong>{sale.paymentMethod}</strong></div>
            <div>Status: <strong>{sale.paymentStatus}</strong></div>
            {sale.user?.name ? <div className="text-muted">Cashier: {sale.user.name}</div> : null}
          </div>
        </div>

        <table className="data-table" style={{ marginBottom: 18 }}>
          <thead>
            <tr>
              <th>#</th>
              <th>Item</th>
              <th className="text-right">Qty</th>
              <th className="text-right">Rate</th>
              <th className="text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {(sale.items || []).map((item, idx) => (
              <tr key={item.id || idx}>
                <td>{idx + 1}</td>
                <td>{item.productName}</td>
                <td className="text-right">{item.quantity}</td>
                <td className="text-right">{formatCurrency(item.unitPrice)}</td>
                <td className="text-right font-semibold">{formatCurrency(item.totalPrice)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <div style={{ width: 280 }}>
            <div className="pos-summary-row">
              <span>Subtotal</span>
              <span>{formatCurrency(sale.subtotal)}</span>
            </div>
            <div className="pos-summary-row">
              <span>Discount</span>
              <span>-{formatCurrency(sale.discountAmount)}</span>
            </div>
            <div className="pos-summary-row">
              <span>GST / Tax ({sale.taxRate}%)</span>
              <span>{formatCurrency(sale.taxAmount)}</span>
            </div>
            <div className="pos-summary-row total">
              <span>Grand Total</span>
              <span>{formatCurrency(sale.totalAmount)}</span>
            </div>
            <div className="pos-summary-row">
              <span>Amount Paid</span>
              <span className="text-success font-semibold">{formatCurrency(sale.paidAmount)}</span>
            </div>
            {sale.totalAmount - sale.paidAmount > 0 ? (
              <div className="pos-summary-row">
                <span>Balance Due</span>
                <span className="text-danger font-semibold">
                  {formatCurrency(sale.totalAmount - sale.paidAmount)}
                </span>
              </div>
            ) : null}
          </div>
        </div>

        {sale.notes ? (
          <div style={{ marginTop: 18, paddingTop: 12, borderTop: '1px dashed var(--border-strong)', fontSize: 12.5 }}>
            <strong>Notes:</strong> {sale.notes}
          </div>
        ) : null}

        <div style={{ marginTop: 24, textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
          Thank you for shopping with us!
        </div>
      </div>
    </div>
  );
}
