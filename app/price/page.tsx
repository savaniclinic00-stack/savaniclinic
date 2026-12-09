'use client';

import { useState } from 'react';
import {
  IndianRupee, Stethoscope, Heart, Baby, Activity, Smile, Ear, Sparkles, Venus,
  TrendingUp, Check, X, Plus, Trash2, Pencil,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface Service {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  icon: LucideIcon;
}

const initialServices: Service[] = [
  { id: '1', name: 'General Medicine Consultation', description: 'Standard consultation with a general physician', price: 150, category: 'General Medicine', icon: Stethoscope },
  { id: '2', name: 'Dental Checkup & Cleaning', description: 'Routine oral exam, cleaning, and cavity check', price: 120, category: 'Dental Care', icon: Smile },
  { id: '3', name: 'Pediatric Visit', description: "Children's health examination and consultation", price: 180, category: 'Pediatrics', icon: Baby },
  { id: '4', name: 'Cardiology Checkup', description: 'Comprehensive heart health evaluation', price: 350, category: 'Cardiology', icon: Heart },
  { id: '5', name: 'Orthopedic Consultation', description: 'Musculoskeletal system evaluation', price: 300, category: 'Orthopedics', icon: Activity },
  { id: '6', name: 'Gynecology Consultation', description: "Women's health exam and consultation", price: 220, category: 'Gynecology', icon: Venus },
  { id: '7', name: 'ENT Consultation', description: 'Ear, nose, and throat evaluation', price: 200, category: 'ENT', icon: Ear },
  { id: '8', name: 'Dermatology Consultation', description: 'Skin, hair, and nail health assessment', price: 250, category: 'Dermatology', icon: Sparkles },
];

const categories = ['All', 'General Medicine', 'Dental Care', 'Pediatrics', 'Cardiology', 'Orthopedics', 'Gynecology', 'ENT', 'Dermatology'];

const iconMap: Record<string, LucideIcon> = {
  'General Medicine': Stethoscope, 'Dental Care': Smile, Pediatrics: Baby, Cardiology: Heart,
  Orthopedics: Activity, Gynecology: Venus, ENT: Ear, Dermatology: Sparkles,
};

export default function PricingPage() {
  const [activeCategory, setActiveCategory] = useState('All');
  const [services, setServices] = useState<Service[]>(initialServices);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [serviceToDelete, setServiceToDelete] = useState<Service | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newService, setNewService] = useState<Partial<Service>>({ name: '', description: '', price: 0, category: categories[1], icon: Stethoscope });

  const filteredServices = activeCategory === 'All' ? services : services.filter(s => s.category === activeCategory);

  const handleEditClick = (s: Service) => { setEditingId(s.id); setEditPrice(s.price.toString()); };
  const handleSavePrice = (id: string) => {
    const p = parseFloat(editPrice);
    if (!isNaN(p) && p >= 0) { setServices(services.map(s => s.id === id ? { ...s, price: p } : s)); setEditingId(null); setEditPrice(''); }
    else alert('Please enter a valid price (positive number)');
  };
  const handleCancelEdit = () => { setEditingId(null); setEditPrice(''); };
  const handleKeyDown = (e: React.KeyboardEvent, id: string) => {
    if (e.key === 'Enter') handleSavePrice(id); else if (e.key === 'Escape') handleCancelEdit();
  };
  const handleDeleteClick = (s: Service) => { setServiceToDelete(s); setShowDeleteModal(true); };
  const confirmDelete = () => {
    if (serviceToDelete) { setServices(services.filter(s => s.id !== serviceToDelete.id)); setShowDeleteModal(false); setServiceToDelete(null); }
  };
  const handleAddService = () => {
    if (newService.name && newService.description && newService.price && newService.category) {
      setServices([...services, { id: Date.now().toString(), name: newService.name, description: newService.description, price: newService.price, category: newService.category, icon: iconMap[newService.category] || Stethoscope }]);
      setShowAddModal(false);
      setNewService({ name: '', description: '', price: 0, category: categories[1], icon: Stethoscope });
    } else alert('Please fill in all required fields');
  };

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-slate-900">Pricing</h1>
          <p className="mt-1 text-sm text-slate-500">Service prices by department — matches the options patients see when booking on WhatsApp</p>
        </div>
        <button onClick={() => setShowAddModal(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2">
          <Plus size={18} /> Add Pricing
        </button>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        {categories.map(c => (
          <button key={c} onClick={() => setActiveCategory(c)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${c === activeCategory
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}>
            {c}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {filteredServices.map(service => {
          const Icon = service.icon;
          const isEditing = editingId === service.id;
          return (
            <div key={service.id} className="flex flex-col rounded-2xl bg-white p-5 ring-1 ring-slate-200/70 shadow-sm transition hover:shadow-md">
              <div className="mb-4 flex items-start justify-between">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-600/10">
                  <Icon size={20} />
                </div>
                <span className="rounded-lg bg-sky-50 px-2 py-1 text-xs font-medium text-sky-700 ring-1 ring-sky-600/10">{service.category}</span>
              </div>
              <h3 className="text-base font-semibold text-slate-900">{service.name}</h3>
              <p className="mb-4 flex-1 text-sm text-slate-500">{service.description}</p>
              <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Starting at</p>
                  {isEditing ? (
                    <div className="mt-1 flex items-center gap-1">
                      <span className="text-sm text-slate-500">₹</span>
                      <input type="number" value={editPrice} onChange={e => setEditPrice(e.target.value)}
                        onKeyDown={e => handleKeyDown(e, service.id)}
                        className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xl font-semibold text-slate-900 focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10" min={0} step={0.01} autoFocus />
                    </div>
                  ) : (
                    <p className="text-2xl font-semibold tracking-tight text-slate-900">₹{service.price}</p>
                  )}
                </div>
                {isEditing ? (
                  <div className="flex gap-2">
                    <button onClick={() => handleSavePrice(service.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700">
                      <Check size={15} /> Save
                    </button>
                    <button onClick={handleCancelEdit}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-200">
                      <X size={15} /> Cancel
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <button onClick={() => handleEditClick(service)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-2 text-sm font-medium text-indigo-700 ring-1 ring-indigo-600/10 transition hover:bg-indigo-100">
                      <Pencil size={14} /> Change Pricing
                    </button>
                    <button onClick={() => handleDeleteClick(service)} title="Delete service"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-rose-50 text-rose-600 ring-1 ring-rose-600/10 transition hover:bg-rose-100">
                      <Trash2 size={16} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {filteredServices.length === 0 && (
          <div className="col-span-full py-12 text-center text-slate-500">No services listed under {activeCategory}.</div>
        )}
      </div>

      {/* Info banner */}
      <div className="mt-8 flex items-start gap-4 rounded-2xl bg-gradient-to-br from-indigo-50 to-sky-50 p-6 ring-1 ring-indigo-600/10">
        <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-sm ring-1 ring-indigo-600/10">
          <IndianRupee size={20} />
        </div>
        <div>
          <h3 className="text-base font-semibold text-slate-900">Insurance Information</h3>
          <p className="mt-1 text-sm text-slate-600">
            We accept most major health insurance plans. Patients confirm whether they have insurance during WhatsApp booking — if you need help verifying coverage, contact the billing department at (555) 123-4567.
          </p>
        </div>
      </div>

      {/* Delete modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="p-6">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600 ring-1 ring-rose-600/10">
                <Trash2 size={18} />
              </div>
              <h3 className="text-lg font-semibold text-slate-900">Delete service?</h3>
              <p className="mt-1.5 text-sm text-slate-600">
                Are you sure you want to delete <span className="font-semibold text-slate-900">{serviceToDelete?.name}</span>? This action cannot be undone.
              </p>
            </div>
            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4 sm:flex-row sm:justify-end">
              <button onClick={() => setShowDeleteModal(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">Cancel</button>
              <button onClick={confirmDelete}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700">Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* Add service modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h3 className="text-lg font-semibold text-slate-900">Add New Service</h3>
              <button onClick={() => setShowAddModal(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"><X size={18} /></button>
            </div>
            <div className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Service Name *</label>
                <input type="text" value={newService.name || ''} onChange={e => setNewService({ ...newService, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10" placeholder="e.g., General Medicine Consultation" />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Description *</label>
                <textarea value={newService.description || ''} onChange={e => setNewService({ ...newService, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10" rows={3} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Price (₹) *</label>
                <input type="number" value={newService.price || ''} onChange={e => setNewService({ ...newService, price: parseFloat(e.target.value) || 0 })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10" min={0} step={0.01} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Category *</label>
                <select value={newService.category} onChange={e => setNewService({ ...newService, category: e.target.value, icon: iconMap[e.target.value] || Stethoscope })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10">
                  {categories.filter(c => c !== 'All').map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <p className="text-xs text-slate-500">* Required fields. Icon is auto-assigned by category.</p>
            </div>
            <div className="flex gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4">
              <button onClick={() => setShowAddModal(false)}
                className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">Cancel</button>
              <button onClick={handleAddService}
                className="flex-1 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">Add Service</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}