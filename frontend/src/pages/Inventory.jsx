import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, Boxes, Loader2, PackagePlus, Pencil, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { adjustProductStock, createProduct, deleteProduct, getProducts, updateProduct } from '../services/api';
import './Inventory.css';

const emptyForm = { name: '', category: '', quantity: '', unit: 'pcs', price: '', minimumStock: '5' };
const money = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(value) || 0);

export default function Inventory({ onInventoryUpdated }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [adjustingId, setAdjustingId] = useState(null);
  const [adjustment, setAdjustment] = useState('');
  const [minimumThreshold, setMinimumThreshold] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { const response = await getProducts(); setProducts(response.data || []); }
    catch (err) { setError(err.message || 'Unable to load products from MongoDB.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const categories = useMemo(() => [...new Set(products.map((product) => product.category).filter(Boolean))].sort(), [products]);
  const visibleProducts = useMemo(() => products.filter((product) => {
    const q = search.trim().toLocaleLowerCase();
    return (!q || product.name.toLocaleLowerCase().includes(q) || product.category.toLocaleLowerCase().includes(q)) && (category === 'ALL' || product.category === category);
  }), [products, search, category]);
  const lowStockCount = products.filter((product) => Number(product.quantity) <= Number(product.minimumStock ?? 5)).length;

  const startAdd = () => { setEditingId(null); setForm(emptyForm); setActionError(''); setFormOpen(true); };
  const startEdit = (product) => { setEditingId(product._id); setForm({ name: product.name, category: product.category, quantity: product.quantity, unit: product.unit, price: product.price, minimumStock: product.minimumStock ?? 5 }); setActionError(''); setFormOpen(true); };
  const closeForm = () => { if (!saving) { setFormOpen(false); setEditingId(null); setForm(emptyForm); setActionError(''); } };

  const saveProduct = async (event) => {
    event.preventDefault(); setSaving(true); setActionError('');
    const payload = { ...form, quantity: Number(form.quantity), price: Number(form.price), minimumStock: Number(form.minimumStock) };
    try {
      if (editingId) await updateProduct(editingId, payload); else await createProduct(payload);
      closeForm(); await load(); await onInventoryUpdated?.();
    } catch (err) { setActionError(err.message || 'Could not save product.'); }
    finally { setSaving(false); }
  };

  const removeProduct = async (product) => {
    if (!window.confirm(`Delete ${product.name} from inventory?`)) return;
    setActionError('');
    try { await deleteProduct(product._id); await load(); await onInventoryUpdated?.(); }
    catch (err) { setActionError(err.message || 'Could not delete product.'); }
  };

  const adjustStock = async (product) => {
    const amount = Number(adjustment);
    if (!Number.isFinite(amount) || amount === 0) { setActionError('Enter a non-zero adjustment amount.'); return; }
    if (Number(product.quantity) + amount < 0) { setActionError('Stock cannot be reduced below zero.'); return; }
    if (!window.confirm(`${amount > 0 ? 'Add' : 'Remove'} ${Math.abs(amount)} ${product.unit} ${product.name}?`)) return;
    setActionError(''); setSaving(true);
    try {
      await adjustProductStock(product._id, amount, true);
      const threshold = Number(minimumThreshold);
      if (!Number.isFinite(threshold) || threshold < 0) throw new Error('Minimum stock threshold must be zero or more.');
      if (threshold !== Number(product.minimumStock ?? 5)) await updateProduct(product._id, { minimumStock: threshold });
      setAdjustingId(null); setAdjustment(''); await load(); await onInventoryUpdated?.();
    }
    catch (err) { setActionError(err.message || 'Could not adjust stock.'); }
    finally { setSaving(false); }
  };

  const saveThreshold = async (product) => {
    const value = Number(minimumThreshold);
    if (!Number.isFinite(value) || value < 0) { setActionError('Minimum stock threshold must be zero or more.'); return; }
    if (product && !window.confirm(`Set ${product.name} low-stock alert at ${value} ${product.unit}?`)) return;
    setSaving(true); setActionError('');
    try { await updateProduct(product._id, { minimumStock: value }); setAdjustingId(null); await load(); await onInventoryUpdated?.(); }
    catch (err) { setActionError(err.message || 'Could not update the minimum stock threshold.'); }
    finally { setSaving(false); }
  };

  return <div className="inventory-page">
    <div className="inventory-heading"><div><h2>Stock &amp; Inventory</h2><p>Manage product quantities, prices, and low-stock thresholds.</p></div><button className="inventory-primary" type="button" onClick={startAdd}><Plus size={17} /> Add product</button></div>
    <div className="inventory-summary"><article><span>Total products</span><strong>{products.length}</strong></article><article className={lowStockCount ? 'inventory-alert-card' : ''}><span>Low-stock products</span><strong>{lowStockCount}</strong><small>{lowStockCount ? 'At or below minimum stock' : 'All stock levels are healthy'}</small></article><article><span>Categories</span><strong>{categories.length}</strong></article></div>
    {actionError && <div className="inventory-error" role="alert"><AlertCircle size={18} />{actionError}<button type="button" onClick={() => setActionError('')} aria-label="Dismiss error"><X size={16} /></button></div>}
    <section className="inventory-panel">
      <div className="inventory-controls"><label className="inventory-search"><Search size={17} /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search product or category" aria-label="Search products" /></label><label className="inventory-category"><span>Category</span><select value={category} onChange={(event) => setCategory(event.target.value)}><option value="ALL">All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select></label><button className="inventory-refresh" type="button" onClick={load} disabled={loading}><RefreshCw size={16} className={loading ? 'spin' : ''} /> Refresh</button></div>
      {loading ? <div className="inventory-message" role="status"><Loader2 size={21} className="spin" /> Loading inventory from MongoDBâ€¦</div> : error ? <div className="inventory-message inventory-error"><AlertCircle size={20} /><span>{error}</span><button type="button" onClick={load}>Retry</button></div> : <div className="inventory-table-wrap"><table className="inventory-table"><thead><tr><th>Product</th><th>Category</th><th>Available stock</th><th>Price</th><th>Min. stock</th><th>Status</th><th>Actions</th></tr></thead><tbody>{visibleProducts.length === 0 ? <tr><td colSpan="7" className="inventory-empty">{products.length ? 'No products match your search.' : 'No products yet. Add your first inventory item.'}</td></tr> : visibleProducts.map((product) => { const low = Number(product.quantity) <= Number(product.minimumStock ?? 5); return <tr key={product._id}><td><strong>{product.name}</strong><small>{product.unit}</small></td><td>{product.category || 'General'}</td><td className="inventory-quantity">{product.quantity} <span>{product.unit}</span></td><td>{money(product.price)}</td><td>{product.minimumStock ?? 5} {product.unit}</td><td><span className={`inventory-status ${low ? 'is-low' : 'is-ok'}`}>{low && <AlertTriangle size={14} />}{low ? 'Low stock' : 'In stock'}</span></td><td><div className="inventory-actions"><button type="button" title="Edit product" aria-label={`Edit ${product.name}`} onClick={() => startEdit(product)}><Pencil size={16} /></button><button type="button" title="Adjust stock" aria-label={`Adjust ${product.name} stock`} onClick={() => { setAdjustingId(product._id); setMinimumThreshold(String(product.minimumStock ?? 5)); setAdjustment(''); }}><Boxes size={16} /></button><button type="button" title="Delete product" aria-label={`Delete ${product.name}`} onClick={() => removeProduct(product)}><Trash2 size={16} /></button></div></td></tr>; })}</tbody></table></div>}
      {!loading && !error && <div className="inventory-count">Showing {visibleProducts.length} of {products.length} products</div>}
    </section>
    {formOpen && <div className="inventory-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeForm(); }}><section className="inventory-modal" role="dialog" aria-modal="true" aria-labelledby="inventory-form-title"><div className="inventory-modal-head"><h3 id="inventory-form-title">{editingId ? 'Edit product' : 'Add product'}</h3><button type="button" onClick={closeForm} aria-label="Close"><X size={19} /></button></div>{actionError && <div className="inventory-inline-error" role="alert">{actionError}</div>}<form onSubmit={saveProduct}><label>Product name<input autoFocus required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label><label>Category<input value={form.category} placeholder="e.g. Grains" onChange={(e) => setForm({ ...form, category: e.target.value })} /></label><div className="inventory-form-row"><label>Quantity<input type="number" min="0" step="any" required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></label><label>Unit<input required value={form.unit} placeholder="kg, pcs, L" onChange={(e) => setForm({ ...form, unit: e.target.value })} /></label></div><div className="inventory-form-row"><label>Unit price (â‚¹)<input type="number" min="0" step="0.01" required value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></label><label>Minimum stock<input type="number" min="0" step="any" required value={form.minimumStock} onChange={(e) => setForm({ ...form, minimumStock: e.target.value })} /></label></div><div className="inventory-form-actions"><button type="button" className="inventory-secondary" onClick={closeForm}>Cancel</button><button type="submit" className="inventory-primary" disabled={saving}>{saving ? <Loader2 size={16} className="spin" /> : <PackagePlus size={16} />}{editingId ? 'Save changes' : 'Add product'}</button></div></form></section></div>}
    {adjustingId && (() => { const product = products.find((item) => item._id === adjustingId); if (!product) return null; return <div className="inventory-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAdjustingId(null); }}><section className="inventory-modal" role="dialog" aria-modal="true" aria-labelledby="inventory-adjust-title"><div className="inventory-modal-head"><h3 id="inventory-adjust-title">Stock settings Â· {product.name}</h3><button type="button" onClick={() => setAdjustingId(null)} aria-label="Close"><X size={19} /></button></div><p className="inventory-current-stock">Current stock: <strong>{product.quantity} {product.unit}</strong></p><label className="inventory-adjust-field">Adjust quantity<input type="number" step="any" value={adjustment} onChange={(e) => setAdjustment(e.target.value)} placeholder="Use a negative number to remove stock" /></label><p className="inventory-help">This change requires confirmation. Stock cannot go below zero.</p><label className="inventory-adjust-field">Minimum stock alert threshold<input type="number" min="0" step="any" value={minimumThreshold} onChange={(e) => setMinimumThreshold(e.target.value)} /></label>{actionError && <div className="inventory-inline-error" role="alert">{actionError}</div>}<div className="inventory-form-actions"><button type="button" className="inventory-secondary" onClick={() => setAdjustingId(null)}>Cancel</button><button type="button" className="inventory-primary" disabled={saving} onClick={async () => { if (adjustment) await adjustStock(product); else await saveThreshold(product); }}><Boxes size={16} />Confirm changes</button></div></section></div>; })()}
  </div>;
}
