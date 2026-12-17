import api from './api';

export const authService = {
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data.data),
  register: (payload) => api.post('/auth/register', payload).then((r) => r.data.data),
  getProfile: () => api.get('/auth/me').then((r) => r.data.data),
  listUsers: () => api.get('/auth/users').then((r) => r.data.data),
  createUser: (payload) => api.post('/auth/users', payload).then((r) => r.data.data),
  updateUser: (id, payload) => api.patch(`/auth/users/${id}`, payload).then((r) => r.data.data),
};

export const dashboardService = {
  getSummary: () => api.get('/dashboard').then((r) => r.data.data),
};

export const categoryService = {
  list: () => api.get('/categories').then((r) => r.data.data),
  create: (payload) => api.post('/categories', payload).then((r) => r.data.data),
  update: (id, payload) => api.put(`/categories/${id}`, payload).then((r) => r.data.data),
  remove: (id) => api.delete(`/categories/${id}`).then((r) => r.data.data),
};

export const productService = {
  list: (params) => api.get('/products', { params }).then((r) => r.data.data),
  getById: (id) => api.get(`/products/${id}`).then((r) => r.data.data),
  lookup: (code) => api.get(`/products/lookup/${encodeURIComponent(code)}`).then((r) => r.data.data),
  create: (payload) => api.post('/products', payload).then((r) => r.data.data),
  update: (id, payload) => api.put(`/products/${id}`, payload).then((r) => r.data.data),
  remove: (id) => api.delete(`/products/${id}`).then((r) => r.data.data),
};

export const customerService = {
  list: (params) => api.get('/customers', { params }).then((r) => r.data.data),
  getById: (id) => api.get(`/customers/${id}`).then((r) => r.data.data),
  create: (payload) => api.post('/customers', payload).then((r) => r.data.data),
  update: (id, payload) => api.put(`/customers/${id}`, payload).then((r) => r.data.data),
  remove: (id) => api.delete(`/customers/${id}`).then((r) => r.data.data),
  recordPayment: (id, payload) => api.post(`/customers/${id}/payments`, payload).then((r) => r.data.data),
};

export const supplierService = {
  list: (params) => api.get('/suppliers', { params }).then((r) => r.data.data),
  getById: (id) => api.get(`/suppliers/${id}`).then((r) => r.data.data),
  create: (payload) => api.post('/suppliers', payload).then((r) => r.data.data),
  update: (id, payload) => api.put(`/suppliers/${id}`, payload).then((r) => r.data.data),
  remove: (id) => api.delete(`/suppliers/${id}`).then((r) => r.data.data),
  recordPayment: (id, payload) => api.post(`/suppliers/${id}/payments`, payload).then((r) => r.data.data),
};

export const saleService = {
  list: (params) => api.get('/sales', { params }).then((r) => r.data.data),
  getById: (id) => api.get(`/sales/${id}`).then((r) => r.data.data),
  create: (payload) => api.post('/sales', payload).then((r) => r.data.data),
  returnOrCancel: (id, payload) => api.post(`/sales/${id}/return`, payload).then((r) => r.data.data),
};

export const purchaseService = {
  list: (params) => api.get('/purchases', { params }).then((r) => r.data.data),
  getById: (id) => api.get(`/purchases/${id}`).then((r) => r.data.data),
  create: (payload) => api.post('/purchases', payload).then((r) => r.data.data),
  recordPayment: (id, payload) => api.post(`/purchases/${id}/payments`, payload).then((r) => r.data.data),
};

export const inventoryService = {
  getOverview: (params) => api.get('/inventory', { params }).then((r) => r.data.data),
  getMovements: (params) => api.get('/inventory/movements', { params }).then((r) => r.data.data),
  adjustStock: (payload) => api.post('/inventory/adjust', payload).then((r) => r.data.data),
};

export const expenseService = {
  list: (params) => api.get('/expenses', { params }).then((r) => r.data.data),
  create: (payload) => api.post('/expenses', payload).then((r) => r.data.data),
  update: (id, payload) => api.put(`/expenses/${id}`, payload).then((r) => r.data.data),
  remove: (id) => api.delete(`/expenses/${id}`).then((r) => r.data.data),
};

export const reportService = {
  getSales: (params) => api.get('/reports/sales', { params }).then((r) => r.data.data),
  getPurchases: (params) => api.get('/reports/purchases', { params }).then((r) => r.data.data),
  getExpenses: (params) => api.get('/reports/expenses', { params }).then((r) => r.data.data),
  getProfitLoss: (params) => api.get('/reports/profit-loss', { params }).then((r) => r.data.data),
  getBestSelling: (params) => api.get('/reports/best-selling', { params }).then((r) => r.data.data),
  getInventory: (params) => api.get('/reports/inventory', { params }).then((r) => r.data.data),
  getCustomers: (params) => api.get('/reports/customers', { params }).then((r) => r.data.data),
  downloadCsv: async (type, params) => {
    const response = await api.get(`/reports/export/${type}`, {
      params,
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([response.data], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${type}-report.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};
