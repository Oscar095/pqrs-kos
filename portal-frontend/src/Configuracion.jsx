import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { Plus, Pencil, Trash2, X, Save, ChevronDown, ChevronRight, Tag, Layers, List, Building2, ShieldAlert, UserCheck, Package, PenTool, Upload, Loader2, ShieldCheck } from 'lucide-react';

const API = '/api';

const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

// ── Generic CRUD Table ────────────────────────────────────────────────────────
const CrudTable = ({ title, icon: Icon, columns, rows, onAdd, onEdit, onDelete, loading, isAdmin }) => (
    <div className="glass-card border border-white/10 rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-white/5 flex items-center justify-between">
            <h3 className="font-bold text-white flex items-center gap-2">
                <Icon className="w-4 h-4 text-primary" /> {title}
                <span className="ml-2 px-2 py-0.5 rounded-full bg-white/5 text-textDim text-xs">{rows.length}</span>
            </h3>
            <button onClick={onAdd}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-primary/20 hover:bg-primary/30 text-primary rounded-xl text-sm font-semibold border border-primary/20 transition-colors">
                <Plus className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Agregar</span>
            </button>
        </div>
        <div>
            {loading ? (
                <div className="p-8 text-center text-textDim text-sm">Cargando...</div>
            ) : rows.length === 0 ? (
                <div className="p-8 text-center text-textDim text-sm italic">Sin registros. Agrega el primero.</div>
            ) : (
                <>
                    {/* Mobile card view */}
                    <div className="sm:hidden divide-y divide-white/[0.04]">
                        {rows.map(row => (
                            <div key={row.Id} className="px-3 py-3">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex-1 min-w-0">
                                        {columns.map((c, idx) => (
                                            <div key={c.key} className={idx === 0 ? 'mb-1' : 'mb-0.5'}>
                                                {c.render ? c.render(row) : (
                                                    idx === 0
                                                        ? <p className="text-sm font-semibold text-white truncate">{row[c.key] ?? '—'}</p>
                                                        : (row[c.key] ? (
                                                            <p className="text-xs text-textDim truncate">
                                                                <span className="text-textDim/60">{c.label}: </span>{row[c.key]}
                                                            </p>
                                                        ) : null)
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                    <div className="flex items-center gap-0.5 flex-shrink-0">
                                        <button onClick={() => onEdit(row)}
                                            className="p-2 text-textDim hover:text-primary hover:bg-primary/10 rounded-lg transition-colors" title="Editar">
                                            <Pencil className="w-4.5 h-4.5" />
                                        </button>
                                        {isAdmin && (
                                            <button onClick={() => onDelete(row)}
                                                className="p-2 text-textDim hover:text-red-400 hover:bg-slaDanger/10 rounded-lg transition-colors" title="Eliminar">
                                                <Trash2 className="w-4.5 h-4.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                    {/* Desktop table view */}
                    <div className="hidden sm:block overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-white/5">
                                    {columns.map(c => (
                                        <th key={c.key} className="px-5 py-3 text-left text-[11px] font-bold text-textDim uppercase tracking-widest">{c.label}</th>
                                    ))}
                                    <th className="px-5 py-3 text-right text-[11px] font-bold text-textDim uppercase tracking-widest">Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map(row => (
                                    <tr key={row.Id} className="border-b border-white/5 hover:bg-white/3 transition-colors">
                                        {columns.map(c => (
                                            <td key={c.key} className="px-5 py-3 text-textMuted">
                                                {c.render ? c.render(row) : (row[c.key] ?? '—')}
                                            </td>
                                        ))}
                                        <td className="px-5 py-3 text-right">
                                            <div className="flex items-center justify-end gap-2">
                                                <button onClick={() => onEdit(row)}
                                                    className="p-1.5 text-textDim hover:text-primary hover:bg-primary/10 rounded-lg transition-colors" title="Editar">
                                                    <Pencil className="w-3.5 h-3.5" />
                                                </button>
                                                {isAdmin && (
                                                    <button onClick={() => onDelete(row)}
                                                        className="p-1.5 text-textDim hover:text-red-400 hover:bg-slaDanger/10 rounded-lg transition-colors" title="Eliminar">
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
        </div>
    </div>
);

// ── Modal Form ────────────────────────────────────────────────────────────────
const Modal = ({ title, fields, values, onChange, onSave, onClose, saving }) => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-0 sm:p-4">
        <div className="modal-sheet glass-card border border-white/10 rounded-none sm:rounded-[20px] w-full max-w-md h-[100dvh] sm:h-auto sm:max-h-[90vh] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/5 flex-shrink-0">
                <h3 className="font-bold text-white text-lg">{title}</h3>
                <button onClick={onClose} className="p-1.5 text-textDim hover:text-red-400 hover:bg-slaDanger/10 rounded-xl transition-colors">
                    <X className="w-5 h-5" />
                </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {fields.map(f => (
                    <div key={f.key}>
                        <label className="block text-sm font-semibold text-textMuted mb-1.5">{f.label}{f.required && <span className="text-red-400 ml-1">*</span>}</label>
                        {f.type === 'select' ? (
                            <select value={values[f.key] ?? ''} onChange={e => onChange(f.key, e.target.value)}
                                className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-sm"
                                style={{ background: '#1e2d3d' }}>
                                <option value="" style={{ background: '#1e2d3d' }}>— Seleccionar —</option>
                                {f.options.map(o => (
                                    <option key={o.value} value={o.value} style={{ background: '#1e2d3d' }}>{o.label}</option>
                                ))}
                            </select>
                        ) : f.type === 'textarea' ? (
                            <textarea value={values[f.key] ?? ''} onChange={e => onChange(f.key, e.target.value)}
                                rows={3} placeholder={f.placeholder}
                                className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-sm placeholder:text-textDim resize-none" />
                        ) : (
                            <input type="text" value={values[f.key] ?? ''} onChange={e => onChange(f.key, e.target.value)}
                                placeholder={f.placeholder}
                                className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white text-sm placeholder:text-textDim" />
                        )}
                    </div>
                ))}
            </div>
            <div className="flex gap-3 px-6 py-4 border-t border-white/5 flex-shrink-0">
                <button onClick={onClose} className="flex-1 px-4 py-2.5 bg-white/5 hover:bg-white/10 text-textMuted rounded-xl text-sm font-semibold transition-colors">
                    Cancelar
                </button>
                <button onClick={onSave} disabled={saving}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-primary to-primary-dark text-white rounded-xl text-sm font-bold disabled:opacity-50 transition-opacity">
                    <Save className="w-4 h-4" /> {saving ? 'Guardando...' : 'Guardar'}
                </button>
            </div>
        </div>
    </div>
);

// ── SECCIÓN: Tipos de Solicitud ───────────────────────────────────────────────
const TiposSolicitud = ({ isAdmin }) => {
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modal, setModal] = useState(null);
    const [form, setForm] = useState({});
    const [saving, setSaving] = useState(false);

    const load = async () => {
        setLoading(true);
        try {
            const res = await axios.get(`${API}/configuracion/tipos`, { headers: authHeaders() });
            setRows(res.data);
        } finally { setLoading(false); }
    };

    useEffect(() => { load(); }, []);

    const openAdd = () => { setForm({ Nombre: '', Descripcion: '' }); setModal('add'); };
    const openEdit = (row) => { setForm({ Nombre: row.Nombre, Descripcion: row.Descripcion || '' }); setModal(row.Id); };

    const save = async () => {
        setSaving(true);
        try {
            if (modal === 'add') {
                await axios.post(`${API}/configuracion/tipos`, form, { headers: authHeaders() });
            } else {
                await axios.put(`${API}/configuracion/tipos/${modal}`, form, { headers: authHeaders() });
            }
            setModal(null);
            load();
        } catch (e) { alert(e.response?.data?.message || 'Error al guardar'); }
        finally { setSaving(false); }
    };

    const remove = async (row) => {
        if (!confirm(`¿Eliminar "${row.Nombre}"?`)) return;
        try {
            await axios.delete(`${API}/configuracion/tipos/${row.Id}`, { headers: authHeaders() });
            load();
        } catch (e) { alert(e.response?.data?.message || 'Error al eliminar'); }
    };

    const fields = [
        { key: 'Nombre', label: 'Nombre', required: true, placeholder: 'Ej: Petición' },
        { key: 'Descripcion', label: 'Descripción', type: 'textarea', placeholder: 'Descripción opcional' },
    ];

    return (
        <>
            <CrudTable title="Tipos de Solicitud" icon={Tag}
                columns={[
                    { key: 'Nombre', label: 'Nombre' },
                    { key: 'Descripcion', label: 'Descripción' },
                ]}
                rows={rows} loading={loading} onAdd={openAdd} onEdit={openEdit} onDelete={remove} isAdmin={isAdmin}
            />
            {modal !== null && (
                <Modal title={modal === 'add' ? 'Nuevo Tipo de Solicitud' : 'Editar Tipo de Solicitud'}
                    fields={fields} values={form}
                    onChange={(k, v) => setForm(p => ({ ...p, [k]: v }))}
                    onSave={save} onClose={() => setModal(null)} saving={saving} />
            )}
        </>
    );
};

// ── SECCIÓN: Motivos Maestros + Detalle ───────────────────────────────────────
const Motivos = ({ isAdmin }) => {
    const [maestros, setMaestros] = useState([]);
    const [detalles, setDetalles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modal, setModal] = useState(null); // 'add' | id
    const [modalType, setModalType] = useState(null); // 'maestro' | 'detalle'
    const [form, setForm] = useState({});
    const [saving, setSaving] = useState(false);
    const [expanded, setExpanded] = useState({});

    const load = async () => {
        setLoading(true);
        try {
            const [m, d] = await Promise.all([
                axios.get(`${API}/configuracion/motivos-maestros`, { headers: authHeaders() }),
                axios.get(`${API}/configuracion/motivos-detalle`, { headers: authHeaders() }),
            ]);
            setMaestros(m.data);
            setDetalles(d.data);
        } finally { setLoading(false); }
    };

    useEffect(() => { load(); }, []);

    const saveMaestro = async () => {
        setSaving(true);
        try {
            if (modal === 'add') {
                await axios.post(`${API}/configuracion/motivos-maestros`, form, { headers: authHeaders() });
            } else {
                await axios.put(`${API}/configuracion/motivos-maestros/${modal}`, form, { headers: authHeaders() });
            }
            setModal(null); load();
        } catch (e) { alert(e.response?.data?.message || 'Error'); }
        finally { setSaving(false); }
    };

    const saveDetalle = async () => {
        setSaving(true);
        try {
            if (modal === 'add') {
                await axios.post(`${API}/configuracion/motivos-detalle`, form, { headers: authHeaders() });
            } else {
                await axios.put(`${API}/configuracion/motivos-detalle/${modal}`, form, { headers: authHeaders() });
            }
            setModal(null); load();
        } catch (e) { alert(e.response?.data?.message || 'Error'); }
        finally { setSaving(false); }
    };

    const removeMaestro = async (row) => {
        if (!confirm(`¿Eliminar "${row.Nombre}"?`)) return;
        try {
            await axios.delete(`${API}/configuracion/motivos-maestros/${row.Id}`, { headers: authHeaders() });
            load();
        } catch (e) { alert(e.response?.data?.message || 'Error al eliminar'); }
    };

    const removeDetalle = async (row) => {
        if (!confirm(`¿Eliminar "${row.Nombre}"?`)) return;
        try {
            await axios.delete(`${API}/configuracion/motivos-detalle/${row.Id}`, { headers: authHeaders() });
            load();
        } catch (e) { alert(e.response?.data?.message || 'Error al eliminar'); }
    };

    const maestroOpts = maestros.filter(m => m.IsActive).map(m => ({ value: m.Id, label: m.Nombre }));

    return (
        <div className="space-y-4">
            {/* Maestros */}
            <div className="glass-card border border-white/10 rounded-2xl overflow-hidden">
                <div className="px-4 sm:px-6 py-4 border-b border-white/5 flex items-center justify-between">
                    <h3 className="font-bold text-white flex items-center gap-2">
                        <Layers className="w-4 h-4 text-primary" /> Motivos Maestros
                        <span className="ml-2 px-2 py-0.5 rounded-full bg-white/5 text-textDim text-xs">{maestros.length}</span>
                    </h3>
                    <button onClick={() => { setForm({ Nombre: '' }); setModal('add'); setModalType('maestro'); }}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-primary/20 hover:bg-primary/30 text-primary rounded-xl text-sm font-semibold border border-primary/20 transition-colors">
                        <Plus className="w-3.5 h-3.5" /> Agregar
                    </button>
                </div>
                {loading ? <div className="p-8 text-center text-textDim text-sm">Cargando...</div> : (
                    <div>
                        {maestros.length === 0 ? (
                            <div className="p-8 text-center text-textDim text-sm italic">Sin motivos maestros.</div>
                        ) : maestros.map(m => {
                            const subs = detalles.filter(d => d.MotivoMaestroId === m.Id);
                            const open = expanded[m.Id];
                            return (
                                <div key={m.Id} className="border-b border-white/5">
                                    <div className="flex items-center px-4 sm:px-5 py-3 hover:bg-white/3 transition-colors">
                                        <button onClick={() => setExpanded(p => ({ ...p, [m.Id]: !p[m.Id] }))}
                                            className="mr-2 text-textDim hover:text-primary transition-colors">
                                            {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                                        </button>
                                        <div className="flex-1 min-w-0">
                                            <span className="text-textMuted font-medium text-sm">{m.Nombre}</span>
                                        </div>
                                        <span className="text-textDim text-xs mr-4">{subs.length} detalle{subs.length !== 1 ? 's' : ''}</span>
                                        <div className="flex items-center gap-2">
                                            <button onClick={() => { setForm({ Nombre: m.Nombre }); setModal(m.Id); setModalType('maestro'); }}
                                                className="p-2 sm:p-1.5 text-textDim hover:text-primary hover:bg-primary/10 rounded-lg transition-colors">
                                                <Pencil className="w-4 sm:w-3.5 h-4 sm:h-3.5" />
                                            </button>
                                            {isAdmin && (
                                                <button onClick={() => removeMaestro(m)}
                                                    className="p-2 sm:p-1.5 text-textDim hover:text-red-400 hover:bg-slaDanger/10 rounded-lg transition-colors">
                                                    <Trash2 className="w-4 sm:w-3.5 h-4 sm:h-3.5" />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                    {open && (
                                        <div className="bg-black/10 border-t border-white/5 px-3 sm:px-12 py-2">
                                            <div className="flex items-center justify-between mb-2">
                                                <span className="text-[11px] text-textDim uppercase tracking-widest font-bold">Detalles</span>
                                                <button onClick={() => { setForm({ Nombre: '', MotivoMaestroId: m.Id }); setModal('add'); setModalType('detalle'); }}
                                                    className="flex items-center gap-1 px-2.5 py-1 bg-secondary/10 hover:bg-secondary/20 text-secondary rounded-lg text-xs font-semibold border border-secondary/20 transition-colors">
                                                    <Plus className="w-3 h-3" /> <span className="hidden sm:inline">Agregar detalle</span><span className="sm:hidden">Agregar</span>
                                                </button>
                                            </div>
                                            {subs.length === 0 ? (
                                                <p className="text-xs text-textDim italic py-1">Sin detalles.</p>
                                            ) : (
                                                <div className="divide-y divide-white/[0.04]">
                                                    {subs.map(d => (
                                                        <div key={d.Id} className="flex items-center justify-between py-2 sm:py-1.5">
                                                            <span className="text-xs sm:text-sm text-textMuted truncate mr-2">• {d.Nombre}</span>
                                                            <div className="flex items-center gap-0.5 flex-shrink-0">
                                                                <button onClick={() => { setForm({ Nombre: d.Nombre, MotivoMaestroId: d.MotivoMaestroId }); setModal(d.Id); setModalType('detalle'); }}
                                                                    className="p-2 sm:p-1 text-textDim hover:text-primary hover:bg-primary/10 rounded-lg transition-colors">
                                                                    <Pencil className="w-4 sm:w-3 h-4 sm:h-3" />
                                                                </button>
                                                                {isAdmin && (
                                                                    <button onClick={() => removeDetalle(d)}
                                                                        className="p-2 sm:p-1 text-textDim hover:text-red-400 hover:bg-slaDanger/10 rounded-lg transition-colors">
                                                                        <Trash2 className="w-4 sm:w-3 h-4 sm:h-3" />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Modals */}
            {modal !== null && modalType === 'maestro' && (
                <Modal title={modal === 'add' ? 'Nuevo Motivo Maestro' : 'Editar Motivo Maestro'}
                    fields={[
                        { key: 'Nombre', label: 'Nombre', required: true, placeholder: 'Ej: Defectos' },
                    ]}
                    values={form} onChange={(k, v) => setForm(p => ({ ...p, [k]: v }))}
                    onSave={saveMaestro} onClose={() => setModal(null)} saving={saving} />
            )}
            {modal !== null && modalType === 'detalle' && (
                <Modal title={modal === 'add' ? 'Nuevo Motivo Detalle' : 'Editar Motivo Detalle'}
                    fields={[
                        { key: 'Nombre', label: 'Nombre', required: true, placeholder: 'Ej: Producto defectuoso' },
                        { key: 'MotivoMaestroId', label: 'Motivo Maestro', required: true, type: 'select', options: maestroOpts },
                    ]}
                    values={form} onChange={(k, v) => setForm(p => ({ ...p, [k]: v }))}
                    onSave={saveDetalle} onClose={() => setModal(null)} saving={saving} />
            )}
        </div>
    );
};

// ── SECCIÓN: Áreas ────────────────────────────────────────────────────────────
const Areas = ({ isAdmin }) => {
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modal, setModal] = useState(null);
    const [form, setForm] = useState({});
    const [saving, setSaving] = useState(false);

    const load = async () => {
        setLoading(true);
        try {
            const res = await axios.get(`${API}/configuracion/areas`, { headers: authHeaders() });
            setRows(res.data);
        } finally { setLoading(false); }
    };

    useEffect(() => { load(); }, []);

    const save = async () => {
        setSaving(true);
        try {
            if (modal === 'add') {
                await axios.post(`${API}/configuracion/areas`, form, { headers: authHeaders() });
            } else {
                await axios.put(`${API}/configuracion/areas/${modal}`, form, { headers: authHeaders() });
            }
            setModal(null); load();
        } catch (e) { alert(e.response?.data?.message || 'Error'); }
        finally { setSaving(false); }
    };

    const remove = async (row) => {
        if (!confirm(`¿Eliminar "${row.Nombre}"?`)) return;
        try {
            await axios.delete(`${API}/configuracion/areas/${row.Id}`, { headers: authHeaders() });
            load();
        } catch (e) { alert(e.response?.data?.message || 'Error al eliminar'); }
    };

    return (
        <>
            <CrudTable title="Áreas" icon={Building2}
                columns={[
                    { key: 'Nombre', label: 'Nombre' },
                    { key: 'Descripcion', label: 'Descripción' },
                ]}
                rows={rows} loading={loading}
                onAdd={() => { setForm({ Nombre: '', Descripcion: '' }); setModal('add'); }}
                onEdit={row => { setForm({ Nombre: row.Nombre, Descripcion: row.Descripcion || '' }); setModal(row.Id); }}
                onDelete={remove} isAdmin={isAdmin}
            />
            {modal !== null && (
                <Modal title={modal === 'add' ? 'Nueva Área' : 'Editar Área'}
                    fields={[
                        { key: 'Nombre', label: 'Nombre', required: true, placeholder: 'Ej: Producción' },
                        { key: 'Descripcion', label: 'Descripción', type: 'textarea', placeholder: 'Descripción opcional' },
                    ]}
                    values={form} onChange={(k, v) => setForm(p => ({ ...p, [k]: v }))}
                    onSave={save} onClose={() => setModal(null)} saving={saving} />
            )}
        </>
    );
};

// ── SECCIÓN: Tipos de Defecto ─────────────────────────────────────────────────
const TiposDefecto = ({ isAdmin }) => {
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modal, setModal] = useState(null);
    const [form, setForm] = useState({});
    const [saving, setSaving] = useState(false);

    const load = async () => {
        setLoading(true);
        try {
            const res = await axios.get(`${API}/configuracion/tipos-defecto`, { headers: authHeaders() });
            setRows(res.data);
        } finally { setLoading(false); }
    };

    useEffect(() => { load(); }, []);

    const openAdd = () => { setForm({ Nombre: '', Descripcion: '' }); setModal('add'); };
    const openEdit = (row) => { setForm({ Nombre: row.Nombre, Descripcion: row.Descripcion || '' }); setModal(row.Id); };

    const save = async () => {
        setSaving(true);
        try {
            if (modal === 'add') {
                await axios.post(`${API}/configuracion/tipos-defecto`, form, { headers: authHeaders() });
            } else {
                await axios.put(`${API}/configuracion/tipos-defecto/${modal}`, form, { headers: authHeaders() });
            }
            setModal(null);
            load();
        } catch (e) { alert(e.response?.data?.message || 'Error al guardar'); }
        finally { setSaving(false); }
    };

    const remove = async (row) => {
        if (!confirm(`¿Eliminar "${row.Nombre}"?`)) return;
        try {
            await axios.delete(`${API}/configuracion/tipos-defecto/${row.Id}`, { headers: authHeaders() });
            load();
        } catch (e) { alert(e.response?.data?.message || 'Error al eliminar'); }
    };

    const fields = [
        { key: 'Nombre', label: 'Nombre', required: true, placeholder: 'Ej: Grieta superficial' },
        { key: 'Descripcion', label: 'Descripción', type: 'textarea', placeholder: 'Descripción opcional' },
    ];

    return (
        <>
            <CrudTable title="Tipos de Defecto" icon={ShieldAlert}
                columns={[
                    { key: 'Nombre', label: 'Nombre' },
                    { key: 'Descripcion', label: 'Descripción' },
                ]}
                rows={rows} loading={loading} onAdd={openAdd} onEdit={openEdit} onDelete={remove} isAdmin={isAdmin}
            />
            {modal !== null && (
                <Modal title={modal === 'add' ? 'Nuevo Tipo de Defecto' : 'Editar Tipo de Defecto'}
                    fields={fields} values={form}
                    onChange={(k, v) => setForm(p => ({ ...p, [k]: v }))}
                    onSave={save} onClose={() => setModal(null)} saving={saving} />
            )}
        </>
    );
};

// ── SECCIÓN: Aprobadores ─────────────────────────────────────────────────────
const Aprobadores = ({ isAdmin }) => {
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modal, setModal] = useState(null);
    const [form, setForm] = useState({});
    const [saving, setSaving] = useState(false);

    const load = async () => {
        setLoading(true);
        try {
            const res = await axios.get(`${API}/configuracion/aprobadores`, { headers: authHeaders() });
            setRows(res.data);
        } finally { setLoading(false); }
    };

    useEffect(() => { load(); }, []);

    const openAdd = () => { setForm({ Nombre: '', Cargo: '' }); setModal('add'); };
    const openEdit = (row) => { setForm({ Nombre: row.Nombre, Cargo: row.Cargo || '' }); setModal(row.Id); };

    const save = async () => {
        setSaving(true);
        try {
            if (modal === 'add') {
                await axios.post(`${API}/configuracion/aprobadores`, form, { headers: authHeaders() });
            } else {
                await axios.put(`${API}/configuracion/aprobadores/${modal}`, form, { headers: authHeaders() });
            }
            setModal(null);
            load();
        } catch (e) { alert(e.response?.data?.message || 'Error al guardar'); }
        finally { setSaving(false); }
    };

    const remove = async (row) => {
        if (!confirm(`¿Eliminar "${row.Nombre}"?`)) return;
        try {
            await axios.delete(`${API}/configuracion/aprobadores/${row.Id}`, { headers: authHeaders() });
            load();
        } catch (e) { alert(e.response?.data?.message || 'Error al eliminar'); }
    };

    const fields = [
        { key: 'Nombre', label: 'Nombre', required: true, placeholder: 'Ej: Juan Pérez' },
        { key: 'Cargo', label: 'Cargo', placeholder: 'Ej: Jefe de Calidad' },
    ];

    return (
        <>
            <CrudTable title="Aprobadores" icon={UserCheck}
                columns={[
                    { key: 'Nombre', label: 'Nombre' },
                    { key: 'Cargo', label: 'Cargo' },
                ]}
                rows={rows} loading={loading} onAdd={openAdd} onEdit={openEdit} onDelete={remove} isAdmin={isAdmin}
            />
            {modal !== null && (
                <Modal title={modal === 'add' ? 'Nuevo Aprobador' : 'Editar Aprobador'}
                    fields={fields} values={form}
                    onChange={(k, v) => setForm(p => ({ ...p, [k]: v }))}
                    onSave={save} onClose={() => setModal(null)} saving={saving} />
            )}
        </>
    );
};

// ── SECCIÓN: Referencias (Ítems) ─────────────────────────────────────────────
const Referencias = ({ isAdmin }) => {
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modal, setModal] = useState(null);
    const [form, setForm] = useState({});
    const [saving, setSaving] = useState(false);

    const load = async () => {
        setLoading(true);
        try {
            const res = await axios.get(`${API}/configuracion/referencias`, { headers: authHeaders() });
            setRows(res.data);
        } finally { setLoading(false); }
    };

    useEffect(() => { load(); }, []);

    const openAdd = () => { setForm({ Nombre: '', Descripcion: '' }); setModal('add'); };
    const openEdit = (row) => { setForm({ Nombre: row.Nombre, Descripcion: row.Descripcion || '' }); setModal(row.Id); };

    const save = async () => {
        setSaving(true);
        try {
            if (modal === 'add') {
                await axios.post(`${API}/configuracion/referencias`, form, { headers: authHeaders() });
            } else {
                await axios.put(`${API}/configuracion/referencias/${modal}`, form, { headers: authHeaders() });
            }
            setModal(null);
            load();
        } catch (e) { alert(e.response?.data?.message || 'Error al guardar'); }
        finally { setSaving(false); }
    };

    const remove = async (row) => {
        if (!confirm(`¿Eliminar "${row.Nombre}"?`)) return;
        try {
            await axios.delete(`${API}/configuracion/referencias/${row.Id}`, { headers: authHeaders() });
            load();
        } catch (e) { alert(e.response?.data?.message || 'Error al eliminar'); }
    };

    const fields = [
        { key: 'Nombre', label: 'Nombre', required: true, placeholder: 'Ej: Botella 500ml' },
        { key: 'Descripcion', label: 'Descripción', type: 'textarea', placeholder: 'Descripción opcional' },
    ];

    return (
        <>
            <CrudTable title="Referencias (Ítems)" icon={Package}
                columns={[
                    { key: 'Nombre', label: 'Nombre' },
                    { key: 'Descripcion', label: 'Descripción' },
                ]}
                rows={rows} loading={loading} onAdd={openAdd} onEdit={openEdit} onDelete={remove} isAdmin={isAdmin}
            />
            {modal !== null && (
                <Modal title={modal === 'add' ? 'Nueva Referencia' : 'Editar Referencia'}
                    fields={fields} values={form}
                    onChange={(k, v) => setForm(p => ({ ...p, [k]: v }))}
                    onSave={save} onClose={() => setModal(null)} saving={saving} />
            )}
        </>
    );
};


// -- Firma digital ------------------------------------------------------------
// Es la firma personal de quien tiene la sesion abierta. El backend no acepta un
// identificador de usuario en estos endpoints, asi que aqui solo se puede ver y
// cambiar la firma propia, nunca la de otra persona.
const MAX_KB = 500;

const MiFirma = ({ user }) => {
    const [firma, setFirma] = useState(null);
    const [cargando, setCargando] = useState(true);
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState('');
    const fileRef = useRef(null);

    const cargar = () => {
        axios.get(`${API}/firma`, { headers: authHeaders() })
            .then(res => setFirma(res.data))
            .catch(() => setFirma(null))
            .finally(() => setCargando(false));
    };

    useEffect(cargar, []);

    const seleccionar = (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setError('');

        if (file.type !== 'image/png') {
            setError('La firma debe ser un archivo PNG. Un PNG con fondo transparente se ve mejor sobre el documento.');
            return;
        }
        if (file.size > MAX_KB * 1024) {
            setError(`El archivo pesa ${Math.round(file.size / 1024)} KB y el maximo es ${MAX_KB} KB.`);
            return;
        }

        const reader = new FileReader();
        reader.onload = async () => {
            setGuardando(true);
            try {
                await axios.put(`${API}/firma`,
                    { ImagenData: reader.result, FileName: file.name },
                    { headers: authHeaders() });
                cargar();
            } catch (err) {
                setError(err.response?.data?.message || 'No se pudo guardar la firma');
            } finally {
                setGuardando(false);
            }
        };
        reader.onerror = () => setError('No se pudo leer el archivo');
        reader.readAsDataURL(file);
    };

    const eliminar = async () => {
        if (!window.confirm('Se eliminara tu firma digital. \u00bfContinuar?')) return;
        try {
            await axios.delete(`${API}/firma`, { headers: authHeaders() });
            setFirma(null);
        } catch { setError('No se pudo eliminar la firma'); }
    };

    return (
        <div className="glass-card border border-white/10 rounded-2xl overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-white/5">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <PenTool className="w-4 h-4 text-primary" /> Mi firma digital
                </h3>
                <p className="text-xs text-textDim mt-1">
                    Firma de <span className="text-textMuted font-semibold">{user?.name}</span>
                </p>
            </div>

            <div className="p-4 sm:p-6 space-y-4">
                <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-primary/5 border border-primary/15">
                    <ShieldCheck className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
                    <p className="text-xs text-textMuted leading-relaxed">
                        Esta firma es privada: solo tu cuenta puede verla, cambiarla o eliminarla.
                        Ningun otro usuario del portal, incluidos los administradores, tiene forma de
                        consultarla desde aqui.
                    </p>
                </div>

                {error && (
                    <div className="px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-400">
                        {error}
                    </div>
                )}

                {cargando ? (
                    <div className="py-10 flex items-center justify-center">
                        <Loader2 className="w-5 h-5 animate-spin text-primary" />
                    </div>
                ) : firma ? (
                    <div className="space-y-3">
                        {/* Fondo claro fijo: las firmas suelen ser trazos oscuros
                            sobre transparencia y desapareceria en el tema oscuro */}
                        <div className="rounded-xl border border-white/10 bg-white p-4 flex items-center justify-center">
                            <img src={firma.ImagenData} alt="Mi firma digital"
                                className="max-h-32 max-w-full object-contain" />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-[11px] text-textDim">
                                {firma.FileName} · {Math.round((firma.FileSize || 0) / 1024)} KB
                                {firma.UpdatedAt ? ` · actualizada el ${new Date(firma.UpdatedAt).toLocaleDateString()}` : ''}
                            </p>
                            <div className="flex items-center gap-2">
                                <button onClick={() => fileRef.current?.click()} disabled={guardando}
                                    className="flex items-center gap-1.5 px-3 py-2 bg-white/5 hover:bg-white/10 border border-white/10 text-white rounded-xl text-xs font-semibold transition-colors disabled:opacity-40">
                                    <Upload className="w-3.5 h-3.5" /> Reemplazar
                                </button>
                                <button onClick={eliminar}
                                    className="flex items-center gap-1.5 px-3 py-2 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-400 rounded-xl text-xs font-semibold transition-colors">
                                    <Trash2 className="w-3.5 h-3.5" /> Eliminar
                                </button>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="rounded-xl border border-dashed border-white/15 p-8 text-center">
                        <PenTool className="w-8 h-8 text-textDim mx-auto mb-3 opacity-50" />
                        <p className="text-sm text-textMuted mb-1">Aun no has cargado tu firma</p>
                        <p className="text-xs text-textDim mb-4">
                            Archivo PNG, maximo {MAX_KB} KB. Preferiblemente con fondo transparente.
                        </p>
                        <button onClick={() => fileRef.current?.click()} disabled={guardando}
                            className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-primary to-primary-dark text-white rounded-xl text-xs font-bold transition-all disabled:opacity-40 hover:shadow-glow-blue">
                            {guardando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                            Cargar firma PNG
                        </button>
                    </div>
                )}

                <input ref={fileRef} type="file" accept="image/png" className="hidden" onChange={seleccionar} />
            </div>
        </div>
    );
};

// ── MAIN COMPONENT ────────────────────────────────────────────────────────────
const TABS = [
    { key: 'tipos', label: 'Tipos de Solicitud', shortLabel: 'Tipos', icon: Tag },
    { key: 'motivos', label: 'Motivos', shortLabel: 'Motivos', icon: Layers },
    { key: 'referencias', label: 'Referencias (Ítems)', shortLabel: 'Refs', icon: Package },
    { key: 'areas', label: 'Áreas', shortLabel: 'Áreas', icon: Building2 },
    { key: 'tiposDefecto', label: 'Tipos de Defecto', shortLabel: 'Defectos', icon: ShieldAlert },
    { key: 'aprobadores', label: 'Aprobadores', shortLabel: 'Aprob.', icon: UserCheck },
    { key: 'firmas', label: 'Firmas', shortLabel: 'Firmas', icon: PenTool },
];

const Configuracion = ({ user }) => {
    const [tab, setTab] = useState('tipos');
    const isAdmin = user?.roleId === 1;

    return (
        <div className="space-y-6">
            {/* Tab bar */}
            <div className="flex gap-2 overflow-x-auto scrollbar-hide flex-nowrap pb-1">
                {TABS.map(t => {
                    const Icon = t.icon;
                    return (
                        <button key={t.key} onClick={() => setTab(t.key)}
                            className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 rounded-xl text-sm font-semibold transition-all border whitespace-nowrap flex-shrink-0 ${
                                tab === t.key
                                    ? 'bg-primary/20 text-primary border-primary/30'
                                    : 'bg-white/5 text-textDim border-white/10 hover:bg-white/10'
                            }`}>
                            <Icon className="w-4 h-4" /> <span className="hidden sm:inline">{t.label}</span><span className="sm:hidden">{t.shortLabel}</span>
                        </button>
                    );
                })}
            </div>

            {/* Content */}
            {tab === 'tipos' && <TiposSolicitud isAdmin={isAdmin} />}
            {tab === 'motivos' && <Motivos isAdmin={isAdmin} />}
            {tab === 'referencias' && <Referencias isAdmin={isAdmin} />}
            {tab === 'areas' && <Areas isAdmin={isAdmin} />}
            {tab === 'tiposDefecto' && <TiposDefecto isAdmin={isAdmin} />}
            {tab === 'aprobadores' && <Aprobadores isAdmin={isAdmin} />}
            {tab === 'firmas' && <MiFirma user={user} />}
        </div>
    );
};

export default Configuracion;
