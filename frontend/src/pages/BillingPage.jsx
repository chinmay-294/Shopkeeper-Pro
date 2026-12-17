import { useEffect, useState, useMemo, useCallback } from 'react';
import { productService, customerService, saleService } from '../services/endpoints';
import { useNotification } from '../context/NotificationContext';
import { useDebounce } from '../hooks/useDebounce';
import { Modal } from '../components/Modal';
import { InvoiceView } from '../components/InvoiceModal';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { Icon } from '../components/Icons';
import { formatCurrency, getErrorMessage } from '../utils/formatters';

export function BillingPage() {
  const { notify } = useNotification();

  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 200);

  const [cart, setCart] = useState([]);
  const [customerId, setCustomerId] = useState('');
  const [discountPercent, setDiscountPercent] = useState('0');
  const [taxRate, setTaxRate] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [paidAmount, setPaidAmount] = useState('');
  const [paidTouched, setPaidTouched] = useState(false);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [invoiceSale, setInvoiceSale] = useState(null);
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [quickCust, setQuickCust] = useState({ name: '', phone: '', email: '' });

  const loadBillingData = useCallback(async () => {
    setLoading(true);
    try {
      const [prods, custs] = await Promise.all([
        productService.list({}),
        customerService.list({}),
      ]);
      setProducts(prods);
      setCustomers(custs);
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to load billing catalog.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadBillingData();
  }, [loadBillingData]);

  const filteredProducts = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.productCode.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q))
    );
  }, [products, debouncedSearch]);

  const addToCart = (product) => {
    if (product.quantity <= 0) {
      notify(`"${product.name}" is out of stock.`, 'warning');
      return;
    }

    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        if (existing.quantity >= product.quantity) {
          notify(`Cannot exceed available stock (${product.quantity}) for "${product.name}".`, 'warning');
          return prev;
        }
        return prev.map((i) =>
          i.productId === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          productCode: product.productCode,
          unit: product.unit,
          availableStock: product.quantity,
          unitPrice: product.sellingPrice,
          quantity: 1,
        },
      ];
    });
  };

  const handleSearchKeyDown = (e) => {
    if (e.key !== 'Enter') return;
    const q = search.trim().toLowerCase();
    if (!q) return;
    const exactMatch = products.find(
      (p) =>
        p.productCode.toLowerCase() === q ||
        (p.barcode && p.barcode.toLowerCase() === q)
    );
    if (exactMatch) {
      e.preventDefault();
      addToCart(exactMatch);
      setSearch('');
    }
  };

  const updateCartQty = (productId, nextQty) => {
    const qty = Number(nextQty);
    if (!Number.isInteger(qty) || qty < 1) return;
    setCart((prev) =>
      prev.map((item) => {
        if (item.productId !== productId) return item;
        if (qty > item.availableStock) {
          notify(`Only ${item.availableStock} in stock for "${item.name}".`, 'warning');
          return { ...item, quantity: item.availableStock };
        }
        return { ...item, quantity: qty };
      })
    );
  };

  const removeFromCart = (productId) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  };

  const totals = useMemo(() => {
    const subtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    const discPct = Math.min(Math.max(Number(discountPercent) || 0, 0), 100);
    const discountAmount = Math.round(((subtotal * discPct) / 100) * 100) / 100;
    const taxable = Math.max(0, subtotal - discountAmount);
    const taxPct = Math.min(Math.max(Number(taxRate) || 0, 0), 100);
    const taxAmount = Math.round(((taxable * taxPct) / 100) * 100) / 100;
    const grandTotal = Math.round((taxable + taxAmount) * 100) / 100;
    return {
      subtotal: Math.round(subtotal * 100) / 100,
      discountAmount,
      taxAmount,
      grandTotal,
    };
  }, [cart, discountPercent, taxRate]);

  useEffect(() => {
    if (!paidTouched) {
      setPaidAmount(String(totals.grandTotal));
    }
  }, [totals.grandTotal, paidTouched]);

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (cart.length === 0) {
      notify('Please add at least one product to the bill.', 'warning');
      return;
    }

    const finalPaid = paidAmount === '' ? totals.grandTotal : Number(paidAmount);
    if (finalPaid < 0 || finalPaid > totals.grandTotal) {
      notify('Paid amount must be between 0 and Grand Total.', 'error');
      return;
    }
    if (finalPaid < totals.grandTotal && !customerId) {
      notify('Select a customer to allow partial/credit payment.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const sale = await saleService.create({
        customerId: customerId ? Number(customerId) : null,
        items: cart.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
        })),
        discountPercent: Number(discountPercent) || 0,
        taxRate: Number(taxRate) || 0,
        paymentMethod,
        paidAmount: finalPaid,
        notes,
      });

      notify(`Invoice ${sale.invoiceNumber} created!`, 'success');
      setInvoiceSale(sale);
      setCart([]);
      setDiscountPercent('0');
      setTaxRate('0');
      setPaidTouched(false);
      setNotes('');
      loadBillingData();
    } catch (err) {
      notify(getErrorMessage(err, 'Checkout failed.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateQuickCustomer = async (e) => {
    e.preventDefault();
    if (!quickCust.name.trim() || !quickCust.phone.trim()) return;
    try {
      const created = await customerService.create(quickCust);
      setCustomers((prev) => [...prev, created]);
      setCustomerId(String(created.id));
      setQuickCust({ name: '', phone: '', email: '' });
      setQuickCustOpen(false);
      notify(`Customer "${created.name}" added and selected.`, 'success');
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to add customer.'), 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">POS & Billing</h1>
          <p className="page-subtitle">Search products or scan barcode, apply tax/discounts, and generate invoices</p>
        </div>
      </div>

      <div className="pos-grid">
        {/* Product Picker */}
        <div className="card">
          <div className="card-header">
            <div className="search-input-wrap" style={{ maxWidth: '100%' }}>
              <Icon name="search" size={16} />
              <input
                type="text"
                className="form-control"
                placeholder="Search product name or scan barcode / code (press Enter)..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleSearchKeyDown}
              />
            </div>
          </div>
          <div className="card-body">
            {loading ? (
              <LoadingSpinner message="Loading products..." />
            ) : filteredProducts.length === 0 ? (
              <p className="text-muted text-center" style={{ padding: 24 }}>
                No matching products found.
              </p>
            ) : (
              <div className="pos-product-list">
                {filteredProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="pos-product-card"
                    disabled={p.quantity <= 0}
                    onClick={() => addToCart(p)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                      <span className="font-mono text-muted" style={{ fontSize: 11 }}>{p.productCode}</span>
                      <span className={`badge ${p.quantity <= 0 ? 'badge-danger' : p.quantity <= p.minStockLevel ? 'badge-warning' : 'badge-success'}`}>
                        {p.quantity} {p.unit}
                      </span>
                    </div>
                    <div className="font-semibold" style={{ fontSize: 13.5 }}>{p.name}</div>
                    <div style={{ marginTop: 'auto', fontWeight: 700, color: 'var(--primary)' }}>
                      {formatCurrency(p.sellingPrice)}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Bill Summary & Checkout */}
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Current Bill ({cart.length} items)</h2>
            {cart.length > 0 ? (
              <button type="button" className="btn btn-ghost btn-sm text-danger" onClick={() => setCart([])}>
                Clear Cart
              </button>
            ) : null}
          </div>
          <form className="card-body" onSubmit={handleCheckout}>
            {/* Customer Picker */}
            <div className="form-group" style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="form-label">Customer</label>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setQuickCustOpen(true)}>
                  + Quick Add Customer
                </button>
              </div>
              <select
                className="form-control"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
              >
                <option value="">Walk-in Customer (Full Payment)</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>

            {/* Cart Items */}
            {cart.length === 0 ? (
              <div style={{ padding: '24px 12px', textAlign: 'center', color: 'var(--text-muted)', border: '1px dashed var(--border-strong)', borderRadius: 'var(--radius-sm)', marginBottom: 16 }}>
                Click products on the left to add them to this bill.
              </div>
            ) : (
              <div className="table-container" style={{ marginBottom: 16 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th style={{ width: 78 }}>Qty</th>
                      <th className="text-right">Total</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {cart.map((item) => (
                      <tr key={item.productId}>
                        <td>
                          <div className="font-semibold" style={{ fontSize: 13 }}>{item.name}</div>
                          <div className="text-muted" style={{ fontSize: 11.5 }}>
                            {formatCurrency(item.unitPrice)} / {item.unit}
                          </div>
                        </td>
                        <td>
                          <input
                            type="number"
                            min="1"
                            max={item.availableStock}
                            className="form-control"
                            style={{ padding: '5px 8px' }}
                            value={item.quantity}
                            onChange={(e) => updateCartQty(item.productId, e.target.value)}
                          />
                        </td>
                        <td className="text-right font-semibold">
                          {formatCurrency(item.unitPrice * item.quantity)}
                        </td>
                        <td className="text-right">
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon text-danger"
                            onClick={() => removeFromCart(item.productId)}
                            title="Remove"
                          >
                            ×
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="form-grid" style={{ marginBottom: 14 }}>
              <div className="form-group">
                <label className="form-label">Discount (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  className="form-control"
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">GST / Tax (%)</label>
                <select
                  className="form-control"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                >
                  <option value="0">0% (No Tax)</option>
                  <option value="5">5% GST</option>
                  <option value="12">12% GST</option>
                  <option value="18">18% GST</option>
                  <option value="28">28% GST</option>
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
                  <option value="CARD">Card</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Paid Amount</label>
                <input
                  type="number"
                  min="0"
                  max={totals.grandTotal}
                  step="0.01"
                  className="form-control"
                  value={paidAmount}
                  onChange={(e) => {
                    setPaidTouched(true);
                    setPaidAmount(e.target.value);
                  }}
                />
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 14 }}>
              <label className="form-label">Invoice Notes</label>
              <input
                type="text"
                className="form-control"
                placeholder="Optional note on bill..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <div style={{ background: 'var(--bg-muted)', padding: 14, borderRadius: 'var(--radius-sm)', marginBottom: 16 }}>
              <div className="pos-summary-row">
                <span>Subtotal</span>
                <span>{formatCurrency(totals.subtotal)}</span>
              </div>
              <div className="pos-summary-row">
                <span>Discount ({discountPercent || 0}%)</span>
                <span>-{formatCurrency(totals.discountAmount)}</span>
              </div>
              <div className="pos-summary-row">
                <span>GST / Tax ({taxRate || 0}%)</span>
                <span>{formatCurrency(totals.taxAmount)}</span>
              </div>
              <div className="pos-summary-row total">
                <span>Grand Total</span>
                <span style={{ color: 'var(--primary)' }}>{formatCurrency(totals.grandTotal)}</span>
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-success"
              style={{ width: '100%', padding: '12px 16px', fontSize: 15 }}
              disabled={submitting || cart.length === 0}
            >
              {submitting ? 'Processing Sale...' : `Complete Sale & Generate Invoice (${formatCurrency(totals.grandTotal)})`}
            </button>
          </form>
        </div>
      </div>

      {/* Printable Invoice Modal */}
      <Modal
        isOpen={Boolean(invoiceSale)}
        onClose={() => setInvoiceSale(null)}
        title="Sale Completed - Invoice"
        wide
      >
        <InvoiceView sale={invoiceSale} onClose={() => setInvoiceSale(null)} />
      </Modal>

      {/* Quick Add Customer Modal */}
      <Modal
        isOpen={quickCustOpen}
        onClose={() => setQuickCustOpen(false)}
        title="Quick Add Customer"
      >
        <form onSubmit={handleCreateQuickCustomer} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-group">
            <label className="form-label">Name <span className="required">*</span></label>
            <input
              type="text"
              className="form-control"
              value={quickCust.name}
              onChange={(e) => setQuickCust({ ...quickCust, name: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Phone <span className="required">*</span></label>
            <input
              type="text"
              className="form-control"
              value={quickCust.phone}
              onChange={(e) => setQuickCust({ ...quickCust, phone: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Email</label>
            <input
              type="email"
              className="form-control"
              value={quickCust.email}
              onChange={(e) => setQuickCust({ ...quickCust, email: e.target.value })}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setQuickCustOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Customer</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
