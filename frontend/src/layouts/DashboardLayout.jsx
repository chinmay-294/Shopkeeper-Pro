import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Icon } from '../components/Icons';
import logoUrl from '../assets/logo.svg';

const NAV_SECTIONS = [
  {
    label: 'Overview',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
      { to: '/billing', label: 'POS & Billing', icon: 'pos' },
      { to: '/sales', label: 'Sales History', icon: 'sales' },
    ],
  },
  {
    label: 'Catalog & Stock',
    items: [
      { to: '/products', label: 'Products', icon: 'products' },
      { to: '/inventory', label: 'Inventory', icon: 'inventory' },
      { to: '/purchases', label: 'Purchases', icon: 'purchases' },
    ],
  },
  {
    label: 'Contacts & Finance',
    items: [
      { to: '/customers', label: 'Customers', icon: 'customers' },
      { to: '/suppliers', label: 'Suppliers', icon: 'suppliers' },
      { to: '/expenses', label: 'Expenses', icon: 'expenses' },
      { to: '/reports', label: 'Reports & Analytics', icon: 'reports' },
    ],
  },
];

const PAGE_TITLES = {
  '/dashboard': 'Dashboard',
  '/billing': 'Point of Sale & Billing',
  '/sales': 'Sales & Invoices',
  '/products': 'Product Management',
  '/inventory': 'Inventory & Stock Movements',
  '/purchases': 'Purchase Management',
  '/customers': 'Customer Management',
  '/suppliers': 'Supplier Management',
  '/expenses': 'Expense Management',
  '/reports': 'Reports & Analytics',
  '/users': 'Staff & Access Control',
};

export function DashboardLayout() {
  const { user, isAdmin, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const pageTitle = PAGE_TITLES[location.pathname] || 'Shopkeeper Management System';

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop no-print ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar no-print ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <img src={logoUrl} alt="Shopkeeper Pro logo" />
          <div>
            <div className="sidebar-brand-title">Shopkeeper Pro</div>
            <div className="sidebar-brand-sub">Retail & Inventory Suite</div>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {NAV_SECTIONS.map((section) => (
            <div key={section.label}>
              <div className="sidebar-section-label">{section.label}</div>
              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                  onClick={() => setSidebarOpen(false)}
                >
                  <Icon name={item.icon} size={18} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          ))}

          {isAdmin ? (
            <div>
              <div className="sidebar-section-label">Administration</div>
              <NavLink
                to="/users"
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon name="users" size={18} />
                <span>Users & Roles</span>
              </NavLink>
            </div>
          ) : null}
        </nav>

        <div className="sidebar-footer">
          <div>SQLite + Prisma Connected</div>
        </div>
      </aside>

      <div className="main-wrapper">
        <header className="topbar no-print">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
            >
              <Icon name="menu" size={20} />
            </button>
            <div className="topbar-breadcrumb">{pageTitle}</div>
          </div>

          <div className="topbar-right">
            <div className="user-pill">
              <div className="user-avatar">
                {user?.name?.charAt(0).toUpperCase() || 'U'}
              </div>
              <div className="user-meta">
                <span className="user-name">{user?.name}</span>
                <span className="user-role">{user?.role}</span>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleLogout}
              title="Sign out"
            >
              <Icon name="logout" size={16} />
              <span>Logout</span>
            </button>
          </div>
        </header>

        <main className="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
