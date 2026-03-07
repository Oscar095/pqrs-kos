import { useState, useEffect } from 'react';
import axios from 'axios';
import {
    LogOut, LayoutDashboard, FileText, AlertTriangle, CheckCircle,
    Clock, Search, Plus, TrendingUp, BarChart3, Menu, Activity,
    ArrowUpRight, Zap, Shield
} from 'lucide-react';

import PqrsForm from './PqrsForm';
import PqrsDetail from './PqrsDetail';

const API = 'http://localhost:4000/api';

const Dashboard = ({ user, onLogout }) => {
    const [activeTab, setActiveTab] = useState('dashboard');
    const [tickets, setTickets] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [selectedTicketId, setSelectedTicketId] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [sidebarOpen, setSidebarOpen] = useState(false);

    useEffect(() => { fetchTickets(); }, [activeTab]);

    const fetchTickets = async () => {
        try {
            setLoading(true);
            const res = await axios.get(`${API}/pqrs`, {
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
            });
            setTickets(res.data);
        } catch (err) {
            console.error(err);
            if (err.response?.status === 401) onLogout();
        } finally {
            setLoading(false);
        }
    };

    const filteredTickets = tickets.filter(t => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return t.Titulo?.toLowerCase().includes(q) || t.Estado?.toLowerCase().includes(q) ||
            t.Tipo?.toLowerCase().includes(q) || String(t.Id).includes(q);
    });

    const stats = {
        total: tickets.length,
        abiertos: tickets.filter(t => t.Estado === 'Abierto').length,
        enRevision: tickets.filter(t => t.Estado === 'En Revision').length,
        altaPrioridad: tickets.filter(t => t.Prioridad === 'Alta' && t.Estado !== 'Cerrado').length,
        resueltos: tickets.filter(t => t.Estado === 'Resuelto' || t.Estado === 'Cerrado').length,
    };

    const getSlaIndicator = (prioridad, estado) => {
        if (estado === 'Cerrado' || estado === 'Resuelto') return 'bg-slaSafe';
        if (prioridad === 'Alta') return 'bg-slaDanger sla-pulse';
        if (prioridad === 'Media') return 'bg-slaWarning';
        return 'bg-primary/40';
    };

    const estadoBadge = (estado) => {
        const map = {
            'Abierto': 'bg-white/5 text-gray-300 border-white/10',
            'En Revision': 'bg-amber-500/10 text-amber-400 border-amber-500/20',
            'Resuelto': 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
            'Cerrado': 'bg-sky-500/10 text-sky-400 border-sky-500/20',
        };
        return map[estado] || 'bg-white/5 text-gray-400 border-white/10';
    };

    const navItems = [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'list', label: 'Gestionar PQRS', icon: FileText },
    ];

    // Distribution bar
    const distTotal = stats.total || 1;
    const distribution = [
        { label: 'Abiertos', count: stats.abiertos, color: 'bg-gray-500', pct: (stats.abiertos / distTotal * 100) },
        { label: 'En Revision', count: stats.enRevision, color: 'bg-slaWarning', pct: (stats.enRevision / distTotal * 100) },
        { label: 'Resueltos', count: stats.resueltos, color: 'bg-slaSafe', pct: (stats.resueltos / distTotal * 100) },
    ];

    return (
        <div className="min-h-screen flex relative noise-overlay">
            {/* Mesh background */}
            <div className="mesh-bg"></div>
            <div className="bg-orb orb-blue"></div>
            <div className="bg-orb orb-orange"></div>
            <div className="bg-orb orb-purple"></div>

            {/* Mobile overlay */}
            {sidebarOpen && (
                <div className="fixed inset-0 bg-black/50 z-30 lg:hidden backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
            )}

            {/* ─── Sidebar ─── */}
            <aside className={`
                fixed lg:sticky top-0 left-0 h-screen w-[260px] z-40
                flex flex-col transition-transform duration-300
                ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
            `}>
                <div className="flex-1 flex flex-col sidebar-panel">
                    {/* Logo */}
                    <div className="p-5 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center shadow-lg shadow-primary/20">
                            <img src="/logo-kos.png" alt="KosXpress" className="h-7 brightness-0 invert" />
                        </div>
                        <div>
                            <h2 className="text-sm font-bold text-white leading-tight tracking-wide">PORTAL PQRS</h2>
                            <p className="text-[10px] text-primary font-semibold uppercase tracking-widest">KosXpress</p>
                        </div>
                    </div>

                    {/* Divider */}
                    <div className="mx-4 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent"></div>

                    {/* Navigation */}
                    <nav className="flex-1 py-4 px-3 space-y-1">
                        {navItems.map(item => {
                            const Icon = item.icon;
                            const isActive = activeTab === item.id;
                            return (
                                <button
                                    key={item.id}
                                    onClick={() => { setActiveTab(item.id); setSidebarOpen(false); }}
                                    className={`
                                        w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium
                                        transition-all duration-200 relative overflow-hidden
                                        ${isActive
                                            ? 'bg-gradient-to-r from-primary/20 to-primary/5 text-white border border-primary/20'
                                            : 'text-white/50 hover:text-white/80 hover:bg-white/5'
                                        }
                                    `}
                                >
                                    {isActive && <div className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-primary shadow-lg shadow-primary/50"></div>}
                                    <Icon className={`w-5 h-5 flex-shrink-0 ${isActive ? 'text-primary' : ''}`} />
                                    {item.label}
                                </button>
                            );
                        })}
                    </nav>

                    {/* User section */}
                    <div className="p-4">
                        <div className="mx-0 mb-3 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent"></div>
                        <div className="flex items-center gap-3 mb-3 p-2 rounded-xl bg-white/5">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-white font-bold text-sm shadow-lg shadow-primary/20">
                                {user.name.charAt(0)}
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-semibold text-white truncate">{user.name}</p>
                                <p className="text-[11px] text-primary truncate">{user.roleName}</p>
                            </div>
                        </div>
                        <button
                            onClick={onLogout}
                            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium text-white/40 hover:bg-red-500/10 hover:text-red-400 transition-all border border-transparent hover:border-red-500/20"
                        >
                            <LogOut className="w-4 h-4" /> Cerrar sesion
                        </button>
                    </div>
                </div>
            </aside>

            {/* ─── Main Content ─── */}
            <main className="flex-1 flex flex-col min-h-screen relative z-10">
                {/* Top Header */}
                <header className="sticky top-0 z-20 mx-3 mt-3 mb-1 px-5 py-3 rounded-2xl glass flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 hover:bg-white/10 rounded-xl transition-colors">
                            <Menu className="w-5 h-5 text-white" />
                        </button>
                        <div>
                            <h1 className="text-lg font-bold text-white">
                                {activeTab === 'dashboard' ? 'Vision General' : 'Gestionar PQRS'}
                            </h1>
                            <p className="text-xs text-textMuted">
                                {new Date().toLocaleDateString('es-CO', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        {activeTab === 'list' && (
                            <div className="relative">
                                <Search className="w-4 h-4 text-textMuted absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    placeholder="Buscar ticket..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="pl-9 pr-4 py-2.5 bg-white/5 rounded-xl text-sm border border-white/10 text-white placeholder:text-textDim transition-all w-48 focus:w-64"
                                />
                            </div>
                        )}
                        {user.roleId !== 4 && (
                            <button
                                onClick={() => setShowForm(true)}
                                className="bg-gradient-to-r from-primary to-primary-dark text-white pl-3 pr-4 py-2.5 rounded-xl text-sm font-semibold hover:shadow-glow-blue transition-all flex items-center gap-2"
                            >
                                <Plus className="w-4 h-4" /> Nueva PQRS
                            </button>
                        )}
                    </div>
                </header>

                {/* Content */}
                <div className="flex-1 overflow-auto px-3 pb-6">

                    {/* ═══ Dashboard View ═══ */}
                    {activeTab === 'dashboard' && (
                        <div className="space-y-4">

                            {/* Welcome Banner */}
                            <div className="relative rounded-2xl overflow-hidden p-6">
                                <div className="absolute inset-0 bg-gradient-to-r from-primary/20 via-primary/5 to-secondary/10 rounded-2xl"></div>
                                <div className="absolute inset-0 border border-primary/15 rounded-2xl"></div>
                                <div className="relative flex items-center justify-between">
                                    <div>
                                        <p className="text-sm text-primary font-semibold mb-1 flex items-center gap-2">
                                            <Zap className="w-4 h-4" /> Bienvenido de vuelta
                                        </p>
                                        <h2 className="text-2xl font-extrabold text-white">{user.name}</h2>
                                        <p className="text-textMuted text-sm mt-1">
                                            {stats.altaPrioridad > 0
                                                ? `Tienes ${stats.altaPrioridad} caso${stats.altaPrioridad > 1 ? 's' : ''} de alta prioridad pendiente${stats.altaPrioridad > 1 ? 's' : ''}`
                                                : 'No hay casos urgentes en este momento'
                                            }
                                        </p>
                                    </div>
                                    <div className="hidden sm:flex items-center gap-2">
                                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary to-primary-dark flex items-center justify-center shadow-lg shadow-primary/25">
                                            <Shield className="w-6 h-6 text-white" />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Stats Cards */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                                <StatsCard
                                    label="Total PQRS"
                                    value={stats.total}
                                    icon={BarChart3}
                                    gradient="from-primary/20 to-primary/5"
                                    iconColor="text-primary"
                                    accentClass="accent-blue"
                                    trend={null}
                                />
                                <StatsCard
                                    label="En Revision"
                                    value={stats.enRevision}
                                    icon={Clock}
                                    gradient="from-slaWarning/20 to-slaWarning/5"
                                    iconColor="text-slaWarning"
                                    accentClass="accent-orange"
                                    trend={null}
                                />
                                <StatsCard
                                    label="Prioridad Alta"
                                    value={stats.altaPrioridad}
                                    icon={AlertTriangle}
                                    gradient="from-slaDanger/20 to-slaDanger/5"
                                    iconColor="text-slaDanger"
                                    accentClass="accent-red"
                                    pulse={stats.altaPrioridad > 0}
                                />
                                <StatsCard
                                    label="Resueltos"
                                    value={stats.resueltos}
                                    icon={CheckCircle}
                                    gradient="from-slaSafe/20 to-slaSafe/5"
                                    iconColor="text-slaSafe"
                                    accentClass="accent-green"
                                    trend={null}
                                />
                            </div>

                            {/* Distribution + Activity side by side */}
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

                                {/* Distribution Card */}
                                <div className="glass-card rounded-2xl p-5">
                                    <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
                                        <Activity className="w-4 h-4 text-primary" /> Distribucion
                                    </h3>

                                    {/* Progress bar */}
                                    <div className="flex h-3 rounded-full overflow-hidden bg-white/5 mb-4">
                                        {distribution.map((d, i) => d.pct > 0 && (
                                            <div
                                                key={i}
                                                className={`progress-segment ${d.color}`}
                                                style={{ width: `${d.pct}%` }}
                                            ></div>
                                        ))}
                                    </div>

                                    {/* Legend */}
                                    <div className="space-y-3">
                                        {distribution.map((d, i) => (
                                            <div key={i} className="flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    <div className={`w-2.5 h-2.5 rounded-full ${d.color}`}></div>
                                                    <span className="text-sm text-textMuted">{d.label}</span>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-sm font-bold text-white">{d.count}</span>
                                                    <span className="text-xs text-textDim">({Math.round(d.pct)}%)</span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Recent Activity */}
                                <div className="lg:col-span-2 glass-card rounded-2xl overflow-hidden">
                                    <div className="px-5 py-4 border-b border-white/5 flex items-center justify-between">
                                        <h3 className="text-sm font-bold text-white flex items-center gap-2">
                                            <TrendingUp className="w-4 h-4 text-primary" /> Ultimos Registros
                                        </h3>
                                        <button
                                            onClick={() => setActiveTab('list')}
                                            className="text-xs text-primary hover:text-primary-light font-semibold flex items-center gap-1 transition-colors"
                                        >
                                            Ver todos <ArrowUpRight className="w-3 h-3" />
                                        </button>
                                    </div>
                                    <div className="divide-y divide-white/5">
                                        {tickets.slice(0, 5).map(t => (
                                            <div
                                                key={t.Id}
                                                onClick={() => setSelectedTicketId(t.Id)}
                                                className="px-5 py-3.5 flex items-center justify-between hover:bg-white/[0.03] transition-colors cursor-pointer group"
                                            >
                                                <div className="flex items-center gap-3.5">
                                                    <div className={`w-2 h-2 rounded-full flex-shrink-0 ${getSlaIndicator(t.Prioridad, t.Estado)}`}></div>
                                                    <div>
                                                        <p className="text-sm font-semibold text-white group-hover:text-primary transition-colors">
                                                            <span className="text-textDim font-mono mr-1.5">#{t.Id}</span>
                                                            {t.Titulo}
                                                        </p>
                                                        <p className="text-xs text-textDim mt-0.5">
                                                            {t.Tipo} &middot; {new Date(t.CreatedAt).toLocaleDateString()}
                                                        </p>
                                                    </div>
                                                </div>
                                                <span className={`px-3 py-1 rounded-full text-[11px] font-semibold border ${estadoBadge(t.Estado)} flex-shrink-0`}>
                                                    {t.Estado}
                                                </span>
                                            </div>
                                        ))}
                                        {tickets.length === 0 && !loading && (
                                            <div className="px-5 py-12 text-center">
                                                <BarChart3 className="w-10 h-10 text-textDim mx-auto mb-3 opacity-50" />
                                                <p className="text-textMuted text-sm">No hay registros aun</p>
                                                <p className="text-textDim text-xs mt-1">Crea tu primer ticket PQRS</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ═══ List View ═══ */}
                    {activeTab === 'list' && (
                        <div className="glass-card rounded-2xl overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left">
                                    <thead>
                                        <tr className="border-b border-white/5">
                                            <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">ID</th>
                                            <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Tipo</th>
                                            <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Titulo</th>
                                            <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Estado</th>
                                            <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Prioridad</th>
                                            <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Fecha</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-white/[0.03]">
                                        {loading ? (
                                            <tr>
                                                <td colSpan="6" className="px-5 py-12 text-center">
                                                    <div className="flex items-center justify-center gap-3">
                                                        <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                                                        <span className="text-textMuted text-sm">Cargando registros...</span>
                                                    </div>
                                                </td>
                                            </tr>
                                        ) : filteredTickets.length === 0 ? (
                                            <tr>
                                                <td colSpan="6" className="px-5 py-12 text-center text-textMuted text-sm">
                                                    No hay registros encontrados.
                                                </td>
                                            </tr>
                                        ) : (
                                            filteredTickets.map(ticket => (
                                                <tr
                                                    key={ticket.Id}
                                                    onClick={() => setSelectedTicketId(ticket.Id)}
                                                    className="hover:bg-white/[0.03] transition-colors cursor-pointer group"
                                                >
                                                    <td className="px-5 py-4 text-sm font-bold text-primary font-mono">#{ticket.Id}</td>
                                                    <td className="px-5 py-4">
                                                        <span className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                                                            ticket.Tipo === 'Interna'
                                                                ? 'bg-sky-500/10 text-sky-400 border border-sky-500/20'
                                                                : 'bg-violet-500/10 text-violet-400 border border-violet-500/20'
                                                        }`}>
                                                            {ticket.Tipo}
                                                        </span>
                                                    </td>
                                                    <td className="px-5 py-4 text-sm font-medium text-textMain max-w-xs truncate group-hover:text-white transition-colors" title={ticket.Titulo}>
                                                        {ticket.Titulo}
                                                    </td>
                                                    <td className="px-5 py-4">
                                                        <span className={`px-3 py-1 rounded-full text-[11px] font-semibold border ${estadoBadge(ticket.Estado)}`}>
                                                            {ticket.Estado}
                                                        </span>
                                                    </td>
                                                    <td className="px-5 py-4">
                                                        <div className="flex items-center gap-2">
                                                            <div className={`w-2 h-2 rounded-full ${getSlaIndicator(ticket.Prioridad, ticket.Estado)}`}></div>
                                                            <span className="text-xs font-semibold text-textMuted">{ticket.Prioridad}</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-5 py-4 text-sm text-textDim">
                                                        {new Date(ticket.CreatedAt).toLocaleDateString()}
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>
            </main>

            {/* Modals */}
            {showForm && <PqrsForm onClose={() => setShowForm(false)} onSuccess={() => { setShowForm(false); fetchTickets(); }} />}
            {selectedTicketId && <PqrsDetail ticketId={selectedTicketId} user={user} onClose={() => setSelectedTicketId(null)} onUpdate={fetchTickets} />}
        </div>
    );
};

/* ── Stats Card ── */
const StatsCard = ({ label, value, icon: Icon, gradient, iconColor, accentClass, pulse }) => (
    <div className={`glass-card rounded-2xl p-5 hover-lift cursor-default group accent-line ${accentClass} relative overflow-hidden`}>
        {/* Gradient overlay */}
        <div className={`absolute inset-0 bg-gradient-to-br ${gradient} opacity-0 group-hover:opacity-100 transition-opacity duration-500 rounded-2xl`}></div>

        <div className="relative">
            <div className="flex items-start justify-between mb-4">
                <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${gradient} flex items-center justify-center group-hover:scale-110 transition-transform duration-300`}>
                    <Icon className={`w-5 h-5 ${iconColor}`} />
                </div>
                {pulse && <div className="w-2.5 h-2.5 rounded-full bg-slaDanger sla-pulse mt-1"></div>}
            </div>
            <h3 className="text-3xl font-extrabold text-white animate-count">{value}</h3>
            <p className="text-sm font-semibold text-textMuted mt-1">{label}</p>
        </div>
    </div>
);

export default Dashboard;
