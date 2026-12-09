'use client';

import { useState } from 'react';
import {
  Search, Eye, ChevronLeft, ChevronRight, Package, Plus, Edit, Trash2,
  AlertCircle, CheckCircle, Clock, TrendingDown, Box, IndianRupee,
  Calendar, Filter, X, Layers, Wallet,
} from 'lucide-react';

interface InventoryItem {
  id: string;
  name: string;
  category: string;
  description: string;
  sku: string;
  quantity: number;
  unit: string;
  minStock: number;
  maxStock: number;
  costPrice: number;
  sellingPrice: number;
  location: string;
  supplier: string;
  expiryDate?: string;
  status: 'In Stock' | 'Low Stock' | 'Out of Stock' | 'Expired';
  lastUpdated: string;
  createdAt: string;
}

const inventoryData: InventoryItem[] = [
  { id: '1', name: 'Paracetamol 500mg', category: 'Medications', description: 'Pain relief and fever reducer tablets', sku: 'MED-001', quantity: 450, unit: 'Tablets', minStock: 100, maxStock: 500, costPrice: 0.50, sellingPrice: 1.50, location: 'Pharmacy Aisle 3', supplier: 'MediPharm Distributors', expiryDate: '2027-12-31', status: 'In Stock', lastUpdated: '2026-09-04T10:30:00Z', createdAt: '2025-01-15T08:00:00Z' },
  { id: '2', name: 'Surgical Gloves (Large)', category: 'Medical Supplies', description: 'Sterile latex surgical gloves, box of 100', sku: 'SUP-002', quantity: 80, unit: 'Boxes', minStock: 50, maxStock: 200, costPrice: 12.00, sellingPrice: 25.00, location: 'Storage Room B', supplier: 'SafeCare Supplies', expiryDate: '2027-06-30', status: 'In Stock', lastUpdated: '2026-09-03T14:15:00Z', createdAt: '2025-02-20T10:00:00Z' },
  { id: '3', name: 'Face Masks (Surgical)', category: 'Medical Supplies', description: 'Disposable surgical masks, pack of 50', sku: 'SUP-003', quantity: 30, unit: 'Packs', minStock: 40, maxStock: 150, costPrice: 8.00, sellingPrice: 15.00, location: 'Storage Room A', supplier: 'SafeCare Supplies', expiryDate: '2027-08-15', status: 'Low Stock', lastUpdated: '2026-09-02T09:00:00Z', createdAt: '2025-03-10T11:30:00Z' },
  { id: '4', name: 'Blood Pressure Monitor', category: 'Equipment', description: 'Digital upper arm blood pressure monitor', sku: 'EQP-004', quantity: 15, unit: 'Units', minStock: 5, maxStock: 30, costPrice: 45.00, sellingPrice: 89.00, location: 'Equipment Room', supplier: 'MedTech Solutions', lastUpdated: '2026-09-01T16:45:00Z', createdAt: '2025-04-05T13:00:00Z', status: 'In Stock' },
  { id: '5', name: 'Amoxicillin 250mg', category: 'Medications', description: 'Antibiotic capsules, 30 per box', sku: 'MED-005', quantity: 0, unit: 'Boxes', minStock: 20, maxStock: 80, costPrice: 15.00, sellingPrice: 35.00, location: 'Pharmacy Aisle 1', supplier: 'PharmaPlus Wholesalers', expiryDate: '2027-03-31', status: 'Out of Stock', lastUpdated: '2026-08-28T11:00:00Z', createdAt: '2025-05-12T09:00:00Z' },
  { id: '6', name: 'Bandages (Assorted)', category: 'Medical Supplies', description: 'Assorted adhesive bandages, box of 100', sku: 'SUP-006', quantity: 120, unit: 'Boxes', minStock: 30, maxStock: 100, costPrice: 6.00, sellingPrice: 12.00, location: 'Pharmacy Aisle 2', supplier: 'MediPharm Distributors', expiryDate: '2028-01-15', status: 'In Stock', lastUpdated: '2026-09-04T08:30:00Z', createdAt: '2025-06-18T14:30:00Z' },
  { id: '7', name: 'Stethoscope (Premium)', category: 'Equipment', description: 'Professional grade stethoscope', sku: 'EQP-007', quantity: 8, unit: 'Units', minStock: 3, maxStock: 15, costPrice: 120.00, sellingPrice: 250.00, location: 'Equipment Room', supplier: 'MedTech Solutions', lastUpdated: '2026-09-01T10:00:00Z', createdAt: '2025-07-22T08:15:00Z', status: 'In Stock' },
  { id: '8', name: 'Insulin Syringes', category: 'Medical Supplies', description: 'U-100 insulin syringes, box of 100', sku: 'SUP-008', quantity: 25, unit: 'Boxes', minStock: 40, maxStock: 120, costPrice: 10.00, sellingPrice: 22.00, location: 'Storage Room B', supplier: 'SafeCare Supplies', expiryDate: '2027-09-30', status: 'Low Stock', lastUpdated: '2026-08-30T13:20:00Z', createdAt: '2025-08-10T11:00:00Z' },
  { id: '9', name: 'Ibuprofen 400mg', category: 'Medications', description: 'Anti-inflammatory pain relief tablets', sku: 'MED-009', quantity: 200, unit: 'Tablets', minStock: 50, maxStock: 300, costPrice: 0.75, sellingPrice: 2.00, location: 'Pharmacy Aisle 3', supplier: 'PharmaPlus Wholesalers', expiryDate: '2027-11-30', status: 'In Stock', lastUpdated: '2026-09-04T09:45:00Z', createdAt: '2025-09-15T10:00:00Z' },
  { id: '10', name: 'Oxygen Masks', category: 'Medical Supplies', description: 'Adult oxygen masks with tubing', sku: 'SUP-010', quantity: 5, unit: 'Boxes', minStock: 20, maxStock: 60, costPrice: 18.00, sellingPrice: 40.00, location: 'Storage Room A', supplier: 'MediPharm Distributors', expiryDate: '2027-10-15', status: 'Low Stock', lastUpdated: '2026-08-25T15:30:00Z', createdAt: '2025-10-01T09:00:00Z' },
  { id: '11', name: 'Dental Syringe', category: 'Equipment', description: 'Dental anesthesia syringe, reusable', sku: 'EQP-011', quantity: 12, unit: 'Units', minStock: 5, maxStock: 20, costPrice: 85.00, sellingPrice: 180.00, location: 'Equipment Room', supplier: 'DentalTech Supplies', lastUpdated: '2026-08-28T12:00:00Z', createdAt: '2025-11-05T13:30:00Z', status: 'In Stock' },
  { id: '12', name: 'Expired Test Strips', category: 'Medical Supplies', description: 'Blood glucose test strips (EXPIRED)', sku: 'SUP-012', quantity: 45, unit: 'Boxes', minStock: 10, maxStock: 50, costPrice: 5.00, sellingPrice: 0.00, location: 'Storage Room C', supplier: 'SafeCare Supplies', expiryDate: '2025-12-31', status: 'Expired', lastUpdated: '2026-01-15T10:00:00Z', createdAt: '2024-12-01T08:00:00Z' },
  { id: '13', name: 'Loratadine 10mg', category: 'Medications', description: 'Antihistamine allergy relief tablets', sku: 'MED-013', quantity: 120, unit: 'Tablets', minStock: 30, maxStock: 200, costPrice: 1.20, sellingPrice: 3.00, location: 'Pharmacy Aisle 2', supplier: 'PharmaPlus Wholesalers', expiryDate: '2028-02-15', status: 'In Stock', lastUpdated: '2026-09-02T10:00:00Z', createdAt: '2025-10-15T09:00:00Z' },
  { id: '14', name: 'IV Cannula 18G', category: 'Medical Supplies', description: 'Intravenous cannula, box of 50', sku: 'SUP-014', quantity: 18, unit: 'Boxes', minStock: 25, maxStock: 80, costPrice: 22.00, sellingPrice: 45.00, location: 'Storage Room B', supplier: 'SafeCare Supplies', expiryDate: '2027-11-30', status: 'Low Stock', lastUpdated: '2026-08-29T14:30:00Z', createdAt: '2025-11-20T10:00:00Z' },
  { id: '15', name: 'ECG Electrodes', category: 'Medical Supplies', description: 'Disposable ECG electrodes, pack of 100', sku: 'SUP-015', quantity: 60, unit: 'Packs', minStock: 20, maxStock: 100, costPrice: 8.00, sellingPrice: 18.00, location: 'Storage Room A', supplier: 'MediPharm Distributors', expiryDate: '2028-03-15', status: 'In Stock', lastUpdated: '2026-09-03T11:00:00Z', createdAt: '2025-12-01T09:30:00Z' },
  { id: '16', name: 'Salbutamol Inhaler', category: 'Medications', description: 'Asthma relief inhaler, 200 doses', sku: 'MED-016', quantity: 0, unit: 'Units', minStock: 10, maxStock: 40, costPrice: 14.00, sellingPrice: 30.00, location: 'Pharmacy Aisle 1', supplier: 'PharmaPlus Wholesalers', expiryDate: '2027-08-31', status: 'Out of Stock', lastUpdated: '2026-09-01T08:00:00Z', createdAt: '2025-12-15T11:00:00Z' },
  { id: '17', name: 'Cetirizine 10mg', category: 'Medications', description: 'Antihistamine for allergy relief', sku: 'MED-017', quantity: 85, unit: 'Tablets', minStock: 25, maxStock: 150, costPrice: 0.90, sellingPrice: 2.50, location: 'Pharmacy Aisle 2', supplier: 'PharmaPlus Wholesalers', expiryDate: '2028-04-30', status: 'In Stock', lastUpdated: '2026-09-04T11:00:00Z', createdAt: '2026-01-10T09:00:00Z' },
  { id: '18', name: 'Surgical Scissors', category: 'Equipment', description: 'Stainless steel surgical scissors, 5.5"', sku: 'EQP-018', quantity: 22, unit: 'Units', minStock: 8, maxStock: 30, costPrice: 35.00, sellingPrice: 75.00, location: 'Equipment Room', supplier: 'MedTech Solutions', lastUpdated: '2026-09-02T15:00:00Z', createdAt: '2026-01-20T10:30:00Z', status: 'In Stock' },
  { id: '19', name: 'N95 Respirator Masks', category: 'Medical Supplies', description: 'N95 filtering facepiece respirators, box of 20', sku: 'SUP-019', quantity: 45, unit: 'Boxes', minStock: 30, maxStock: 100, costPrice: 25.00, sellingPrice: 55.00, location: 'Storage Room A', supplier: 'SafeCare Supplies', expiryDate: '2028-01-31', status: 'In Stock', lastUpdated: '2026-09-03T09:30:00Z', createdAt: '2026-02-01T11:00:00Z' },
  { id: '20', name: 'Omeprazole 20mg', category: 'Medications', description: 'Proton pump inhibitor for acid reflux', sku: 'MED-020', quantity: 150, unit: 'Capsules', minStock: 40, maxStock: 200, costPrice: 0.60, sellingPrice: 1.80, location: 'Pharmacy Aisle 3', supplier: 'MediPharm Distributors', expiryDate: '2028-05-15', status: 'In Stock', lastUpdated: '2026-09-04T08:00:00Z', createdAt: '2026-02-15T09:00:00Z' },
  { id: '21', name: 'Thermometer (Digital)', category: 'Equipment', description: 'Digital infrared forehead thermometer', sku: 'EQP-021', quantity: 7, unit: 'Units', minStock: 5, maxStock: 20, costPrice: 30.00, sellingPrice: 65.00, location: 'Equipment Room', supplier: 'MedTech Solutions', lastUpdated: '2026-08-31T16:00:00Z', createdAt: '2026-03-01T08:30:00Z', status: 'In Stock' },
  { id: '22', name: 'Sterile Gauze Pads', category: 'Medical Supplies', description: '4x4 sterile gauze pads, pack of 100', sku: 'SUP-022', quantity: 35, unit: 'Packs', minStock: 20, maxStock: 80, costPrice: 7.00, sellingPrice: 16.00, location: 'Storage Room B', supplier: 'SafeCare Supplies', expiryDate: '2028-06-30', status: 'Low Stock', lastUpdated: '2026-08-28T11:30:00Z', createdAt: '2026-03-15T10:00:00Z' },
  { id: '23', name: 'Metformin 500mg', category: 'Medications', description: 'Antidiabetic medication for type 2 diabetes', sku: 'MED-023', quantity: 90, unit: 'Tablets', minStock: 30, maxStock: 120, costPrice: 0.45, sellingPrice: 1.20, location: 'Pharmacy Aisle 1', supplier: 'PharmaPlus Wholesalers', expiryDate: '2028-02-28', status: 'In Stock', lastUpdated: '2026-09-01T14:00:00Z', createdAt: '2026-04-01T09:00:00Z' },
  { id: '24', name: 'Wheelchair (Standard)', category: 'Equipment', description: 'Standard manual wheelchair with footrests', sku: 'EQP-024', quantity: 3, unit: 'Units', minStock: 2, maxStock: 8, costPrice: 180.00, sellingPrice: 350.00, location: 'Equipment Room', supplier: 'MedTech Solutions', lastUpdated: '2026-08-30T10:00:00Z', createdAt: '2026-04-15T08:00:00Z', status: 'In Stock' },
];

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
}

