import { useEffect, useState, useCallback } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { reportService } from '../services/endpoints';
import { useNotification } from '../context/NotificationContext';
import { StatCard } from '../components/StatCard';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { EmptyState } from '../components/EmptyState';
import { Icon } from '../components/Icons';
import { formatCurrency, formatDate, formatNumber, getErrorMessage } from '../utils/formatters';

const REPORT_TABS = [
  { id: 'sales', label: 'Sales Reports' },
  { id: 'profit-loss', label: 'Profit & Loss' },
  { id: 'purchases', label: 'Purchase Reports' },
  { id: 'expenses', label: 'Expense Reports' },
  { id: 'best-selling', label: 'Best-Selling Products' },
  { id: 'inventory', label: 'Inventory Reports' },
  { id: 'customers', label: 'Customer Purchases' },
];

export function ReportsPage() {
  const { notify } = useNotification();
  const [activeTab, setActiveTab] = useState('sales');
  const [salesPeriod, setSalesPeriod] = useState('daily');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      };
      let result;
      if (activeTab === 'sales') {
        result = await reportService.getSales({ ...params, period: salesPeriod });
      } else if (activeTab === 'profit-loss') {
        result = await reportService.getProfitLoss(params);
      } else if (activeTab === 'purchases') {
        result = await reportService.getPurchases(params);
      } else if (activeTab === 'expenses') {
        result = await reportService.getExpenses(params);
      } else if (activeTab === 'best-selling') {
        result = await reportService.getBestSelling(params);
      } else if (activeTab === 'inventory') {
        result = await reportService.getInventory({});
      } else if (activeTab === 'customers') {
        result = await reportService.getCustomers(params);
      }
      setData(result);
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to generate report.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [activeTab, salesPeriod, startDate, endDate, notify]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExportCsv = async () => {
    setDownloading(true);
    try {
      await reportService.downloadCsv(activeTab, {
        period: activeTab === 'sales' ? salesPeriod : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      notify('CSV report downloaded.', 'success');
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to export CSV.'), 'error');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Reports & Analytics</h1>
          <p className="page-subtitle">Financial statements, sales trends, inventory valuation, and CSV exports</p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleExportCsv}
          disabled={downloading}
        >
          <Icon name="download" size={16} />
          {downloading ? 'Exporting...' : 'Download CSV'}
        </button>
      </div>

      <div className="tabs">
        {REPORT_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`tab-btn ${activeTab === t.id ? 'active' : ''}`}
            onClick={() => setActiveTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-body" style={{ padding: '14px 20px' }}>
          <div className="toolbar" style={{ marginBottom: 0 }}>
            <div className="toolbar-filters">
              {activeTab === 'sales' ? (
                <select
                  className="form-control"
                  style={{ width: 170 }}
                  value={salesPeriod}
                  onChange={(e) => setSalesPeriod(e.target.value)}
                >
                  <option value="daily">Daily Sales</option>
                  <option value="weekly">Weekly Sales</option>
                  <option value="monthly">Monthly Sales</option>
                  <option value="yearly">Yearly Sales</option>
                </select>
              ) : null}

              {activeTab !== 'inventory' ? (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className="text-muted" style={{ fontSize: 12.5 }}>From</span>
                    <input
                      type="date"
                      className="form-control"
                      style={{ width: 160 }}
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                    />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className="text-muted" style={{ fontSize: 12.5 }}>To</span>
                    <input
                      type="date"
                      className="form-control"
                      style={{ width: 160 }}
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                    />
                  </div>
                  {(startDate || endDate) ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setStartDate('');
                        setEndDate('');
                      }}
                    >
                      Clear Dates
                    </button>
                  ) : null}
                </>
              ) : (
                <span className="text-muted">Live snapshot of current active inventory</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner message="Generating report from SQLite..." />
      ) : !data ? (
        <EmptyState title="No report data" />
      ) : (
        <>
          {activeTab === 'sales' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div className="stats-grid">
                <StatCard label="Completed Invoices" value={formatNumber(data.summary?.totalInvoices)} icon="sales" tone="blue" />
                <StatCard label="Net Sales Revenue" value={formatCurrency(data.summary?.totalRevenue)} icon="trending" tone="green" />
                <StatCard label="Returns & Cancelled" value={formatCurrency(data.summary?.totalReturns)} hint={`${data.summary?.returnedOrCancelledCount || 0} invoices`} icon="alert" tone="amber" />
                <StatCard label="Tax Collected" value={formatCurrency(data.summary?.totalTax)} hint={`Discounts: ${formatCurrency(data.summary?.totalDiscounts)}`} icon="reports" tone="sky" />
              </div>

              {data.grouped?.length > 0 ? (
                <div className="card">
                  <div className="card-header">
                    <h2 className="card-title" style={{ textTransform: 'capitalize' }}>
                      {salesPeriod} Sales & Gross Profit
                    </h2>
                  </div>
                  <div className="card-body">
                    <div className="chart-box">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.grouped}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip formatter={(v) => formatCurrency(v)} />
                          <Legend />
                          <Bar dataKey="netRevenue" name="Net Revenue" fill="#2563eb" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="grossProfit" name="Gross Profit" fill="#059669" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="card">
                <div className="card-header">
                  <h2 className="card-title">Period Breakdown</h2>
                </div>
                <div className="table-container">
                  {data.grouped?.length === 0 ? (
                    <EmptyState title="No completed sales in selected date range" />
                  ) : (
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Period</th>
                          <th className="text-right">Invoices</th>
                          <th className="text-right">Discounts</th>
                          <th className="text-right">Tax</th>
                          <th className="text-right">COGS</th>
                          <th className="text-right">Net Revenue</th>
                          <th className="text-right">Gross Profit</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.grouped.map((row) => (
                          <tr key={row.period}>
                            <td className="font-mono font-semibold">{row.period}</td>
                            <td className="text-right">{row.invoiceCount}</td>
                            <td className="text-right">{formatCurrency(row.discountAmount)}</td>
                            <td className="text-right">{formatCurrency(row.taxAmount)}</td>
                            <td className="text-right">{formatCurrency(row.cogs)}</td>
                            <td className="text-right font-semibold">{formatCurrency(row.netRevenue)}</td>
                            <td className={`text-right font-semibold ${row.grossProfit >= 0 ? 'text-success' : 'text-danger'}`}>
                              {formatCurrency(row.grossProfit)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          ) : null}

          {activeTab === 'profit-loss' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div className="stats-grid">
                <StatCard label="Net Sales Revenue" value={formatCurrency(data.summary?.netSales)} hint={`${data.summary?.completedSaleCount || 0} completed sales`} icon="trending" tone="blue" />
                <StatCard label="Cost of Goods Sold" value={formatCurrency(data.summary?.costOfGoodsSold)} hint="Actual product cost basis" icon="products" tone="amber" />
                <StatCard label="Total Expenses" value={formatCurrency(data.summary?.totalExpenses)} hint="Operating overheads" icon="expenses" tone="red" />
                <StatCard
                  label="Net Profit"
                  value={formatCurrency(data.summary?.netProfit)}
                  hint={`Profit Margin: ${data.summary?.profitMarginPercent || 0}%`}
                  icon="reports"
                  tone={(data.summary?.netProfit || 0) >= 0 ? 'green' : 'red'}
                />
              </div>

              <div className="dashboard-widgets-grid">
                <div className="card">
                  <div className="card-header">
                    <h2 className="card-title">Profit & Loss Statement</h2>
                  </div>
                  <div className="card-body">
                    <div className="pos-summary-row"><span>Gross Sales (Incl. Returns)</span><span>{formatCurrency(data.summary?.grossSales)}</span></div>
                    <div className="pos-summary-row"><span>Less: Returns & Cancellations ({data.summary?.returnedSaleCount})</span><span className="text-danger">-{formatCurrency(data.summary?.returnsAndCancellations)}</span></div>
                    <div className="pos-summary-row font-semibold"><span>Net Sales Revenue</span><span>{formatCurrency(data.summary?.netSales)}</span></div>
                    <div className="pos-summary-row"><span>Less: Cost of Goods Sold (COGS)</span><span className="text-danger">-{formatCurrency(data.summary?.costOfGoodsSold)}</span></div>
                    <div className="pos-summary-row font-semibold"><span>Gross Profit</span><span className="text-success">{formatCurrency(data.summary?.grossProfit)}</span></div>
                    <div className="pos-summary-row"><span>Less: Operating Expenses</span><span className="text-danger">-{formatCurrency(data.summary?.totalExpenses)}</span></div>
                    <div className="pos-summary-row total">
                      <span>Net Profit</span>
                      <span className={(data.summary?.netProfit || 0) >= 0 ? 'text-success' : 'text-danger'}>
                        {formatCurrency(data.summary?.netProfit)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="card">
                  <div className="card-header">
                    <h2 className="card-title">Expenses by Category</h2>
                  </div>
                  <div className="table-container">
                    {data.expenseBreakdown?.length === 0 ? (
                      <EmptyState title="No expenses recorded in this period" />
                    ) : (
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Category</th>
                            <th className="text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.expenseBreakdown.map((row) => (
                            <tr key={row.category}>
                              <td>{row.category}</td>
                              <td className="text-right font-semibold text-danger">{formatCurrency(row.amount)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {activeTab === 'purchases' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div className="stats-grid">
                <StatCard label="Purchase Orders" value={formatNumber(data.summary?.purchaseCount)} icon="purchases" tone="blue" />
                <StatCard label="Total Purchased" value={formatCurrency(data.summary?.totalAmount)} icon="reports" tone="amber" />
                <StatCard label="Total Paid" value={formatCurrency(data.summary?.totalPaid)} icon="trending" tone="green" />
                <StatCard label="Pending Payable" value={formatCurrency(data.summary?.totalPending)} icon="alert" tone="red" />
              </div>
              <div className="card">
                <div className="table-container">
                  {data.records?.length === 0 ? (
                    <EmptyState title="No purchase records in selected period" />
                  ) : (
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Purchase #</th>
                          <th>Date</th>
                          <th>Supplier</th>
                          <th>Status</th>
                          <th className="text-right">Total</th>
                          <th className="text-right">Paid</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.records.map((r) => (
                          <tr key={r.id}>
                            <td className="font-mono font-semibold">{r.purchaseNumber}</td>
                            <td>{formatDate(r.purchaseDate)}</td>
                            <td>{r.supplier?.name || '-'}</td>
                            <td><span className="badge badge-neutral">{r.paymentStatus}</span></td>
                            <td className="text-right font-semibold">{formatCurrency(r.totalAmount)}</td>
                            <td className="text-right">{formatCurrency(r.paidAmount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          ) : null}

          {activeTab === 'expenses' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div className="stats-grid">
                <StatCard label="Expense Entries" value={formatNumber(data.summary?.expenseCount)} icon="expenses" tone="blue" />
                <StatCard label="Total Expenses" value={formatCurrency(data.summary?.totalAmount)} icon="alert" tone="red" />
              </div>
              <div className="card">
                <div className="table-container">
                  {data.records?.length === 0 ? (
                    <EmptyState title="No expenses in selected period" />
                  ) : (
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Category</th>
                          <th>Description</th>
                          <th>Method</th>
                          <th className="text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.records.map((r) => (
                          <tr key={r.id}>
                            <td>{formatDate(r.expenseDate)}</td>
                            <td><span className="badge badge-neutral">{r.category}</span></td>
                            <td>{r.description}</td>
                            <td>{r.paymentMethod}</td>
                            <td className="text-right font-semibold text-danger">{formatCurrency(r.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          ) : null}

          {activeTab === 'best-selling' ? (
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Best-Selling Products</h2>
              </div>
              <div className="table-container">
                {Array.isArray(data) && data.length === 0 ? (
                  <EmptyState title="No product sales in selected period" />
                ) : (
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Code</th>
                        <th>Product</th>
                        <th>Category</th>
                        <th className="text-right">Qty Sold</th>
                        <th className="text-right">Revenue</th>
                        <th className="text-right">Cost</th>
                        <th className="text-right">Gross Profit</th>
                        <th className="text-right">Current Stock</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(Array.isArray(data) ? data : []).map((row) => (
                        <tr key={row.productId}>
                          <td className="font-mono">{row.productCode}</td>
                          <td className="font-semibold">{row.productName}</td>
                          <td>{row.category}</td>
                          <td className="text-right font-semibold">{row.quantitySold}</td>
                          <td className="text-right">{formatCurrency(row.totalRevenue)}</td>
                          <td className="text-right">{formatCurrency(row.totalCost)}</td>
                          <td className="text-right font-semibold text-success">{formatCurrency(row.totalProfit)}</td>
                          <td className="text-right">{row.currentStock}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          ) : null}

          {activeTab === 'inventory' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div className="stats-grid">
                <StatCard label="Total SKUs" value={formatNumber(data.summary?.totalItems)} icon="products" tone="blue" />
                <StatCard label="Total Units" value={formatNumber(data.summary?.totalUnits)} icon="inventory" tone="sky" />
                <StatCard label="Stock Cost Valuation" value={formatCurrency(data.summary?.totalStockCostValue)} icon="reports" tone="amber" />
                <StatCard label="Potential Retail Value" value={formatCurrency(data.summary?.totalPotentialRevenue)} icon="trending" tone="green" />
              </div>
              <div className="card">
                <div className="table-container">
                  {data.records?.length === 0 ? (
                    <EmptyState title="No active inventory items" />
                  ) : (
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Code</th>
                          <th>Product</th>
                          <th>Category</th>
                          <th className="text-right">Qty</th>
                          <th className="text-right">Cost Price</th>
                          <th className="text-right">Stock Value</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.records.map((r) => (
                          <tr key={r.id}>
                            <td className="font-mono">{r.productCode}</td>
                            <td className="font-semibold">{r.name}</td>
                            <td>{r.category}</td>
                            <td className="text-right">{r.quantity} {r.unit}</td>
                            <td className="text-right">{formatCurrency(r.purchasePrice)}</td>
                            <td className="text-right font-semibold">{formatCurrency(r.stockValue)}</td>
                            <td>
                              <span className={`badge ${r.status === 'OUT_OF_STOCK' ? 'badge-danger' : r.status === 'LOW_STOCK' ? 'badge-warning' : 'badge-success'}`}>
                                {r.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          ) : null}

          {activeTab === 'customers' ? (
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Customer Purchase Report</h2>
              </div>
              <div className="table-container">
                {Array.isArray(data) && data.length === 0 ? (
                  <EmptyState title="No customers found" />
                ) : (
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Customer</th>
                        <th>Phone</th>
                        <th>Email</th>
                        <th className="text-right">Orders</th>
                        <th className="text-right">Total Spent</th>
                        <th className="text-right">Paid</th>
                        <th className="text-right">Outstanding</th>
                        <th>Last Purchase</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(Array.isArray(data) ? data : []).map((c) => (
                        <tr key={c.id}>
                          <td className="font-semibold">{c.name}</td>
                          <td>{c.phone}</td>
                          <td>{c.email}</td>
                          <td className="text-right">{c.orderCount}</td>
                          <td className="text-right font-semibold">{formatCurrency(c.totalSpent)}</td>
                          <td className="text-right">{formatCurrency(c.totalPaid)}</td>
                          <td className={`text-right ${c.outstandingBalance > 0 ? 'text-danger font-semibold' : ''}`}>
                            {formatCurrency(c.outstandingBalance)}
                          </td>
                          <td>{formatDate(c.lastPurchaseDate)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
