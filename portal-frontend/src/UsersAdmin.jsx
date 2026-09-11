import { useState, useEffect } from 'react';
import axios from 'axios';
import { UserPlus, Pencil, Power, X, Save, Shield, Check } from 'lucide-react';

const API = '/api';

const ALL_MODULES = [
    { key: 'dashboard', label: 'Dashboard' },
    { key: 'pqrs_externas', label: 'PQRS Externas' },
    { key: 'pqrs_internas', label: 'PQRS Internas' },
    { key: 'usuarios', label: 'Gestion de Usuarios' },
    { key: 'configuracion', label: 'Configuracion' },
    { key: 'analisis', label: 'Analisis' },
    { key: 'motivos', label: 'Motivos Detalle (Tickets)' },
    { key: 'aprobaciones', label: 'Aprobaciones' },
    { key: 'evidencias', label: 'Registros y Evidencias' },
    { key: 'base_capa', label: 'Base Capa' },
    { key: 'bd_reclamos', label: 'BD Reclamos (consolidado F-035)' },
    { key: 'eliminar_historial', label: 'Eliminar Historial PQRS' },
    { key: 'investigacion', label: 'Investigacion del Reclamo (F-035)' },
    { key: 'editar_pqrs', label: 'Editar Información PQRS' },
    { key: 'eliminar_pqrs', label: 'Eliminar PQRS Completa' },
];

const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