function getStatusStyle(status: InventoryItem['status']): string {
  switch (status) {
    case 'In Stock': return 'bg-emerald-50 text-emerald-700 ring-emerald-600/20';
    case 'Low Stock': return 'bg-amber-50 text-amber-700 ring-amber-600/20';
    case 'Out of Stock': return 'bg-rose-50 text-rose-700 ring-rose-600/20';
    case 'Expired': return 'bg-slate-100 text-slate-600 ring-slate-500/20';
    default: return 'bg-slate-100 text-slate-600 ring-slate-500/20';
  }
}

function getStatusIcon(status: InventoryItem['status']) {
  switch (status) {
    case 'In Stock': return <CheckCircle size={13} className="text-emerald-600" />;
    case 'Low Stock': return <AlertCircle size={13} className="text-amber-600" />;
    case 'Out of Stock': return <AlertCircle size={13} className="text-rose-600" />;
    case 'Expired': return <Clock size={13} className="text-slate-500" />;
    default: return null;
  }
}

function getStockHealth(item: InventoryItem): number {
  if (item.quantity >= item.maxStock) return 100;
  if (item.quantity <= 0) return 0;
  const range = item.maxStock - item.minStock;
  if (range <= 0) return 50;
  return Math.max(0, Math.min(100, Math.round(((item.quantity - item.minStock) / range) * 100)));
}

