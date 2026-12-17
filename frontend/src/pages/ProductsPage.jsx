import { useEffect, useState, useCallback } from 'react';
import { productService, categoryService } from '../services/endpoints';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import { useDebounce } from '../hooks/useDebounce';
import { Modal } from '../components/Modal';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { EmptyState } from '../components/EmptyState';
import { Icon } from '../components/Icons';
import { formatCurrency, formatDate, toInputDate, getErrorMessage } from '../utils/formatters';

const INITIAL_PRODUCT_FORM = {
  name: '',
  description: '',
  productCode: '',
  barcode: '',
  categoryId: '',
  purchasePrice: '',
  sellingPrice: '',
  quantity: '0',
  minStockLevel: '5',
  unit: 'pcs',
  expiryDate: '',
};

export function ProductsPage() {
  const { isManagerOrAdmin } = useAuth();
  const { notify } = useNotification();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [stockFilter, setStockFilter] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [form, setForm] = useState(INITIAL_PRODUCT_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catForm, setCatForm] = useState({ id: null, name: '', description: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [prods, cats] = await Promise.all([
        productService.list({
          search: debouncedSearch || undefined,
          categoryId: categoryFilter || undefined,
          stockStatus: stockFilter || undefined,
        }),
        categoryService.list(),
      ]);
      setProducts(prods);
      setCategories(cats);
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to load products.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, categoryFilter, stockFilter, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setForm({
      ...INITIAL_PRODUCT_FORM,
      categoryId: categories[0]?.id ? String(categories[0].id) : '',
    });
    setFormErrors({});
    setProductModalOpen(true);
  };

  const openEditModal = (product) => {
    setEditingProduct(product);
    setForm({
      name: product.name,
      description: product.description || '',
      productCode: product.productCode,
      barcode: product.barcode || '',
      categoryId: String(product.categoryId),
      purchasePrice: String(product.purchasePrice),
      sellingPrice: String(product.sellingPrice),
      quantity: String(product.quantity),
      minStockLevel: String(product.minStockLevel),
      unit: product.unit || 'pcs',
      expiryDate: toInputDate(product.expiryDate),
    });
    setFormErrors({});
    setProductModalOpen(true);
  };

  const validateForm = () => {
    const errs = {};
    if (!form.name.trim()) errs.name = 'Product name is required';
    if (!form.productCode.trim()) errs.productCode = 'Product code is required';
    if (!form.categoryId) errs.categoryId = 'Category is required';
    if (form.purchasePrice === '' || Number(form.purchasePrice) < 0) {
      errs.purchasePrice = 'Valid purchase price required';
    }
    if (form.sellingPrice === '' || Number(form.sellingPrice) < 0) {
      errs.sellingPrice = 'Valid selling price required';
    }
    if (form.quantity === '' || Number(form.quantity) < 0 || !Number.isInteger(Number(form.quantity))) {
      errs.quantity = 'Whole number >= 0 required';
    }
    if (form.minStockLevel === '' || Number(form.minStockLevel) < 0 || !Number.isInteger(Number(form.minStockLevel))) {
      errs.minStockLevel = 'Whole number >= 0 required';
    }
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        productCode: form.productCode.trim(),
        barcode: form.barcode.trim() || null,
        categoryId: Number(form.categoryId),
        purchasePrice: Number(form.purchasePrice),
        sellingPrice: Number(form.sellingPrice),
        quantity: Number(form.quantity),
        minStockLevel: Number(form.minStockLevel),
        unit: form.unit.trim() || 'pcs',
        expiryDate: form.expiryDate || null,
      };

      if (editingProduct) {
        await productService.update(editingProduct.id, payload);
        notify('Product updated successfully.', 'success');
      } else {
        await productService.create(payload);
        notify('Product added successfully.', 'success');
      }
      setProductModalOpen(false);
      loadData();
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to save product.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (product) => {
    if (!window.confirm(`Delete "${product.name}"?`)) return;
    try {
      const res = await productService.remove(product.id);
      notify(res.message || 'Product removed.', 'success');
      loadData();
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to delete product.'), 'error');
    }
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!catForm.name.trim()) return;
    try {
      if (catForm.id) {
        await categoryService.update(catForm.id, { name: catForm.name, description: catForm.description });
        notify('Category updated.', 'success');
      } else {
        await categoryService.create({ name: catForm.name, description: catForm.description });
        notify('Category created.', 'success');
      }
      setCatForm({ id: null, name: '', description: '' });
      loadData();
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to save category.'), 'error');
    }
  };

  const handleDeleteCategory = async (cat) => {
    if (!window.confirm(`Delete category "${cat.name}"?`)) return;
    try {
      await categoryService.remove(cat.id);
      notify('Category deleted.', 'success');
      loadData();
    } catch (err) {
      notify(getErrorMessage(err, 'Failed to delete category.'), 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Products</h1>
          <p className="page-subtitle">Manage catalog, pricing, barcodes, categories, and stock alerts</p>
        </div>
        {isManagerOrAdmin ? (
          <div className="page-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setCatModalOpen(true)}>
              Manage Categories
            </button>
            <button type="button" className="btn btn-primary" onClick={openCreateModal}>
              <Icon name="plus" size={16} />
              Add Product
            </button>
          </div>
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
                  placeholder="Search by name, code, or barcode..."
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
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>

              <select
                className="form-control"
                style={{ width: 180 }}
                value={stockFilter}
                onChange={(e) => setStockFilter(e.target.value)}
              >
                <option value="">All Stock Status</option>
                <option value="IN_STOCK">In Stock</option>
                <option value="LOW_STOCK">Low Stock</option>
                <option value="OUT_OF_STOCK">Out of Stock</option>
                <option value="EXPIRING">Expiring / Expired</option>
              </select>
            </div>
          </div>

          {loading ? (
            <LoadingSpinner message="Loading products..." />
          ) : products.length === 0 ? (
            <EmptyState
              title="No products found"
              description="Add your first product or adjust your search filters."
              action={
                isManagerOrAdmin ? (
                  <button type="button" className="btn btn-primary" onClick={openCreateModal}>
                    <Icon name="plus" size={16} /> Add Product
                  </button>
                ) : null
              }
            />
          ) : (
            <div className="table-container">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Code / Barcode</th>
                    <th>Category</th>
                    <th className="text-right">Cost Price</th>
                    <th className="text-right">Selling Price</th>
                    <th className="text-right">Stock</th>
                    <th>Expiry</th>
                    <th>Status</th>
                    {isManagerOrAdmin ? <th className="text-right">Actions</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div className="font-semibold">{p.name}</div>
                        {p.description ? (
                          <div className="text-muted" style={{ fontSize: 12, maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {p.description}
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <div className="font-mono" style={{ fontSize: 12.5 }}>{p.productCode}</div>
                        {p.barcode ? <div className="text-muted font-mono" style={{ fontSize: 11.5 }}>{p.barcode}</div> : null}
                      </td>
                      <td>{p.category?.name || '-'}</td>
                      <td className="text-right">{formatCurrency(p.purchasePrice)}</td>
                      <td className="text-right font-semibold">{formatCurrency(p.sellingPrice)}</td>
                      <td className="text-right font-semibold">
                        {p.quantity} {p.unit}
                        <div className="text-muted" style={{ fontSize: 11 }}>Min: {p.minStockLevel}</div>
                      </td>
                      <td>
                        {p.expiryDate ? (
                          <span className={p.isExpired ? 'text-danger font-semibold' : p.isExpiringSoon ? 'text-warning font-semibold' : ''}>
                            {formatDate(p.expiryDate)}
                          </span>
                        ) : (
                          <span className="text-muted">-</span>
                        )}
                      </td>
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
                          <div className="action-group">
                            <button
                              type="button"
                              className="btn btn-ghost btn-icon"
                              onClick={() => openEditModal(p)}
                              title="Edit product"
                            >
                              <Icon name="edit" size={16} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-icon text-danger"
                              onClick={() => handleDeleteProduct(p)}
                              title="Delete product"
                            >
                              <Icon name="trash" size={16} />
                            </button>
                          </div>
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

      {/* Add/Edit Product Modal */}
      <Modal
        isOpen={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        title={editingProduct ? 'Edit Product' : 'Add New Product'}
        wide
      >
        <form onSubmit={handleSaveProduct} id="product-form">
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">
                Product Name <span className="required">*</span>
              </label>
              <input
                type="text"
                className={`form-control ${formErrors.name ? 'error' : ''}`}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g., Basmati Rice 5kg"
              />
              {formErrors.name ? <span className="form-error">{formErrors.name}</span> : null}
            </div>

            <div className="form-group">
              <label className="form-label">
                Category <span className="required">*</span>
              </label>
              <select
                className={`form-control ${formErrors.categoryId ? 'error' : ''}`}
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              >
                <option value="">Select category</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
              {formErrors.categoryId ? <span className="form-error">{formErrors.categoryId}</span> : null}
            </div>

            <div className="form-group">
              <label className="form-label">
                Product Code / SKU <span className="required">*</span>
              </label>
              <input
                type="text"
                className={`form-control ${formErrors.productCode ? 'error' : ''}`}
                value={form.productCode}
                onChange={(e) => setForm({ ...form, productCode: e.target.value })}
                placeholder="e.g., GRC-101"
              />
              {formErrors.productCode ? <span className="form-error">{formErrors.productCode}</span> : null}
            </div>

            <div className="form-group">
              <label className="form-label">Barcode</label>
              <input
                type="text"
                className="form-control"
                value={form.barcode}
                onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                placeholder="Optional EAN/UPC barcode"
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                Purchase Price <span className="required">*</span>
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                className={`form-control ${formErrors.purchasePrice ? 'error' : ''}`}
                value={form.purchasePrice}
                onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })}
              />
              {formErrors.purchasePrice ? <span className="form-error">{formErrors.purchasePrice}</span> : null}
            </div>

            <div className="form-group">
              <label className="form-label">
                Selling Price <span className="required">*</span>
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                className={`form-control ${formErrors.sellingPrice ? 'error' : ''}`}
                value={form.sellingPrice}
                onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
              />
              {formErrors.sellingPrice ? <span className="form-error">{formErrors.sellingPrice}</span> : null}
            </div>

            <div className="form-group">
              <label className="form-label">
                Available Quantity <span className="required">*</span>
              </label>
              <input
                type="number"
                min="0"
                className={`form-control ${formErrors.quantity ? 'error' : ''}`}
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              />
              {formErrors.quantity ? <span className="form-error">{formErrors.quantity}</span> : null}
            </div>

            <div className="form-group">
              <label className="form-label">
                Minimum Stock Level <span className="required">*</span>
              </label>
              <input
                type="number"
                min="0"
                className={`form-control ${formErrors.minStockLevel ? 'error' : ''}`}
                value={form.minStockLevel}
                onChange={(e) => setForm({ ...form, minStockLevel: e.target.value })}
              />
              {formErrors.minStockLevel ? <span className="form-error">{formErrors.minStockLevel}</span> : null}
            </div>

            <div className="form-group">
              <label className="form-label">Unit</label>
              <input
                type="text"
                className="form-control"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                placeholder="pcs, kg, bottle, pack..."
              />
            </div>

            <div className="form-group">
              <label className="form-label">Expiry Date (Optional)</label>
              <input
                type="date"
                className="form-control"
                value={form.expiryDate}
                onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
              />
            </div>

            <div className="form-group full-width">
              <label className="form-label">Description</label>
              <textarea
                rows={2}
                className="form-control"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Optional product notes or variant details"
              />
            </div>
          </div>
        </form>
        <div className="modal-footer" style={{ margin: '18px -20px -20px' }}>
          <button type="button" className="btn btn-secondary" onClick={() => setProductModalOpen(false)}>
            Cancel
          </button>
          <button type="submit" form="product-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : editingProduct ? 'Update Product' : 'Save Product'}
          </button>
        </div>
      </Modal>

      {/* Category Manager Modal */}
      <Modal
        isOpen={catModalOpen}
        onClose={() => {
          setCatModalOpen(false);
          setCatForm({ id: null, name: '', description: '' });
        }}
        title="Manage Product Categories"
      >
        <form onSubmit={handleSaveCategory} style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
          <input
            type="text"
            className="form-control"
            placeholder="Category name"
            value={catForm.name}
            onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
            required
          />
          <input
            type="text"
            className="form-control"
            placeholder="Description (optional)"
            value={catForm.description}
            onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
          />
          <button type="submit" className="btn btn-primary">
            {catForm.id ? 'Update' : 'Add'}
          </button>
        </form>

        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Products</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((cat) => (
                <tr key={cat.id}>
                  <td>
                    <div className="font-semibold">{cat.name}</div>
                    {cat.description ? <div className="text-muted" style={{ fontSize: 12 }}>{cat.description}</div> : null}
                  </td>
                  <td>{cat._count?.products ?? 0}</td>
                  <td className="text-right">
                    <div className="action-group">
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={() => setCatForm({ id: cat.id, name: cat.name, description: cat.description || '' })}
                      >
                        <Icon name="edit" size={15} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon text-danger"
                        onClick={() => handleDeleteCategory(cat)}
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  );
}
