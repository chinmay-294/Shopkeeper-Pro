import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { dashboardService, saleService } from '../services/endpoints';
import { StatCard } from '../components/StatCard';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { InvoiceView } from '../components/InvoiceModal';
import { Icon } from '../components/Icons';
import { formatCurrency, formatDateTime, formatNumber, getErrorMessage } from '../utils/formatters';

export function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedSale, setSelectedSale] = useState(null);

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const summary = await dashboardService.getSummary();
      setData(summary);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load dashboard data.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const openInvoice = async (saleId) => {
    try {
      const sale = await saleService.getById(saleId);
      setSelectedSale(sale);
    } catch {
      // ignore if deleted
    }
  };

  if (loading) {
    return <LoadingSpinner message="Loading live store metrics from SQLite..." />;
  }

  if (error) {
    return (
      <div className="alert-banner danger">
        <span>{error}</span>
        <button type="button" className="btn btn-secondary btn-sm" onClick={loadDashboard}>
          Retry
        </button>
      </div>
    );
  }

  const m = data.metrics;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Store Overview</h1>
          <p className="page-subtitle">Real-time sales, inventory, and profit summary from database</p>
        </div>
        <div className="page-actions">
          <Link to="/billing" className="btn btn-primary">
            <Icon name="plus" size={16} />
            New Sale / Bill
          </Link>
          <Link to="/purchases" className="btn btn-secondary">
            <Icon name="purchases" size={16} />
            Record Purchase
          </Link>
        </div>
      </div>

      {/* 8 KPI Cards */}
      <div className="stats-grid">
        <StatCard
          label="Total Sales Today"
          value={formatCurrency(m.totalSalesToday)}
          hint="Completed invoices today"
          icon="pos"
          tone="blue"
        />
        <StatCard
          label="Total Sales This Month"
          value={formatCurrency(m.totalSalesThisMonth)}
          hint="Current calendar month"
          icon="trending"
          tone="green"
        />
        <StatCard
          label="Total Products"
          value={formatNumber(m.totalProducts)}
          hint="Active SKUs in catalog"
          icon="products"
          tone="sky"
        />
        <StatCard
          label="Total Customers"
          value={formatNumber(m.totalCustomers)}
          hint="Registered customer profiles"
          icon="customers"
          tone="blue"
        />
        <StatCard
          label="Low Stock Products"
          value={formatNumber(m.lowStockProducts)}
          hint={`${m.outOfStockProducts} out of stock`}
          icon="alert"
          tone={m.lowStockProducts > 0 ? 'red' : 'green'}
        />
        <StatCard
          label="Total Purchases"
          value={formatCurrency(m.totalPurchases)}
          hint={`This month: ${formatCurrency(m.totalPurchasesThisMonth)}`}
          icon="purchases"
          tone="amber"
        />
        <StatCard
          label="Total Expenses"
          value={formatCurrency(m.totalExpenses)}
          hint={`This month: ${formatCurrency(m.totalExpensesThisMonth)}`}
          icon="expenses"
          tone="red"
        />
        <StatCard
          label="Net Profit"
          value={formatCurrency(m.netProfit)}
          hint={`This month: ${formatCurrency(m.netProfitThisMonth)}`}
          icon="reports"
          tone={m.netProfit >= 0 ? 'green' : 'red'}
        />
      </div>

      {/* Charts */}
      <div className="charts-grid">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Daily Sales & Profit (Last 14 Days)</h2>
              <p className="card-subtitle">Revenue vs gross product profit</p>
            </div>
          </div>
          <div className="card-body">
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.charts.dailySales}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => formatCurrency(val)} />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="sales"
                    name="Sales"
                    stroke="#2563eb"
                    fill="#dbeafe"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="profit"
                    name="Gross Profit"
                    stroke="#059669"
                    fill="#d1fae5"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Monthly Cashflow (Last 6 Months)</h2>
              <p className="card-subtitle">Sales, Purchases, and Operating Expenses</p>
            </div>
          </div>
          <div className="card-body">
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.monthlyPerformance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => formatCurrency(val)} />
                  <Legend />
                  <Bar dataKey="sales" name="Sales" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="purchases" name="Purchases" fill="#d97706" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses" fill="#dc2626" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Widgets */}
      <div className="dashboard-widgets-grid">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Recent Transactions</h2>
              <p className="card-subtitle">Latest billing activity</p>
            </div>
            <Link to="/sales" className="btn btn-secondary btn-sm">View All</Link>
          </div>
          <div className="table-container">
            {data.recentTransactions.length === 0 ? (
              <EmptyState title="No sales yet" description="Create your first invoice from POS & Billing." />
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Customer</th>
                    <th>Status</th>
                    <th className="text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentTransactions.map((sale) => (
                    <tr key={sale.id} style={{ cursor: 'pointer' }} onClick={() => openInvoice(sale.id)}>
                      <td className="font-mono font-semibold">{sale.invoiceNumber}</td>
                      <td>{sale.customer?.name || 'Walk-in'}</td>
                      <td>
                        <span className={`badge ${sale.status === 'COMPLETED' ? 'badge-success' : 'badge-danger'}`}>
                          {sale.status}
                        </span>
                      </td>
                      <td className="text-right font-semibold">{formatCurrency(sale.totalAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Top-Selling Products</h2>
              <p className="card-subtitle">Ranked by units sold</p>
            </div>
            <Link to="/reports" className="btn btn-secondary btn-sm">Full Report</Link>
          </div>
          <div className="table-container">
            {data.topSellingProducts.length === 0 ? (
              <EmptyState title="No product sales recorded" description="Top products appear here once sales are completed." />
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th className="text-right">Units Sold</th>
                    <th className="text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {data.topSellingProducts.map((item) => (
                    <tr key={item.productId}>
                      <td className="font-semibold">{item.productName}</td>
                      <td className="text-right">{formatNumber(item.quantitySold)}</td>
                      <td className="text-right font-semibold">{formatCurrency(item.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Low-Stock Alerts</h2>
              <p className="card-subtitle">Products at or below minimum stock threshold</p>
            </div>
            <Link to="/inventory" className="btn btn-secondary btn-sm">Manage Stock</Link>
          </div>
          <div className="table-container">
            {data.lowStockAlerts.length === 0 ? (
              <EmptyState title="All stock levels healthy" description="No products are currently below their minimum stock level." />
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th className="text-right">Available</th>
                    <th className="text-right">Min Level</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.lowStockAlerts.map((prod) => (
                    <tr key={prod.id}>
                      <td>
                        <div className="font-semibold">{prod.name}</div>
                        <div className="text-muted" style={{ fontSize: 12 }}>{prod.productCode}</div>
                      </td>
                      <td className="text-right font-semibold">{prod.quantity} {prod.unit}</td>
                      <td className="text-right">{prod.minStockLevel}</td>
                      <td>
                        <span className={`badge ${prod.quantity <= 0 ? 'badge-danger' : 'badge-warning'}`}>
                          {prod.quantity <= 0 ? 'Out of Stock' : 'Low Stock'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Recent Customer Activity</h2>
              <p className="card-subtitle">Latest registered customer orders</p>
            </div>
            <Link to="/customers" className="btn btn-secondary btn-sm">Customers</Link>
          </div>
          <div className="table-container">
            {data.recentCustomerActivity.length === 0 ? (
              <EmptyState title="No customer activity yet" description="Assign customers to invoices during billing to track activity." />
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Date</th>
                    <th className="text-right">Amount</th>
                    <th className="text-right">Due</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentCustomerActivity.map((act) => (
                    <tr key={act.id}>
                      <td>
                        <div className="font-semibold">{act.customer?.name}</div>
                        <div className="text-muted" style={{ fontSize: 12 }}>{act.invoiceNumber}</div>
                      </td>
                      <td style={{ fontSize: 12.5 }}>{formatDateTime(act.saleDate)}</td>
                      <td className="text-right font-semibold">{formatCurrency(act.totalAmount)}</td>
                      <td className="text-right">
                        <span className={act.customer?.outstandingBalance > 0 ? 'text-danger font-semibold' : 'text-muted'}>
                          {formatCurrency(act.customer?.outstandingBalance || 0)}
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

      <Modal
        isOpen={Boolean(selectedSale)}
        onClose={() => setSelectedSale(null)}
        title="Invoice Preview"
        wide
      >
        <InvoiceView sale={selectedSale} onClose={() => setSelectedSale(null)} />
      </Modal>
    </div>
  );
}