function generateSKU(category: string): string {
  const prefix = category === 'Medications' ? 'MED' : category === 'Medical Supplies' ? 'SUP' : category === 'Equipment' ? 'EQP' : 'GEN';
  return `${prefix}-${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`;
}

function determineStatus(quantity: number, minStock: number, expiryDate?: string): InventoryItem['status'] {
  if (expiryDate && new Date(expiryDate) < new Date()) return 'Expired';
  if (quantity <= 0) return 'Out of Stock';
  if (quantity < minStock) return 'Low Stock';
  return 'In Stock';
}

export default function InventoryPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemToDelete, setItemToDelete] = useState<InventoryItem | null>(null);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>(inventoryData);
  const [newItem, setNewItem] = useState<Partial<InventoryItem>>({
    name: '', category: 'Medications', description: '', sku: '', quantity: 0,
    unit: 'Units', minStock: 10, maxStock: 50, costPrice: 0, sellingPrice: 0,
    location: '', supplier: '', expiryDate: '', status: 'In Stock',
  });

  const itemsPerPage = 9;
  const categories = ['All', ...new Set(inventoryItems.map(i => i.category))];
  const statuses = ['All', 'In Stock', 'Low Stock', 'Out of Stock', 'Expired'];

  const filteredItems = inventoryItems.filter(item => {
    const q = searchTerm.toLowerCase();
    const matchesSearch = item.name.toLowerCase().includes(q) || item.sku.toLowerCase().includes(q) || item.category.toLowerCase().includes(q) || item.supplier.toLowerCase().includes(q);
    const matchesCategory = categoryFilter === 'All' || item.category === categoryFilter;
    const matchesStatus = statusFilter === 'All' || item.status === statusFilter;
    return matchesSearch && matchesCategory && matchesStatus;
  });

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedItems = filteredItems.slice(startIndex, startIndex + itemsPerPage);

  const totalItems = inventoryItems.length;
  const totalValue = inventoryItems.reduce((s, i) => s + i.quantity * i.costPrice, 0);
  const lowStockItems = inventoryItems.filter(i => i.status === 'Low Stock').length;
  const outOfStockItems = inventoryItems.filter(i => i.status === 'Out of Stock').length;
  const expiredItems = inventoryItems.filter(i => i.status === 'Expired').length;

  const handleFilterChange = (type: 'category' | 'status', value: string) => {
    if (type === 'category') setCategoryFilter(value); else setStatusFilter(value);
    setCurrentPage(1);
  };

  const handleSaveItem = () => {
    if (!newItem.name || !newItem.category || !newItem.supplier || !newItem.location) {
      alert('Please fill in all required fields (Name, Category, Supplier, Location)');
      return;
    }
    const now = new Date().toISOString();
    const sku = newItem.sku || generateSKU(newItem.category);
    const quantity = newItem.quantity ?? 0;
    const minStock = newItem.minStock ?? 10;
    const expiryDate = newItem.expiryDate || undefined;
    const itemDetails = {
      name: newItem.name,
      category: newItem.category,
      description: newItem.description || '',
      sku,
      quantity,
      unit: newItem.unit || 'Units',
      minStock,
      maxStock: newItem.maxStock ?? 50,
      costPrice: newItem.costPrice ?? 0,
      sellingPrice: newItem.sellingPrice ?? 0,
      location: newItem.location,
      supplier: newItem.supplier,
      expiryDate,
      status: determineStatus(quantity, minStock, expiryDate),
      lastUpdated: now,
    };
    if (editingItemId) {
      setInventoryItems(items => items.map(item =>
        item.id === editingItemId ? { ...item, ...itemDetails } : item
      ));
      setCurrentPage(1);
    } else {
      const item: InventoryItem = {
        id: Date.now().toString(),
        ...itemDetails,
        createdAt: now,
      };
      setInventoryItems(items => [item, ...items]);
      setCurrentPage(1);
    }
    setIsAddModalOpen(false);
    setEditingItemId(null);
    setNewItem({ name: '', category: 'Medications', description: '', sku: '', quantity: 0, unit: 'Units', minStock: 10, maxStock: 50, costPrice: 0, sellingPrice: 0, location: '', supplier: '', expiryDate: '', status: 'In Stock' });
  };

  const handleEditItem = (item: InventoryItem) => {
    setEditingItemId(item.id);
    setNewItem({ ...item, expiryDate: item.expiryDate || '' });
    setIsAddModalOpen(true);
  };

  const confirmDeleteItem = () => {
    if (!itemToDelete) return;
    setInventoryItems(items => items.filter(item => item.id !== itemToDelete.id));
    setItemToDelete(null);
    setCurrentPage(1);
  };

  const kpis = [
    { label: 'Total Items', value: totalItems, icon: Layers, tint: 'bg-indigo-50 text-indigo-600 ring-indigo-600/10' },
    { label: 'Total Value', value: formatCurrency(totalValue), icon: Wallet, tint: 'bg-sky-50 text-sky-600 ring-sky-600/10' },
    { label: 'Low Stock', value: lowStockItems, icon: TrendingDown, tint: 'bg-amber-50 text-amber-600 ring-amber-600/10' },
    { label: 'Critical', value: outOfStockItems + expiredItems, icon: AlertCircle, tint: 'bg-rose-50 text-rose-600 ring-rose-600/10' },
  ];

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between mb-6 gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-slate-900">Inventory Management</h1>
          <p className="text-slate-500 text-sm mt-1">Track and manage all medical supplies, medications, and equipment</p>
        </div>
        <button onClick={() => {
          setEditingItemId(null);
          setNewItem({ name: '', category: 'Medications', description: '', sku: '', quantity: 0, unit: 'Units', minStock: 10, maxStock: 50, costPrice: 0, sellingPrice: 0, location: '', supplier: '', expiryDate: '', status: 'In Stock' });
          setIsAddModalOpen(true);
        }}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2">
          <Plus size={18} /> Add Item
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {kpis.map(kpi => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200/70 shadow-sm">
              <div className="flex items-center gap-3">
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 ${kpi.tint}`}>
                  <Icon size={18} />
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{kpi.label}</p>
                  <p className="text-xl font-semibold text-slate-900">{kpi.value}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
          <input type="text" placeholder="Search by name, SKU, category, or supplier..." value={searchTerm}
            onChange={e => { setSearchTerm(e.target.value); setCurrentPage(1); }}
            className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm text-slate-700 placeholder:text-slate-400 shadow-sm transition focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10" />
        </div>
        <button onClick={() => setIsFilterModalOpen(!isFilterModalOpen)}
          className="sm:hidden inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50">
          <Filter size={17} /> Filters
        </button>
        <div className="hidden sm:flex gap-3">
          <select value={categoryFilter} onChange={e => handleFilterChange('category', e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 shadow-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10">
            {categories.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={statusFilter} onChange={e => handleFilterChange('status', e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 shadow-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10">
            {statuses.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          {(categoryFilter !== 'All' || statusFilter !== 'All') && (
            <button onClick={() => { setCategoryFilter('All'); setStatusFilter('All'); setCurrentPage(1); }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm font-medium text-rose-600 hover:bg-rose-100">
              <X size={15} /> Clear
            </button>
          )}
        </div>
      </div>

      {/* Mobile Filter Modal */}
      {isFilterModalOpen && (
        <div className="sm:hidden fixed inset-0 z-50 flex items-end justify-center bg-slate-900/30 p-4 backdrop-blur-sm">
          <div className="w-full rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-slate-900">Filters</h3>
              <button onClick={() => setIsFilterModalOpen(false)} className="rounded-lg p-2 hover:bg-slate-100"><X size={18} /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Category</label>
                <select value={categoryFilter} onChange={e => handleFilterChange('category', e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10">
                  {categories.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Status</label>
                <select value={statusFilter} onChange={e => handleFilterChange('status', e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10">
                  {statuses.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
              <button onClick={() => setIsFilterModalOpen(false)}
                className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">Apply Filters</button>
            </div>
          </div>
        </div>
      )}

      {/* Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {paginatedItems.map(item => {
          const stockHealth = getStockHealth(item);
          return (
            <div key={item.id} className="group rounded-2xl bg-white p-4 ring-1 ring-slate-200/70 shadow-sm transition hover:shadow-md hover:ring-slate-300">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-600/10">
                    <Box size={18} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-slate-900">{item.name}</h3>
                    <p className="font-mono text-xs text-slate-400">{item.sku}</p>
                  </div>
                </div>
                <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${getStatusStyle(item.status)}`}>
                  {getStatusIcon(item.status)}{item.status}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-4 gap-2 text-sm">
                {[
                  { k: 'Qty', v: `${item.quantity} ${item.unit}` },
                  { k: 'Cost', v: formatCurrency(item.costPrice) },
                  { k: 'Sell', v: formatCurrency(item.sellingPrice) },
                  { k: 'Min', v: item.minStock },
                ].map(cell => (
                  <div key={cell.k}>
                    <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">{cell.k}</p>
                    <p className="font-medium text-slate-800">{cell.v}</p>
                  </div>
                ))}
              </div>

              <div className="mt-3">
                <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Stock Level</span><span className="font-medium text-slate-600">{stockHealth}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full transition-all ${stockHealth >= 70 ? 'bg-emerald-500' : stockHealth >= 30 ? 'bg-amber-500' : 'bg-rose-500'}`}
                    style={{ width: `${stockHealth}%` }} />
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="flex items-center gap-1 text-[11px] text-slate-400">
                  <Calendar size={12} />{new Date(item.lastUpdated).toLocaleDateString()}
                </span>
                <div className="flex items-center gap-1">
                  <button onClick={() => setSelectedItem(item)}
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" title="View"><Eye size={15} /></button>
                  <button onClick={() => handleEditItem(item)} aria-label={`Edit ${item.name}`}
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600" title="Edit"><Edit size={15} /></button>
                  <button onClick={() => setItemToDelete(item)} aria-label={`Delete ${item.name}`}
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600" title="Delete"><Trash2 size={15} /></button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {filteredItems.length === 0 && (
        <div className="py-16 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400"><Package size={26} /></div>
          <p className="font-medium text-slate-700">No items found</p>
          <p className="text-sm text-slate-500">Try adjusting your search or filters</p>
        </div>
      )}

      {/* Pagination */}
      {filteredItems.length > itemsPerPage && (
        <div className="mt-6 flex flex-col items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 ring-1 ring-slate-200/70 sm:flex-row">
          <p className="text-sm text-slate-500">
            Showing <span className="font-medium text-slate-700">{startIndex + 1}–{Math.min(startIndex + itemsPerPage, filteredItems.length)}</span> of <span className="font-medium text-slate-700">{filteredItems.length}</span>
          </p>
          <div className="flex gap-1.5">
            <button onClick={() => setCurrentPage(Math.max(1, currentPage - 1))} disabled={currentPage === 1}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft size={16} /></button>
            {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
              let pageNum = i + 1;
              if (totalPages > 5) {
                if (currentPage > 3 && currentPage < totalPages - 1) pageNum = currentPage - 2 + i;
                else if (currentPage >= totalPages - 1) pageNum = totalPages - 4 + i;
              }
              return (
                <button key={pageNum} onClick={() => setCurrentPage(pageNum)}
                  className={`min-w-[34px] rounded-lg px-3 py-1.5 text-sm font-medium transition ${currentPage === pageNum ? 'bg-indigo-600 text-white shadow-sm' : 'border border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                  {pageNum}
                </button>
              );
            })}
            <button onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))} disabled={currentPage === totalPages}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"><ChevronRight size={16} /></button>
          </div>
        </div>
      )}

      {/* Add Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white/95 px-6 py-4 backdrop-blur">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingItemId ? 'Edit Inventory Item' : 'Add New Inventory Item'}
              </h2>
              <button onClick={() => { setIsAddModalOpen(false); setEditingItemId(null); }} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"><X size={18} /></button>
            </div>
            <div className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Item Name <span className="text-rose-500">*</span></label>
                  <input type="text" value={newItem.name || ''} onChange={e => setNewItem({ ...newItem, name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10" placeholder="Enter item name" />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Category <span className="text-rose-500">*</span></label>
                  <select value={newItem.category || 'Medications'} onChange={e => setNewItem({ ...newItem, category: e.target.value, sku: generateSKU(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10">
                    <option>Medications</option><option>Medical Supplies</option><option>Equipment</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Description</label>
                <textarea value={newItem.description || ''} onChange={e => setNewItem({ ...newItem, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10" rows={2} placeholder="Enter item description" />
              </div>
              <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                {[
                  {
                    label: 'Quantity *',
                    value: newItem.quantity ?? '',
                    numeric: true,
                    onChange: (value: string) => setNewItem(current => ({ ...current, quantity: Number(value) || 0 })),
                  },
                  {
                    label: 'Unit',
                    value: newItem.unit || 'Units',
                    numeric: false,
                    onChange: (value: string) => setNewItem(current => ({ ...current, unit: value })),
                  },
                  {
                    label: 'Min Stock',
                    value: newItem.minStock ?? '',
                    numeric: true,
                    onChange: (value: string) => setNewItem(current => ({ ...current, minStock: Number(value) || 0 })),
                  },
                  {
                    label: 'Max Stock',
                    value: newItem.maxStock ?? '',
                    numeric: true,
                    onChange: (value: string) => setNewItem(current => ({ ...current, maxStock: Number(value) || 0 })),
                  },
                ].map(f => (
                  <div key={f.label}>
                    <label className="mb-1 block text-sm font-medium text-slate-700">{f.label}</label>
                    <input type={f.numeric ? 'number' : 'text'} value={f.value}
                      onChange={e => f.onChange(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10" min={f.numeric ? 0 : undefined} />
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Cost Price (₹)</label>
                  <input type="number" value={newItem.costPrice === 0 ? '' : newItem.costPrice} onChange={e => setNewItem({ ...newItem, costPrice: Number(e.target.value) || 0 })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10" min={0} step={0.01} />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Selling Price (₹)</label>
                  <input type="number" value={newItem.sellingPrice === 0 ? '' : newItem.sellingPrice} onChange={e => setNewItem({ ...newItem, sellingPrice: Number(e.target.value) || 0 })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10" min={0} step={0.01} />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Location <span className="text-rose-500">*</span></label>
                  <input type="text" value={newItem.location || ''} onChange={e => setNewItem({ ...newItem, location: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10" placeholder="e.g., Pharmacy Aisle 3" />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Supplier <span className="text-rose-500">*</span></label>
                  <input type="text" value={newItem.supplier || ''} onChange={e => setNewItem({ ...newItem, supplier: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10" placeholder="Enter supplier name" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Expiry Date (optional)</label>
                <input type="date" value={newItem.expiryDate || ''} onChange={e => setNewItem({ ...newItem, expiryDate: e.target.value, status: determineStatus(newItem.quantity || 0, newItem.minStock || 10, e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10" />
              </div>
              <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                <span className="font-medium text-slate-700">{editingItemId ? 'Item SKU:' : 'Auto-generated SKU:'}</span>{' '}
                {newItem.sku || generateSKU(newItem.category || 'Medications')}
              </div>
            </div>
            <div className="sticky bottom-0 flex gap-3 border-t border-slate-100 bg-white/95 px-6 py-4 backdrop-blur">
              <button onClick={() => { setIsAddModalOpen(false); setEditingItemId(null); }}
                className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50">Cancel</button>
              <button onClick={handleSaveItem}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700">
                {editingItemId ? <CheckCircle size={17} /> : <Plus size={17} />}
                {editingItemId ? 'Save Changes' : 'Add Item'}
              </button>
            </div>
          </div>
        </div>
      )}

      {itemToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-sm"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setItemToDelete(null);
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-inventory-item-title"
            aria-describedby="delete-inventory-item-description"
            className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="p-6">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600 ring-1 ring-rose-600/10">
                <Trash2 size={18} />
              </div>
              <h2 id="delete-inventory-item-title" className="text-lg font-semibold text-slate-900">
                Delete inventory item?
              </h2>
              <p id="delete-inventory-item-description" className="mt-1.5 text-sm text-slate-600">
                Are you sure you want to delete{' '}
                <span className="font-semibold text-slate-900">{itemToDelete.name}</span>? This action cannot be undone.
              </p>
            </div>
            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setItemToDelete(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteItem}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700"
              >
                Delete item
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white/95 px-6 py-4 backdrop-blur">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-600/10"><Box size={22} /></div>
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">{selectedItem.name}</h2>
                  <p className="font-mono text-xs text-slate-400">{selectedItem.sku}</p>
                </div>
              </div>
              <button onClick={() => setSelectedItem(null)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"><X size={18} /></button>
            </div>
            <div className="grid grid-cols-1 gap-3 p-6 sm:grid-cols-2">
              {[
                { label: 'Category', value: selectedItem.category },
                { label: 'Status', value: <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${getStatusStyle(selectedItem.status)}`}>{getStatusIcon(selectedItem.status)}{selectedItem.status}</span> },
                { label: 'Quantity', value: `${selectedItem.quantity} ${selectedItem.unit}` },
                { label: 'Location', value: selectedItem.location },
                { label: 'Cost Price', value: formatCurrency(selectedItem.costPrice) },
                { label: 'Selling Price', value: formatCurrency(selectedItem.sellingPrice) },
                { label: 'Supplier', value: selectedItem.supplier, full: true },
                ...(selectedItem.expiryDate ? [{ label: 'Expiry Date', value: selectedItem.expiryDate, full: true }] : []),
                { label: 'Description', value: selectedItem.description, full: true },
              ].map((f, i) => (
                <div key={i} className={`rounded-xl bg-slate-50 p-3 ${f.full ? 'sm:col-span-2' : ''}`}>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">{f.label}</p>
                  <p className="mt-0.5 text-sm font-medium text-slate-800">{f.value}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}