const UserForm = ({ user: editingUser, roles, onSave, onCancel }) => {
    const isNew = !editingUser;
    const [name, setName] = useState(editingUser?.Name || '');
    const [email, setEmail] = useState(editingUser?.Email || '');
    const [password, setPassword] = useState('');
    const [roleId, setRoleId] = useState(editingUser?.RoleId || 2);
    const [modules, setModules] = useState(() => {
        if (editingUser?.Modules) return editingUser.Modules.split(',').map(m => m.trim()).filter(Boolean);
        return ['dashboard'];
    });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const toggleModule = (key) => {
        setModules(prev => prev.includes(key) ? prev.filter(m => m !== key) : [...prev, key]);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const payload = { name, email, roleId: parseInt(roleId), modules };
            if (password) payload.password = password;

            if (isNew) {
                if (!password) { setError('La contraseña es obligatoria para nuevos usuarios'); setLoading(false); return; }
                await axios.post(`${API}/users`, payload, { headers: authHeaders() });
            } else {
                await axios.put(`${API}/users/${editingUser.Id}`, { ...payload, isActive: editingUser.IsActive }, { headers: authHeaders() });
            }
            onSave();
        } catch (err) {
            setError(err.response?.data?.message || 'Error al guardar usuario');
            setLoading(false);
        }
    };

    const inputCls = "w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white placeholder:text-textDim text-sm transition-all focus:border-primary/40 outline-none";
    const isAdmin = parseInt(roleId) === 1;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-0 sm:p-4">
            <div className="modal-sheet glass-card border border-white/10 rounded-none sm:rounded-[20px] w-full max-w-lg h-[100dvh] sm:h-auto sm:max-h-[90vh] flex flex-col shadow-2xl">
                <div className="px-6 py-4 border-b border-white/5 flex justify-between items-center flex-shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/20 flex items-center justify-center">
                            <UserPlus className="w-5 h-5 text-primary" />
                        </div>
                        <div>
                            <h2 className="text-base font-bold text-white">{isNew ? 'Nuevo Usuario' : 'Editar Usuario'}</h2>
                            <p className="text-[11px] text-textDim">Configura acceso y permisos de modulos</p>
                        </div>
                    </div>
                    <button onClick={onCancel} className="p-2 text-textDim hover:bg-slaDanger/10 hover:text-red-400 rounded-xl transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <form id="user-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
                    {error && (
                        <div className="p-3 bg-slaDanger/10 text-red-400 rounded-xl text-sm border border-slaDanger/20">{error}</div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-textMuted uppercase tracking-widest mb-1.5">Nombre</label>
                            <input type="text" required value={name} onChange={e => setName(e.target.value)} className={inputCls} placeholder="Nombre completo" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-textMuted uppercase tracking-widest mb-1.5">Email</label>
                            <input type="email" required value={email} onChange={e => setEmail(e.target.value)} className={inputCls} placeholder="correo@empresa.com" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-textMuted uppercase tracking-widest mb-1.5">
                                {isNew ? 'Contraseña' : 'Nueva Contraseña (opcional)'}
                            </label>
                            <input type="password" value={password} onChange={e => setPassword(e.target.value)} className={inputCls} placeholder={isNew ? 'Contraseña' : 'Dejar en blanco para no cambiar'} />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-textMuted uppercase tracking-widest mb-1.5">Rol</label>
                            <select value={roleId} onChange={e => setRoleId(e.target.value)} className={inputCls}>
                                {roles.map(r => (
                                    <option key={r.Id} value={r.Id}>{r.Name}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-textMuted uppercase tracking-widest mb-2">
                            Modulos Habilitados
                        </label>
                        {isAdmin ? (
                            <div className="p-3 bg-primary/10 border border-primary/20 rounded-xl text-sm text-primary flex items-center gap-2">
                                <Shield className="w-4 h-4 flex-shrink-0" />
                                El rol Admin tiene acceso a todos los modulos
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 gap-2">
                                {ALL_MODULES.map(m => {
                                    const active = modules.includes(m.key);
                                    return (
                                        <button
                                            key={m.key}
                                            type="button"
                                            onClick={() => toggleModule(m.key)}
                                            className={`p-3 rounded-xl border-2 text-sm font-medium transition-all flex items-center gap-2 ${
                                                active
                                                    ? 'border-primary/50 bg-primary/10 text-white'
                                                    : 'border-white/10 bg-white/5 text-textMuted hover:border-white/20'
                                            }`}
                                        >
                                            <div className={`w-4 h-4 rounded flex items-center justify-center border flex-shrink-0 ${active ? 'bg-primary border-primary' : 'border-white/20'}`}>
                                                {active && <Check className="w-3 h-3 text-white" />}
                                            </div>
                                            {m.label}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </form>

                <div className="flex justify-end gap-3 px-6 py-4 border-t border-white/5 flex-shrink-0">
                    <button type="button" onClick={onCancel} className="px-5 py-2.5 text-sm font-medium text-textMuted hover:bg-white/5 hover:text-white rounded-xl transition-colors">
                        Cancelar
                    </button>
                    <button
                        type="submit"
                        form="user-form"
                        disabled={loading}
                        className="px-6 py-2.5 bg-gradient-to-r from-primary to-primary-dark text-white font-semibold rounded-xl transition-all flex items-center gap-2 disabled:opacity-60 hover:shadow-glow-blue text-sm"
                    >
                        {loading ? (
                            <><div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin"></div> Guardando...</>
                        ) : (
                            <><Save className="w-4 h-4" /> {isNew ? 'Crear Usuario' : 'Guardar Cambios'}</>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
};

const UsersAdmin = () => {
    const [users, setUsers] = useState([]);
    const [roles, setRoles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [editingUser, setEditingUser] = useState(null);

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        try {
            setLoading(true);
            const [usersRes, rolesRes] = await Promise.all([
                axios.get(`${API}/users`, { headers: authHeaders() }),
                axios.get(`${API}/users/roles`, { headers: authHeaders() })
            ]);
            setUsers(usersRes.data);
            setRoles(rolesRes.data);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const handleToggle = async (userId) => {
        try {
            await axios.patch(`${API}/users/${userId}/toggle`, {}, { headers: authHeaders() });
            fetchData();
        } catch (err) {
            alert(err.response?.data?.message || 'Error al cambiar estado');
        }
    };

    const getModuleLabels = (modulesStr) => {
        if (!modulesStr) return [];
        return modulesStr.split(',').map(m => {
            const found = ALL_MODULES.find(am => am.key === m.trim());
            return found ? found.label : m.trim();
        });
    };

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <div>
                    <h2 className="text-lg font-bold text-white">Gestion de Usuarios</h2>
                    <p className="text-xs text-textDim mt-0.5">{users.length} usuario{users.length !== 1 ? 's' : ''} registrado{users.length !== 1 ? 's' : ''}</p>
                </div>
                <button
                    onClick={() => { setEditingUser(null); setShowForm(true); }}
                    className="bg-gradient-to-r from-primary to-primary-dark text-white pl-3 pr-4 py-2.5 rounded-xl text-sm font-semibold hover:shadow-glow-blue transition-all flex items-center gap-2"
                >
                    <UserPlus className="w-4 h-4" /> <span className="hidden sm:inline">Nuevo Usuario</span><span className="sm:hidden">Nuevo</span>
                </button>
            </div>

            <div className="glass-card rounded-2xl overflow-hidden">
                {loading ? (
                    <div className="px-5 py-12 text-center">
                        <div className="flex items-center justify-center gap-3">
                            <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                            <span className="text-textMuted text-sm">Cargando usuarios...</span>
                        </div>
                    </div>
                ) : (
                    <>
                        {/* Mobile card view */}
                        <div className="sm:hidden divide-y divide-white/[0.04]">
                            {users.length === 0 ? (
                                <div className="px-5 py-12 text-center text-textMuted text-sm">No hay usuarios registrados.</div>
                            ) : users.map(u => (
                                <div key={u.Id} className="px-4 py-3.5">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary/20 to-secondary/10 border border-white/10 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                                            {u.Name.charAt(0)}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2 mb-0.5">
                                                <p className="text-sm font-semibold text-white truncate">{u.Name}</p>
                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border flex-shrink-0 ${
                                                    u.IsActive
                                                        ? 'bg-slaSafe/10 text-slaSafe border-slaSafe/20'
                                                        : 'bg-slaDanger/10 text-red-400 border-slaDanger/20'
                                                }`}>
                                                    {u.IsActive ? 'Activo' : 'Inactivo'}
                                                </span>
                                            </div>
                                            <p className="text-xs text-textDim truncate">{u.Email}</p>
                                            <span className="inline-block mt-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-primary/10 text-primary border border-primary/20">
                                                {u.RoleName}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-1 flex-shrink-0">
                                            <button
                                                onClick={() => { setEditingUser(u); setShowForm(true); }}
                                                className="p-2.5 text-textDim hover:bg-primary/10 hover:text-primary rounded-xl transition-colors"
                                                title="Editar"
                                            >
                                                <Pencil className="w-5 h-5" />
                                            </button>
                                            <button
                                                onClick={() => handleToggle(u.Id)}
                                                className={`p-2.5 rounded-xl transition-colors ${
                                                    u.IsActive
                                                        ? 'text-textDim hover:bg-slaDanger/10 hover:text-red-400'
                                                        : 'text-textDim hover:bg-slaSafe/10 hover:text-slaSafe'
                                                }`}
                                                title={u.IsActive ? 'Desactivar' : 'Activar'}
                                            >
                                                <Power className="w-5 h-5" />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Desktop table view */}
                        <div className="hidden sm:block overflow-x-auto">
                            <table className="w-full text-left">
                                <thead>
                                    <tr className="border-b border-white/5">
                                        <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Usuario</th>
                                        <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Rol</th>
                                        <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Modulos</th>
                                        <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Estado</th>
                                        <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Acciones</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/[0.03]">
                                    {users.map(u => (
                                        <tr key={u.Id} className="hover:bg-white/[0.02] transition-colors">
                                            <td className="px-5 py-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary/20 to-secondary/10 border border-white/10 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                                                        {u.Name.charAt(0)}
                                                    </div>
                                                    <div>
                                                        <p className="text-sm font-semibold text-white">{u.Name}</p>
                                                        <p className="text-xs text-textDim">{u.Email}</p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-5 py-4">
                                                <span className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-primary/10 text-primary border border-primary/20">
                                                    {u.RoleName}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4">
                                                {u.RoleId === 1 ? (
                                                    <span className="text-xs text-primary font-medium flex items-center gap-1">
                                                        <Shield className="w-3 h-3" /> Todos
                                                    </span>
                                                ) : (
                                                    <div className="flex flex-wrap gap-1">
                                                        {getModuleLabels(u.Modules).map(label => (
                                                            <span key={label} className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-white/5 text-textMuted border border-white/10">
                                                                {label}
                                                            </span>
                                                        ))}
                                                        {(!u.Modules || u.Modules === '') && (
                                                            <span className="text-xs text-textDim italic">Sin modulos</span>
                                                        )}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-5 py-4">
                                                <span className={`px-3 py-1 rounded-full text-[11px] font-semibold border ${
                                                    u.IsActive
                                                        ? 'bg-slaSafe/10 text-slaSafe border-slaSafe/20'
                                                        : 'bg-slaDanger/10 text-red-400 border-slaDanger/20'
                                                }`}>
                                                    {u.IsActive ? 'Activo' : 'Inactivo'}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4">
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        onClick={() => { setEditingUser(u); setShowForm(true); }}
                                                        className="p-2 text-textDim hover:bg-primary/10 hover:text-primary rounded-xl transition-colors"
                                                        title="Editar"
                                                    >
                                                        <Pencil className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={() => handleToggle(u.Id)}
                                                        className={`p-2 rounded-xl transition-colors ${
                                                            u.IsActive
                                                                ? 'text-textDim hover:bg-slaDanger/10 hover:text-red-400'
                                                                : 'text-textDim hover:bg-slaSafe/10 hover:text-slaSafe'
                                                        }`}
                                                        title={u.IsActive ? 'Desactivar' : 'Activar'}
                                                    >
                                                        <Power className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                    {users.length === 0 && (
                                        <tr>
                                            <td colSpan="5" className="px-5 py-12 text-center text-textMuted text-sm">
                                                No hay usuarios registrados.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </div>

            {showForm && (
                <UserForm
                    user={editingUser}
                    roles={roles}
                    onSave={() => { setShowForm(false); fetchData(); }}
                    onCancel={() => setShowForm(false)}
                />
            )}
        </div>
    );
};

export default UsersAdmin;
