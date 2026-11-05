import { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import axios from 'axios';
import {
    LogOut, LayoutDashboard,
    Clock, Search, Plus, TrendingUp, BarChart3, Menu, Activity,
    ArrowUpRight, Zap, Shield, Building2, Factory, Users, CalendarDays, ChevronDown,
    Settings, LineChart, ShieldCheck, FileImage, Layers, Database, Sun, Moon, SlidersHorizontal, X, AlarmClock, CheckCircle2
} from 'lucide-react';

import PqrsForm from './PqrsForm';
import { ticketCode } from './utils/ticketCode';
import { useTheme } from './hooks/useTheme';
import PqrsDetail from './PqrsDetail';
import UsersAdmin from './UsersAdmin';
import Configuracion from './Configuracion';
import Aprobaciones from './Aprobaciones';
import Evidencias from './Evidencias';
import PlanesDeAccion from './PlanesDeAccion';
import BaseCapa from './BaseCapa';
import BdReclamos from './BdReclamos';
import BottomNav from './BottomNav';
import MonthlyTrendChart from './components/MonthlyTrendChart';
import MotivoDetalleChart from './components/MotivoDetalleChart';

const API = '/api';
const ESTADOS = ['Abierto', 'En Revision', 'En Progreso', 'Resuelto', 'Cerrado'];

// Normaliza para comparar: sin tildes, sin mayusculas y con espacios colapsados
const vizFold = (s) => (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

// Secciones ocultas del menu por ahora. El codigo, los permisos y los datos
// siguen intactos: para volver a mostrarlas basta con vaciar esta lista.
const MODULOS_OCULTOS = ['base_capa', 'evidencias'];

// Porciones con color propio en la torta de motivos; el resto va a "Otros"
const MAX_PORCIONES = 6;

const Dashboard = ({ user, onLogout }) => {
    const [activeTab, setActiveTab] = useState(() => {
        const mods = user.modules || [];
        if (mods.includes('dashboard')) return 'dashboard';
        if (mods.includes('pqrs_externas')) return 'externas';
        if (mods.includes('pqrs_internas')) return 'internas';
        if (mods.includes('usuarios')) return 'usuarios';
        if (mods.includes('configuracion')) return 'configuracion';
        if (mods.includes('analisis')) return 'analisis';
        if (mods.includes('aprobaciones')) return 'aprobaciones';
        if (mods.includes('bd_reclamos')) return 'bd_reclamos';
        return 'dashboard';
    });
    const [tickets, setTickets] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [showFormTipo, setShowFormTipo] = useState('Externa');
    const [selectedTicketId, setSelectedTicketId] = useState(null);
    // Plan de accion que se debe abrir al entrar a Analisis desde una PQRS
    const [planAGestionar, setPlanAGestionar] = useState(null);
    const [planes, setPlanes] = useState([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [selectedMonth, setSelectedMonth] = useState(() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    });
    const [pendingSort, setPendingSort] = useState({ col: 'dias', dir: 'desc' });
    const [theme, toggleTheme] = useTheme();

    const [showFilters, setShowFilters] = useState(false);
    const [filterCliente, setFilterCliente] = useState('');
    const [filterArea, setFilterArea] = useState('');
    const [filterTipoSolicitud, setFilterTipoSolicitud] = useState('');
    const [filterEstados, setFilterEstados] = useState([]);
    const [filterFechaDesde, setFilterFechaDesde] = useState('');
    const [filterFechaHasta, setFilterFechaHasta] = useState('');
    const [estadoDropdownOpen, setEstadoDropdownOpen] = useState(false);
    const estadoDropdownRef = useRef(null);

    const [searchParams] = useSearchParams();

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (estadoDropdownRef.current && !estadoDropdownRef.current.contains(e.target)) {
                setEstadoDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Al cargar la app con ?ticket=<id> en la URL, abre ese ticket automáticamente
    useEffect(() => {
        const ticketParam = searchParams.get('ticket');
        if (ticketParam) {
            const id = parseInt(ticketParam, 10);
            if (!isNaN(id) && id > 0) setSelectedTicketId(id);
        }
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const togglePendingSort = (col) => {
        setPendingSort(prev => ({
            col,
            dir: prev.col === col && prev.dir === 'desc' ? 'asc' : 'desc'
        }));
    };

    const modules = user.modules || [];
    const hasModule = (mod) => modules.includes(mod);

    // Genera opciones de los últimos 18 meses
    const monthOptions = (() => {
        const opts = [];
        const now = new Date();
        for (let i = 0; i < 18; i++) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            const label = d.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });
            opts.push({ value, label: label.charAt(0).toUpperCase() + label.slice(1) });
        }
        return opts;
    })();

    // Ultimos 6 meses (mas antiguo -> mas reciente) para la tendencia mensual
    const trendMonths = (() => {
        const opts = [];
        const now = new Date();
        for (let i = 5; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            const label = d.toLocaleDateString('es-CO', { month: 'short' });
            opts.push({ key, label: label.charAt(0).toUpperCase() + label.slice(1).replace('.', '') });
        }
        return opts;
    })();

    useEffect(() => {
        if (!['usuarios', 'configuracion', 'analisis', 'aprobaciones', 'evidencias', 'base_capa', 'bd_reclamos'].includes(activeTab)) fetchTickets();
        if (activeTab === 'dashboard') fetchPlanes();
        setFilterCliente('');
        setFilterArea('');
        setFilterTipoSolicitud('');
        setFilterEstados([]);
        setFilterFechaDesde('');
        setFilterFechaHasta('');
    }, [activeTab]);

    // Planes abiertos, para avisar cuales estan por vencer. Si el usuario no
    // tiene acceso a Analisis el servidor responde 403 y la tarjeta no se
    // muestra; no es un error que deba interrumpir el dashboard.
    const fetchPlanes = async () => {
        try {
            const res = await axios.get(`${API}/planes-accion`, {
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
            });
            setPlanes(Array.isArray(res.data) ? res.data : []);
        } catch {
            setPlanes([]);
        }
    };

    const fetchTickets = async () => {
        try {
            setLoading(true);
            let url = `${API}/pqrs`;
            if (activeTab === 'externas') url += '?tipo=Externa';
            else if (activeTab === 'internas') url += '?tipo=Interna';
            const res = await axios.get(url, {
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

    const clienteOptions = useMemo(() => {
        const set = new Set(tickets.map(t => t.Cliente_Nombre).filter(Boolean));
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }, [tickets]);

    const areaOptions = useMemo(() => {
        const set = new Set(tickets.map(t => t.AreaDetecta).filter(Boolean));
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }, [tickets]);

    const tipoSolicitudOptions = useMemo(() => {
        const set = new Set(tickets.map(t => t.TipoSolicitudNombre).filter(Boolean));
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }, [tickets]);

    const activeFilterCount = (filterCliente ? 1 : 0) + (filterArea ? 1 : 0) + (filterTipoSolicitud ? 1 : 0) + (filterEstados.length > 0 ? 1 : 0) +
        (filterFechaDesde ? 1 : 0) + (filterFechaHasta ? 1 : 0);

    const toggleFilterEstado = (estado) => {
        setFilterEstados(prev => prev.includes(estado) ? prev.filter(e => e !== estado) : [...prev, estado]);
    };

    const clearFilters = () => {
        setFilterCliente('');
        setFilterArea('');
        setFilterTipoSolicitud('');
        setFilterEstados([]);
        setFilterFechaDesde('');
        setFilterFechaHasta('');
    };

    const filteredTickets = tickets.filter(t => {
        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            const matchesSearch = t.Titulo?.toLowerCase().includes(q) || t.Estado?.toLowerCase().includes(q) ||
                t.Tipo?.toLowerCase().includes(q) || String(t.Id).includes(q) ||
                ticketCode(t).toLowerCase().includes(q);
            if (!matchesSearch) return false;
        }
        if (filterCliente && t.Cliente_Nombre !== filterCliente) return false;
        if (filterArea && t.AreaDetecta !== filterArea) return false;
        if (filterTipoSolicitud && t.TipoSolicitudNombre !== filterTipoSolicitud) return false;
        if (filterEstados.length > 0 && !filterEstados.includes(t.Estado)) return false;
        if (filterFechaDesde && new Date(t.CreatedAt) < new Date(filterFechaDesde)) return false;
        if (filterFechaHasta) {
            const hasta = new Date(filterFechaHasta);
            hasta.setHours(23, 59, 59, 999);
            if (new Date(t.CreatedAt) > hasta) return false;
        }
        return true;
    });

    // Tickets filtrados por mes para el dashboard (no afecta las listas Interna/Externa)
    const allTickets = selectedMonth === 'all'
        ? tickets
        : tickets.filter(t => {
            const d = new Date(t.CreatedAt);
            const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            return key === selectedMonth;
        });

    const stats = {
        total: allTickets.length,
        abiertos: allTickets.filter(t => t.Estado === 'Abierto').length,
        enRevision: allTickets.filter(t => t.Estado === 'En Revision').length,
        enProgreso: allTickets.filter(t => t.Estado === 'En Progreso').length,
        altaPrioridad: allTickets.filter(t => t.Prioridad === 'Alta' && t.Estado !== 'Cerrado').length,
        resueltos: allTickets.filter(t => t.Estado === 'Resuelto' || t.Estado === 'Cerrado').length,
    };

    // Desglose de estados del mes seleccionado, separado por Tipo (Externa / Interna)
    const statsPorTipo = (tipo) => {
        const list = allTickets.filter(t => t.Tipo === tipo);
        const porEstado = Object.fromEntries(ESTADOS.map(e => [e, list.filter(t => t.Estado === e).length]));
        return { total: list.length, porEstado };
    };
    const statsExternas = statsPorTipo('Externa');
    const statsInternas = statsPorTipo('Interna');

    // Tendencia mensual (ultimos 6 meses) — no depende del mes seleccionado.
    // En las Externas solo cuentan los Reclamos (las peticiones, quejas,
    // sugerencias, etc. no son reclamos del cliente); las Internas van completas.
    const esReclamo = (t) => (t.TipoSolicitudNombre || '').trim().toLowerCase() === 'reclamo';
    const trendData = trendMonths.map(m => {
        const monthTickets = tickets.filter(t => {
            const d = new Date(t.CreatedAt);
            const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            return key === m.key;
        });
        return {
            key: m.key,
            label: m.label,
            externa: monthTickets.filter(t => t.Tipo === 'Externa' && esReclamo(t)).length,
            interna: monthTickets.filter(t => t.Tipo === 'Interna').length,
        };
    });

    // Orden global y estable de los motivos (sobre TODAS las PQRS, no solo las
    // del mes): asi un motivo conserva su color al cambiar de mes, en vez de
    // repintarse segun el puesto que ocupe en el periodo.
    const motivoColorIndex = useMemo(() => {
        const nombres = Array.from(new Set(
            tickets.filter(t => t.Tipo === 'Externa').map(t => t.MotivoDetalleNombre).filter(Boolean)
        )).sort((a, b) => a.localeCompare(b));
        return new Map(nombres.map((n, i) => [n, i]));
    }, [tickets]);

    // Clasificacion por Motivo Detalle de las PQRS Externas del mes seleccionado.
    // El porcentaje se calcula sobre el total de externas del periodo, incluidas
    // las que aun no tienen motivo asignado, para que la suma siempre de 100%.
    const motivoDetalleData = useMemo(() => {
        const externas = allTickets.filter(t => t.Tipo === 'Externa');
        const total = externas.length;
        if (total === 0) return { data: [], total: 0 };

        const grupos = new Map();
        externas.forEach(t => {
            const detalle = t.MotivoDetalleNombre || null;
            const key = detalle || '__sin__';
            if (!grupos.has(key)) {
                grupos.set(key, {
                    key,
                    detalle: detalle || 'Sin motivo asignado',
                    maestro: detalle ? (t.MotivoMaestroNombre || '') : '',
                    count: 0,
                    sinAsignar: !detalle,
                    tickets: [],
                });
            }
            const g = grupos.get(key);
            g.count += 1;
            g.tickets.push(t);
        });

        const todos = Array.from(grupos.values())
            .sort((a, b) => (a.sinAsignar - b.sinAsignar) || (b.count - a.count));

        // La torta se vuelve ilegible pasadas ~6 porciones: el resto se agrupa
        // en "Otros motivos" en vez de inventar mas colores.
        const conMotivo = todos.filter(g => !g.sinAsignar);
        const sinMotivo = todos.filter(g => g.sinAsignar);
        const visibles = conMotivo.slice(0, MAX_PORCIONES);
        const resto = conMotivo.slice(MAX_PORCIONES);

        // Color estable por motivo; si dos visibles caen en la misma ranura,
        // la segunda toma la siguiente libre para no repetir color en la torta.
        const usadas = new Set();
        const asignarColor = (nombre) => {
            const base = (motivoColorIndex.get(nombre) ?? 0) % MAX_PORCIONES;
            let slot = base;
            for (let i = 0; i < MAX_PORCIONES && usadas.has(slot); i++) {
                slot = (slot + 1) % MAX_PORCIONES;
            }
            usadas.add(slot);
            return `var(--viz-${slot + 1})`;
        };

        const data = visibles.map(g => ({ ...g, color: asignarColor(g.detalle) }));

        if (resto.length > 0) {
            const totalResto = resto.reduce((acc, g) => acc + g.count, 0);
            data.push({
                key: '__otros__',
                detalle: `Otros motivos (${resto.length})`,
                maestro: '',
                count: totalResto,
                color: 'var(--viz-7)',
                tickets: resto.flatMap(g => g.tickets),
                // Al desplegarlo se ve que motivos agrupa, no solo el total
                subgrupos: resto.map(g => ({
                    key: g.key,
                    detalle: g.detalle,
                    maestro: g.maestro,
                    count: g.count,
                    pct: (g.count / total) * 100,
                    tickets: g.tickets,
                })),
            });
        }
        sinMotivo.forEach(g => data.push({ ...g, color: 'var(--viz-neutral)' }));

        return {
            data: data.map(g => ({ ...g, pct: (g.count / total) * 100 })),
            total,
        };
    }, [allTickets, motivoColorIndex]);

    const ultimaPorTipo = useMemo(() => {
        const buscar = (tipo) => {
            const delTipo = tickets.filter(t => t.Tipo === tipo && t.CreatedAt);
            if (delTipo.length === 0) return null;

            const ticket = delTipo.reduce((masReciente, t) =>
                new Date(t.CreatedAt) > new Date(masReciente.CreatedAt) ? t : masReciente);

            // Dias corridos contando de medianoche a medianoche, para que "hoy"
            // sea 0 y "ayer" sea 1 sin importar la hora del registro.
            const dia = (v) => { const d = new Date(v); d.setHours(0, 0, 0, 0); return d; };
            const dias = Math.max(0, Math.round((dia(new Date()) - dia(ticket.CreatedAt)) / 86400000));

            return { ticket, dias };
        };
        return { Externa: buscar('Externa'), Interna: buscar('Interna') };
    }, [tickets]);

    // Planes sin cumplir ordenados por cercania al compromiso: primero los
    // vencidos, luego los que estan por vencer.
    const planesPorVencer = useMemo(() => {
        const dia = (v) => { const d = new Date(v); d.setHours(0, 0, 0, 0); return d; };
        const hoy = dia(new Date());

        return planes
            .filter(p => p.Estado !== 'Cumplido' && p.FechaCompromiso)
            .map(p => ({ ...p, restantes: Math.round((dia(p.FechaCompromiso) - hoy) / 86400000) }))
            // Se muestran los vencidos y los que vencen dentro de 15 dias
            .filter(p => p.restantes <= 15)
            .sort((a, b) => a.restantes - b.restantes);
    }, [planes]);

    const calcDias = (ticket) => {
        const start = new Date(ticket.CreatedAt);
        const isClosed = ticket.Estado === 'Cerrado' || ticket.Estado === 'Resuelto';
        const end = isClosed && ticket.ClosedAt ? new Date(ticket.ClosedAt) : new Date();
        return Math.floor((end - start) / (1000 * 60 * 60 * 24));
    };

    const getDiasBadge = (dias, estado) => {
        const isClosed = estado === 'Cerrado' || estado === 'Resuelto';
        if (isClosed) return 'text-emerald-400';
        if (dias >= 15) return 'text-red-400';
        if (dias >= 7) return 'text-amber-400';
        return 'text-sky-400';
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
            'En Progreso': 'bg-violet-500/10 text-violet-400 border-violet-500/20',
            'Resuelto': 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
            'Cerrado': 'bg-sky-500/10 text-sky-400 border-sky-500/20',
        };
        return map[estado] || 'bg-white/5 text-gray-400 border-white/10';
    };

    const navItems = [
        hasModule('dashboard') && { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        hasModule('pqrs_externas') && { id: 'externas', label: 'PQRS Externas', icon: Building2 },
        hasModule('pqrs_internas') && { id: 'internas', label: 'PQRS Internas', icon: Factory },
        hasModule('usuarios') && { id: 'usuarios', label: 'Usuarios', icon: Users },
        hasModule('configuracion') && { id: 'configuracion', label: 'Configuración', icon: Settings },
        hasModule('analisis') && { id: 'analisis', label: 'Análisis', icon: LineChart },
        hasModule('aprobaciones') && { id: 'aprobaciones', label: 'Aprobaciones', icon: ShieldCheck },
        hasModule('evidencias') && { id: 'evidencias', label: 'Registros y Evidencias', icon: FileImage },
        hasModule('base_capa') && { id: 'base_capa', label: 'Base Capa', icon: Layers },
        hasModule('bd_reclamos') && { id: 'bd_reclamos', label: 'BD Reclamos', icon: Database },
    ].filter(item => item && !MODULOS_OCULTOS.includes(item.id));

    const tabLabel = {
        dashboard: 'Vision General', externas: 'PQRS Externas', internas: 'PQRS Internas',
        usuarios: 'Gestion de Usuarios', configuracion: 'Configuración', analisis: 'Análisis',
        aprobaciones: 'Aprobaciones de Defectos',
        evidencias: 'Registros y Evidencias',
        base_capa: 'Base Capa — Planes de Acción de Auditorías',
        bd_reclamos: 'BD de Reclamos — Consolidado F-035',
    };

    // Distribution bar
    const distTotal = stats.total || 1;
    const distribution = [
        { label: 'Abiertos', count: stats.abiertos, color: 'bg-gray-500', pct: (stats.abiertos / distTotal * 100) },
        { label: 'En Revision', count: stats.enRevision, color: 'bg-slaWarning', pct: (stats.enRevision / distTotal * 100) },
        { label: 'En Progreso', count: stats.enProgreso, color: 'bg-violet-500', pct: (stats.enProgreso / distTotal * 100) },
        { label: 'Resueltos', count: stats.resueltos, color: 'bg-slaSafe', pct: (stats.resueltos / distTotal * 100) },
    ];

    const openForm = (tipo) => { setShowFormTipo(tipo); setShowForm(true); };

    const isListTab = activeTab === 'externas' || activeTab === 'internas';

    const sortedPendingTickets = useMemo(() => {
        const prioOrder = { Alta: 0, Media: 1, Baja: 2 };
        const pending = allTickets.filter(t => t.Estado !== 'Cerrado' && t.Estado !== 'Resuelto');
        return [...pending].sort((a, b) => {
            let cmp = 0;
            if (pendingSort.col === 'id') cmp = a.Id - b.Id;
            else if (pendingSort.col === 'titulo') cmp = a.Titulo.localeCompare(b.Titulo);
            else if (pendingSort.col === 'estado') cmp = (a.Estado || '').localeCompare(b.Estado || '');
            else if (pendingSort.col === 'prioridad') cmp = (prioOrder[a.Prioridad] ?? 9) - (prioOrder[b.Prioridad] ?? 9);
            else if (pendingSort.col === 'dias') cmp = calcDias(a) - calcDias(b);
            return pendingSort.dir === 'asc' ? cmp : -cmp;
        });
    }, [allTickets, pendingSort]);

    return (
        <div className="min-h-screen flex relative noise-overlay">
            <div className="mesh-bg"></div>
            <div className="bg-orb orb-blue"></div>
            <div className="bg-orb orb-orange"></div>
            <div className="bg-orb orb-purple"></div>

            {sidebarOpen && (
                <div className="fixed inset-0 bg-black/50 z-30 lg:hidden backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
            )}

            {/* Sidebar */}
            <aside className={`
                fixed lg:sticky top-0 left-0 h-screen w-[260px] z-40
                flex flex-col transition-transform duration-300
                ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
            `}>
                <div className="flex-1 flex flex-col sidebar-panel">
                    <div className="p-5 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center shadow-lg shadow-primary/20">
                            <img src="/logo-kos.png" alt="KOS COLOMBIA" className="h-7 brightness-0 invert" />
                        </div>
                        <div>
                            <h2 className="text-sm font-bold text-white leading-tight tracking-wide">PORTAL PQRS</h2>
                            <p className="text-[10px] text-primary font-semibold uppercase tracking-widest">KOS COLOMBIA</p>
                        </div>
                    </div>

                    <div className="mx-4 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent"></div>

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

            {/* Main Content */}
            <main className="flex-1 min-w-0 flex flex-col min-h-screen relative z-10">
                {/* En telefono los controles no caben junto al titulo: sumados
                    pedian mas ancho del que tiene la pantalla y lo aplastaban
                    todo. Por eso la cabecera se reparte en dos filas, y vuelve
                    a una sola desde tablet. */}
                <header className="sticky top-0 z-20 mx-2 sm:mx-3 mt-3 mb-1 px-3 sm:px-5 py-3 rounded-2xl glass flex flex-wrap items-center justify-between gap-2 sm:gap-4">
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
                        <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 hover:bg-white/10 rounded-xl transition-colors flex-shrink-0">
                            <Menu className="w-5 h-5 text-white" />
                        </button>
                        <div className="min-w-0 flex-1">
                            <h1 className="text-base sm:text-lg font-bold text-white truncate">{tabLabel[activeTab]}</h1>
                            <p className="text-xs text-textMuted hidden sm:block">
                                {new Date().toLocaleDateString('es-CO', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 sm:gap-3 w-full md:w-auto">
                        <button
                            onClick={toggleTheme}
                            title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                            className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-textMuted hover:text-white hover:border-primary/30 transition-colors flex-shrink-0"
                        >
                            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                        </button>
                        {activeTab === 'dashboard' && (
                            <div className="relative flex-1 min-w-0 md:flex-none">
                                <CalendarDays className="w-4 h-4 text-textMuted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <select
                                    value={selectedMonth}
                                    onChange={e => setSelectedMonth(e.target.value)}
                                    className="w-full min-w-0 pl-9 pr-8 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white appearance-none cursor-pointer hover:border-primary/30 transition-colors"
                                    style={{ background: 'rgba(255,255,255,0.05)' }}
                                >
                                    <option value="all" style={{ background: '#1e2d3d' }}>Todos los meses</option>
                                    {monthOptions.map(m => (
                                        <option key={m.value} value={m.value} style={{ background: '#1e2d3d' }}>{m.label}</option>
                                    ))}
                                </select>
                                <ChevronDown className="w-3.5 h-3.5 text-textDim absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            </div>
                        )}
                        {isListTab && (
                            <div className="relative flex-1 min-w-0 md:flex-none">
                                <Search className="w-4 h-4 text-textMuted absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    placeholder="Buscar ticket..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="pl-9 pr-4 py-2.5 bg-white/5 rounded-xl text-sm border border-white/10 text-white placeholder:text-textDim transition-all w-full md:w-48 md:focus:w-64"
                                />
                            </div>
                        )}
                        {isListTab && (
                            <button
                                onClick={() => setShowFilters(prev => !prev)}
                                title="Filtros"
                                className={`relative p-2.5 rounded-xl border transition-colors flex-shrink-0 ${showFilters ? 'bg-primary/20 text-primary border-primary/30' : 'bg-white/5 text-textMuted border-white/10 hover:text-white hover:border-primary/30'}`}
                            >
                                <SlidersHorizontal className="w-4 h-4" />
                                {activeFilterCount > 0 && (
                                    <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-primary text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                                        {activeFilterCount}
                                    </span>
                                )}
                            </button>
                        )}
                        {isListTab && user.roleId !== 4 && (
                            <button
                                onClick={() => openForm(activeTab === 'externas' ? 'Externa' : 'Interna')}
                                className="bg-gradient-to-r from-primary to-primary-dark text-white p-2.5 sm:pl-3 sm:pr-4 rounded-xl text-sm font-semibold hover:shadow-glow-blue transition-all flex items-center gap-2"
                            >
                                <Plus className="w-4 h-4" />
                                <span className="hidden sm:inline">Nueva {activeTab === 'externas' ? 'Externa' : 'Interna'}</span>
                            </button>
                        )}
                    </div>
                </header>

                <div className="flex-1 overflow-y-auto overflow-x-hidden px-3 pb-safe-nav lg:pb-6">

                    {/* Dashboard View */}
                    {activeTab === 'dashboard' && (
                        <div className="space-y-4">
                            <div className="relative rounded-2xl overflow-hidden p-6">
                                <div className="absolute inset-0 bg-gradient-to-r from-primary/20 via-primary/5 to-secondary/10 rounded-2xl"></div>
                                <div className="absolute inset-0 border border-primary/15 rounded-2xl"></div>
                                <div className="relative flex items-center justify-between">
                                    <div>
                                        <p className="text-sm text-primary font-semibold mb-1 flex items-center gap-2">
                                            <Zap className="w-4 h-4" /> Bienvenido de vuelta
                                        </p>
                                        <h2 className="text-2xl font-extrabold text-white">{user.name}</h2>
                                        <p className="text-textMuted text-sm mt-1 flex items-center gap-2 flex-wrap">
                                            {selectedMonth !== 'all' && (
                                                <span className="inline-flex items-center gap-1 text-primary font-semibold text-xs bg-primary/10 border border-primary/20 px-2 py-0.5 rounded-full">
                                                    <CalendarDays className="w-3 h-3" />
                                                    {monthOptions.find(m => m.value === selectedMonth)?.label}
                                                </span>
                                            )}
                                            {stats.altaPrioridad > 0
                                                ? `${stats.altaPrioridad} caso${stats.altaPrioridad > 1 ? 's' : ''} de alta prioridad pendiente${stats.altaPrioridad > 1 ? 's' : ''}`
                                                : 'No hay casos urgentes en este periodo'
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

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <UltimaPqrsCard
                                    titulo="PQRS Externas"
                                    icon={Building2}
                                    acento="primary"
                                    dato={ultimaPorTipo.Externa}
                                    onClick={id => setSelectedTicketId(id)}
                                />
                                <UltimaPqrsCard
                                    titulo="PQRS Internas"
                                    icon={Factory}
                                    acento="secondary"
                                    dato={ultimaPorTipo.Interna}
                                    onClick={id => setSelectedTicketId(id)}
                                />
                            </div>

                            <MonthlyTrendChart data={trendData} />

                            <MotivoDetalleChart
                                data={motivoDetalleData.data}
                                total={motivoDetalleData.total}
                                onTicketClick={setSelectedTicketId}
                                periodoLabel={selectedMonth === 'all'
                                    ? 'Todos los meses'
                                    : (monthOptions.find(m => m.value === selectedMonth)?.label || '')}
                            />

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                <EstadoBreakdownCard title="PQRS Externas" icon={Building2} iconColor="text-primary" total={statsExternas.total} porEstado={statsExternas.porEstado} />
                                <EstadoBreakdownCard title="PQRS Internas" icon={Factory} iconColor="text-secondary" total={statsInternas.total} porEstado={statsInternas.porEstado} />
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                                <div className="glass-card rounded-2xl p-5">
                                    <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
                                        <Activity className="w-4 h-4 text-primary" /> Distribucion
                                    </h3>
                                    <div className="flex h-3 rounded-full overflow-hidden bg-white/5 mb-4">
                                        {distribution.map((d, i) => d.pct > 0 && (
                                            <div key={i} className={`progress-segment ${d.color}`} style={{ width: `${d.pct}%` }}></div>
                                        ))}
                                    </div>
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

                                <div className="lg:col-span-2 glass-card rounded-2xl overflow-hidden">
                                    <div className="px-5 py-4 border-b border-white/5 flex items-center justify-between">
                                        <h3 className="text-sm font-bold text-white flex items-center gap-2">
                                            <AlarmClock className="w-4 h-4 text-slaWarning" /> Planes proximos a vencer
                                            {planesPorVencer.length > 0 && (
                                                <span className="ml-1 px-2 py-0.5 rounded-full bg-slaWarning/10 text-slaWarning text-[11px] font-bold border border-slaWarning/20">
                                                    {planesPorVencer.length}
                                                </span>
                                            )}
                                        </h3>
                                        {hasModule('analisis') && (
                                            <button
                                                onClick={() => setActiveTab('analisis')}
                                                className="text-xs text-primary hover:text-primary-light font-semibold flex items-center gap-1 transition-colors"
                                            >
                                                Ver todos <ArrowUpRight className="w-3 h-3" />
                                            </button>
                                        )}
                                    </div>
                                    <div className="divide-y divide-white/5">
                                        {planesPorVencer.slice(0, 5).map(p => {
                                            const vencido = p.restantes < 0;
                                            const tono = vencido ? 'text-red-400'
                                                : p.restantes <= 3 ? 'text-slaWarning'
                                                    : 'text-sky-400';
                                            const etiqueta = vencido
                                                ? `${Math.abs(p.restantes)} d vencido`
                                                : p.restantes === 0 ? 'vence hoy'
                                                    : `faltan ${p.restantes} d`;
                                            return (
                                                <div
                                                    key={p.Id}
                                                    onClick={() => { setPlanAGestionar(p.Id); setActiveTab('analisis'); }}
                                                    className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors cursor-pointer group"
                                                >
                                                    <div className="flex items-center gap-3.5 flex-1 min-w-0">
                                                        <div className={`w-2 h-2 rounded-full flex-shrink-0 ${vencido ? 'bg-slaDanger sla-pulse' : p.restantes <= 3 ? 'bg-slaWarning' : 'bg-primary/40'}`}></div>
                                                        <div className="flex-1 min-w-0">
                                                            <p className="text-sm font-semibold text-white group-hover:text-primary transition-colors truncate">
                                                                {p.Que}
                                                            </p>
                                                            <p className="text-xs text-textDim mt-0.5 truncate">
                                                                {p.Quien} &middot; Compromiso: {new Date(p.FechaCompromiso).toLocaleDateString()}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="text-right flex-shrink-0">
                                                        <span className={`text-xs font-bold ${tono}`}>{etiqueta}</span>
                                                        <p className="text-[10px] text-textDim">{p.Estado}</p>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                        {planesPorVencer.length === 0 && (
                                            <div className="px-5 py-12 text-center">
                                                <CheckCircle2 className="w-10 h-10 text-slaSafe mx-auto mb-3 opacity-60" />
                                                <p className="text-textMuted text-sm">Ningun plan proximo a vencer</p>
                                                <p className="text-textDim text-xs mt-1">Se avisa aqui desde 15 dias antes del compromiso</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                            {/* Registros Pendientes */}
                            {sortedPendingTickets.length > 0 && (
                                <div className="glass-card rounded-2xl overflow-hidden">
                                    <div className="px-5 py-4 border-b border-white/5 flex items-center justify-between">
                                        <h3 className="text-sm font-bold text-white flex items-center gap-2">
                                            <Clock className="w-4 h-4 text-slaWarning" /> Registros Pendientes
                                            <span className="ml-1 px-2 py-0.5 rounded-full bg-slaWarning/10 text-slaWarning text-[11px] font-bold border border-slaWarning/20">
                                                {sortedPendingTickets.length}
                                            </span>
                                        </h3>
                                        {hasModule('pqrs_externas') && (
                                            <button
                                                onClick={() => setActiveTab('externas')}
                                                className="text-xs text-primary hover:text-primary-light font-semibold flex items-center gap-1 transition-colors"
                                            >
                                                Ver todos <ArrowUpRight className="w-3 h-3" />
                                            </button>
                                        )}
                                    </div>
                                    {/* CARDS — solo móvil */}
                                    <div className="sm:hidden divide-y divide-white/[0.04]">
                                        {sortedPendingTickets.map(t => (
                                            <div
                                                key={t.Id}
                                                onClick={() => setSelectedTicketId(t.Id)}
                                                className="px-4 py-3.5 flex items-start gap-3 cursor-pointer hover:bg-white/[0.03] active:bg-white/[0.05] transition-colors"
                                            >
                                                <div className={`w-2 h-2 rounded-full flex-shrink-0 mt-1.5 ${getSlaIndicator(t.Prioridad, t.Estado)}`} />
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center gap-2 mb-1">
                                                        <span className="text-primary font-mono text-xs font-bold">{ticketCode(t)}</span>
                                                        <p className="text-sm font-semibold text-white truncate">{t.Titulo}</p>
                                                    </div>
                                                    <p className="text-xs text-textDim">{t.Prioridad} · {calcDias(t)}d abierto</p>
                                                </div>
                                                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border flex-shrink-0 ${estadoBadge(t.Estado)}`}>{t.Estado}</span>
                                            </div>
                                        ))}
                                    </div>
                                    {/* TABLA — tablet/desktop */}
                                    <div className="hidden sm:block overflow-x-auto">
                                        <table className="w-full text-left">
                                            <thead>
                                                <tr className="border-b border-white/5">
                                                    {[
                                                        { col: 'id', label: 'ID' },
                                                        { col: 'titulo', label: 'Titulo' },
                                                        { col: 'estado', label: 'Estado' },
                                                        { col: 'prioridad', label: 'Prioridad' },
                                                        { col: 'dias', label: 'Dias Abierto' },
                                                    ].map(({ col, label }) => (
                                                        <th
                                                            key={col}
                                                            onClick={() => togglePendingSort(col)}
                                                            className="px-5 py-3 text-[11px] font-bold uppercase tracking-widest cursor-pointer select-none hover:text-white transition-colors text-textDim"
                                                        >
                                                            <span className="flex items-center gap-1">
                                                                {label}
                                                                <span className="opacity-60">
                                                                    {pendingSort.col === col ? (pendingSort.dir === 'asc' ? '▲' : '▼') : '⇅'}
                                                                </span>
                                                            </span>
                                                        </th>
                                                    ))}
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-white/[0.03]">
                                                {sortedPendingTickets.map(t => (
                                                    <tr
                                                        key={t.Id}
                                                        onClick={() => setSelectedTicketId(t.Id)}
                                                        className="hover:bg-white/[0.03] transition-colors cursor-pointer group"
                                                    >
                                                        <td className="px-5 py-3 text-sm font-bold text-primary font-mono">{ticketCode(t)}</td>
                                                        <td className="px-5 py-3 text-sm font-medium text-textMain max-w-xs truncate group-hover:text-white transition-colors" title={t.Titulo}>
                                                            {t.Titulo}
                                                        </td>
                                                        <td className="px-5 py-3">
                                                            <span className={`px-3 py-1 rounded-full text-[11px] font-semibold border ${estadoBadge(t.Estado)}`}>
                                                                {t.Estado}
                                                            </span>
                                                        </td>
                                                        <td className="px-5 py-3">
                                                            <div className="flex items-center gap-2">
                                                                <div className={`w-2 h-2 rounded-full ${getSlaIndicator(t.Prioridad, t.Estado)}`}></div>
                                                                <span className="text-xs font-semibold text-textMuted">{t.Prioridad}</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-5 py-3">
                                                            <span className={`text-sm font-bold ${getDiasBadge(calcDias(t), t.Estado)}`}>
                                                                {calcDias(t)} día{calcDias(t) !== 1 ? 's' : ''}
                                                            </span>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* List Views (Externas / Internas) */}
                    {isListTab && showFilters && (
                        <div className="glass-card rounded-2xl p-4 mb-3 flex flex-wrap items-end gap-3 relative z-30">
                            {activeTab === 'externas' && (
                                <div className="min-w-[180px]">
                                    <label className="block text-[10px] text-textDim uppercase tracking-widest font-bold mb-1">Cliente</label>
                                    <FilterSelect
                                        value={filterCliente}
                                        options={clienteOptions}
                                        onChange={setFilterCliente}
                                        allLabel="Todos los clientes"
                                        clearTitle="Quitar filtro de cliente"
                                    />
                                </div>
                            )}

                            {activeTab === 'externas' && (
                                <div className="min-w-[180px]">
                                    <label className="block text-[10px] text-textDim uppercase tracking-widest font-bold mb-1">Tipo de solicitud</label>
                                    <FilterSelect
                                        value={filterTipoSolicitud}
                                        options={tipoSolicitudOptions}
                                        onChange={setFilterTipoSolicitud}
                                        allLabel="Todos los tipos"
                                        clearTitle="Quitar filtro de tipo de solicitud"
                                    />
                                </div>
                            )}

                            {activeTab === 'internas' && (
                                <div className="min-w-[180px]">
                                    <label className="block text-[10px] text-textDim uppercase tracking-widest font-bold mb-1">Area</label>
                                    <FilterSelect
                                        value={filterArea}
                                        options={areaOptions}
                                        onChange={setFilterArea}
                                        allLabel="Todas las areas"
                                        clearTitle="Quitar filtro de area"
                                    />
                                </div>
                            )}

                            <div className="min-w-[200px] relative" ref={estadoDropdownRef}>
                                <label className="block text-[10px] text-textDim uppercase tracking-widest font-bold mb-1">Estado</label>
                                <button
                                    type="button"
                                    onClick={() => setEstadoDropdownOpen(prev => !prev)}
                                    className="w-full flex items-center justify-between gap-2 px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white hover:border-primary/30 transition-colors"
                                >
                                    <span className={filterEstados.length ? 'text-white' : 'text-textDim'}>
                                        {filterEstados.length === 0
                                            ? 'Todos los estados'
                                            : `${filterEstados.length} seleccionado${filterEstados.length > 1 ? 's' : ''}`}
                                    </span>
                                    <ChevronDown className="w-3.5 h-3.5 text-textDim flex-shrink-0" />
                                </button>
                                {estadoDropdownOpen && (
                                    <div className="absolute z-30 mt-1 w-full popover-solid border border-white/10 rounded-xl p-2 space-y-0.5 shadow-xl max-h-64 overflow-y-auto">
                                        {ESTADOS.map(estado => (
                                            <label
                                                key={estado}
                                                className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/5 cursor-pointer text-sm text-textMuted"
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={filterEstados.includes(estado)}
                                                    onChange={() => toggleFilterEstado(estado)}
                                                    className="rounded border-white/20 bg-white/5 text-primary focus:ring-primary/50"
                                                />
                                                {estado}
                                            </label>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div>
                                <label className="block text-[10px] text-textDim uppercase tracking-widest font-bold mb-1">Desde</label>
                                <input
                                    type="date"
                                    value={filterFechaDesde}
                                    onChange={e => setFilterFechaDesde(e.target.value)}
                                    className="px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white"
                                />
                            </div>
                            <div>
                                <label className="block text-[10px] text-textDim uppercase tracking-widest font-bold mb-1">Hasta</label>
                                <input
                                    type="date"
                                    value={filterFechaHasta}
                                    onChange={e => setFilterFechaHasta(e.target.value)}
                                    className="px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white"
                                />
                            </div>

                            {activeFilterCount > 0 && (
                                <button
                                    onClick={clearFilters}
                                    className="px-3 py-2.5 text-xs text-textDim hover:text-white bg-white/5 hover:bg-white/10 rounded-xl transition-colors"
                                >
                                    Limpiar filtros
                                </button>
                            )}
                        </div>
                    )}

                    {isListTab && (
                        <div className="glass-card rounded-2xl overflow-hidden">
                            {/* CARDS — solo móvil */}
                            <div className="sm:hidden divide-y divide-white/[0.04]">
                                {loading ? (
                                    <div className="px-5 py-12 text-center">
                                        <div className="flex items-center justify-center gap-3">
                                            <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                                            <span className="text-textMuted text-sm">Cargando registros...</span>
                                        </div>
                                    </div>
                                ) : filteredTickets.length === 0 ? (
                                    <div className="px-5 py-12 text-center text-textMuted text-sm">
                                        No hay registros encontrados.
                                    </div>
                                ) : (
                                    filteredTickets.map(ticket => (
                                        <div
                                            key={ticket.Id}
                                            onClick={() => setSelectedTicketId(ticket.Id)}
                                            className="px-4 py-3.5 flex items-start gap-3 cursor-pointer hover:bg-white/[0.03] active:bg-white/[0.05] transition-colors"
                                        >
                                            <div className={`w-2 h-2 rounded-full flex-shrink-0 mt-1.5 ${getSlaIndicator(ticket.Prioridad, ticket.Estado)}`} />
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className="text-primary font-mono text-xs font-bold">{ticketCode(ticket)}</span>
                                                    <p className="text-sm font-semibold text-white truncate">{ticket.Titulo}</p>
                                                </div>
                                                <p className="text-xs text-textDim truncate">
                                                    {activeTab === 'externas' ? (ticket.Cliente_Nombre || '—') : (ticket.AreaDetecta || '—')}
                                                    {' · '}{new Date(ticket.CreatedAt).toLocaleDateString()}
                                                </p>
                                            </div>
                                            <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                                                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${estadoBadge(ticket.Estado)}`}>{ticket.Estado}</span>
                                                <span className={`text-xs font-bold ${getDiasBadge(calcDias(ticket), ticket.Estado)}`}>{calcDias(ticket)}d</span>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                            {/* TABLA — tablet/desktop */}
                            <div className="hidden sm:block overflow-x-auto">
                                <table className="w-full text-left">
                                    <thead>
                                        <tr className="border-b border-white/5">
                                            <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">ID</th>
                                            <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">
                                                {activeTab === 'externas' ? 'Cliente' : 'Area'}
                                            </th>
                                            <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Titulo</th>
                                            <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Estado</th>
                                            <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Prioridad</th>
                                            <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Fecha</th>
                                            <th className="px-5 py-4 text-[11px] font-bold text-textDim uppercase tracking-widest">Dias</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-white/[0.03]">
                                        {loading ? (
                                            <tr>
                                                <td colSpan="7" className="px-5 py-12 text-center">
                                                    <div className="flex items-center justify-center gap-3">
                                                        <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                                                        <span className="text-textMuted text-sm">Cargando registros...</span>
                                                    </div>
                                                </td>
                                            </tr>
                                        ) : filteredTickets.length === 0 ? (
                                            <tr>
                                                <td colSpan="7" className="px-5 py-12 text-center text-textMuted text-sm">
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
                                                    <td className="px-5 py-4 text-sm font-bold text-primary font-mono">{ticketCode(ticket)}</td>
                                                    <td className="px-5 py-4 text-sm text-textMuted">
                                                        {activeTab === 'externas'
                                                            ? (ticket.Cliente_Nombre || <span className="text-textDim italic">—</span>)
                                                            : (ticket.AreaDetecta || <span className="text-textDim italic">—</span>)
                                                        }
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
                                                    <td className="px-5 py-4">
                                                        <span className={`text-sm font-bold ${getDiasBadge(calcDias(ticket), ticket.Estado)}`}>
                                                            {calcDias(ticket)} d
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Usuarios Admin */}
                    {activeTab === 'usuarios' && <UsersAdmin />}

                    {/* Configuracion */}
                    {activeTab === 'configuracion' && <Configuracion user={user} />}

                    {/* Analisis - placeholder */}
                    {activeTab === 'aprobaciones' && <Aprobaciones user={user} />}

                    {activeTab === 'evidencias' && <Evidencias user={user} />}

                    {activeTab === 'analisis' && (
                        <PlanesDeAccion
                            user={user}
                            planInicial={planAGestionar}
                            onPlanInicialAbierto={() => setPlanAGestionar(null)}
                        />
                    )}

                    {activeTab === 'base_capa' && <BaseCapa user={user} />}

                    {activeTab === 'bd_reclamos' && <BdReclamos onOpenTicket={setSelectedTicketId} />}
                </div>
            </main>

            {showForm && (
                <PqrsForm
                    tipoDefault={showFormTipo}
                    onClose={() => setShowForm(false)}
                    onSuccess={(data) => {
                        setShowForm(false);
                        fetchTickets();
                        if (data?.codigo) alert(`PQRS ${data.codigo} creada exitosamente`);
                    }}
                />
            )}
            {selectedTicketId && (
                <PqrsDetail
                    ticketId={selectedTicketId}
                    user={user}
                    onClose={() => setSelectedTicketId(null)}
                    onUpdate={fetchTickets}
                    onGestionarPlan={(planId) => { setPlanAGestionar(planId); setActiveTab('analisis'); }}
                />
            )}
            <BottomNav navItems={navItems} activeTab={activeTab} setActiveTab={setActiveTab} />
        </div>
    );
};

// Ultima PQRS registrada de un tipo y cuantos dias han pasado desde entonces.
const UltimaPqrsCard = ({ titulo, icon, acento, dato, onClick }) => {
    // Igual que EstadoBreakdownCard: el componente se asigna a una variable en
    // mayuscula, que es lo que la regla no-unused-vars del proyecto reconoce.
    const Icon = icon;
    const color = acento === 'primary' ? 'text-primary' : 'text-secondary';
    const fondo = acento === 'primary' ? 'bg-primary/10' : 'bg-secondary/10';

    // El numero cambia de color cuando lleva mucho sin reclamos: es una buena
    // noticia, y conviene que se lea distinto de un dato cualquiera.
    const tono = !dato ? 'text-textDim'
        : dato.dias >= 30 ? 'text-emerald-400'
            : dato.dias >= 8 ? 'text-sky-400'
                : 'text-white';

    return (
        <div className="glass-card rounded-2xl p-5">
            <h3 className="text-[10px] font-bold text-textDim uppercase tracking-widest flex items-center gap-2 mb-4">
                <span className={`w-6 h-6 rounded-lg ${fondo} flex items-center justify-center`}>
                    <Icon className={`w-3.5 h-3.5 ${color}`} />
                </span>
                {titulo}
            </h3>

            {!dato ? (
                <p className="text-sm text-textDim italic">Aun no hay PQRS registradas</p>
            ) : (
                <>
                    {/* La fecha y el contador comparten fila; el ticket va en una
                        linea propia debajo. Con los tres en la misma fila, un
                        titulo largo terminaba encima del numero. */}
                    <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                            <p className="text-[11px] font-bold text-textMuted uppercase tracking-[0.15em] mb-1.5">
                                Ultima registrada
                            </p>
                            <p className="text-lg font-bold text-white leading-tight">
                                {new Date(dato.ticket.CreatedAt).toLocaleDateString('es-CO', {
                                    day: '2-digit', month: 'long', year: 'numeric',
                                })}
                            </p>
                        </div>

                        <div className="text-right flex-shrink-0">
                            <p className={`text-4xl font-extrabold tabular-nums leading-none ${tono}`}>{dato.dias}</p>
                            <p className="text-[11px] font-bold text-textMuted uppercase tracking-[0.15em] mt-1.5">
                                {dato.dias === 1 ? 'dia' : 'dias'} sin PQRS
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => onClick?.(dato.ticket.Id)}
                        className="mt-4 pt-3 border-t border-white/5 w-full flex items-baseline gap-2 text-left group"
                    >
                        <span className={`text-[11px] font-mono font-bold flex-shrink-0 whitespace-nowrap ${color}`}>
                            {ticketCode(dato.ticket)}
                        </span>
                        <span className="text-[11px] text-textDim truncate group-hover:text-white transition-colors">
                            {dato.ticket.Titulo}
                        </span>
                    </button>
                </>
            )}
        </div>
    );
};

const ESTADO_DOT = {
    'Abierto': 'bg-gray-400',
    'En Revision': 'bg-amber-400',
    'En Progreso': 'bg-violet-400',
    'Resuelto': 'bg-emerald-400',
    'Cerrado': 'bg-sky-400',
};

const EstadoBreakdownCard = ({ title, icon, iconColor, total, porEstado }) => {
    const Icon = icon;
    return (
        <div className="glass-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Icon className={`w-4 h-4 ${iconColor}`} /> {title}
                </h3>
                <span className="text-xs font-bold text-textMuted bg-white/5 px-2.5 py-1 rounded-full">{total} total</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {ESTADOS.map(estado => (
                    <div key={estado} className="rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2.5">
                        <div className="flex items-center gap-1.5 mb-1">
                            <span className={`w-2 h-2 rounded-full flex-shrink-0 ${ESTADO_DOT[estado]}`}></span>
                            <span className="text-[10px] text-textDim font-semibold uppercase tracking-wide truncate">{estado}</span>
                        </div>
                        <p className="text-lg font-extrabold text-white">{porEstado[estado] || 0}</p>
                    </div>
                ))}
            </div>
        </div>
    );
};

// Selector con busqueda: se escribe libremente y la lista se filtra por
// palabras clave, en vez de obligar a recorrer un <select> largo.
const FilterSelect = ({ value, options, onChange, allLabel, clearTitle }) => {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const boxRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (boxRef.current && !boxRef.current.contains(e.target)) {
                setOpen(false);
                setQuery('');
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Cada palabra escrita debe aparecer en el nombre, en cualquier orden, sin
    // que tildes ni espacios de mas estorben (ver fold en SearchableSelect).
    const filtered = useMemo(() => {
        const words = vizFold(query).split(' ').filter(Boolean);
        if (!words.length) return options;
        return options.filter(c => {
            const name = vizFold(c);
            return words.every(w => name.includes(w));
        });
    }, [options, query]);

    const select = (cliente) => {
        onChange(cliente);
        setQuery('');
        setOpen(false);
    };

    return (
        <div className="relative" ref={boxRef}>
            <div className="relative">
                <input
                    type="text"
                    value={open ? query : (value || '')}
                    onChange={e => { setQuery(e.target.value); setOpen(true); }}
                    onFocus={() => { setOpen(true); setQuery(''); }}
                    placeholder={value || allLabel}
                    className="w-full pl-3 pr-8 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-textDim"
                    onKeyDown={e => {
                        if (e.key === 'Escape') { setOpen(false); setQuery(''); e.target.blur(); }
                        if (e.key === 'Enter' && open && filtered.length > 0) { e.preventDefault(); select(filtered[0]); }
                    }}
                />
                {value ? (
                    <button
                        type="button"
                        onClick={() => { onChange(''); setQuery(''); }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-textDim hover:text-white transition-colors"
                        title={clearTitle}
                    >
                        <X className="w-3.5 h-3.5" />
                    </button>
                ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-textDim absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                )}
            </div>

            {open && (
                <div className="absolute z-30 mt-1 w-full popover-solid border border-white/10 rounded-xl p-1.5 shadow-xl max-h-64 overflow-y-auto">
                    <button
                        type="button"
                        onClick={() => select('')}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-sm hover:bg-white/5 transition-colors ${value ? 'text-textDim' : 'text-primary font-semibold'}`}
                    >
                        {allLabel}
                    </button>
                    {filtered.map(c => (
                        <button
                            key={c}
                            type="button"
                            onClick={() => select(c)}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-sm break-words hover:bg-white/5 transition-colors ${c === value ? 'text-primary font-semibold' : 'text-textMuted'}`}
                        >
                            {c}
                        </button>
                    ))}
                    {filtered.length === 0 && (
                        <p className="px-2.5 py-2 text-xs text-textDim">Sin coincidencias</p>
                    )}
                </div>
            )}
        </div>
    );
};

export default Dashboard;
