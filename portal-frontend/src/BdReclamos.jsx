import { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import {
    Search, SlidersHorizontal, Download, Database, ExternalLink,
    ChevronDown, ChevronRight, CalendarDays, Clock
} from 'lucide-react';

const API = '/api';
const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

const ESTADOS = ['Abierto', 'En Revision', 'En Progreso', 'Resuelto', 'Cerrado'];

// Las columnas son las de la hoja BD_RECLAMOS del F-035, en el mismo orden.
// `campo` es lo que devuelve /api/bd-reclamos y `clase` esconde las columnas
// secundarias en pantallas pequenas.
const COLUMNAS = [
    { titulo: 'CONSECUTIVO', campo: 'Codigo' },
    { titulo: 'FECHA RECEP', campo: 'FechaRecepcion', tipo: 'fecha' },
    { titulo: 'DÍA', campo: 'Dia', clase: 'hidden 2xl:table-cell' },
    { titulo: 'MES', campo: 'Mes', clase: 'hidden 2xl:table-cell' },
    { titulo: 'AÑO', campo: 'Anio', clase: 'hidden 2xl:table-cell' },
    { titulo: 'CLIENTE', campo: 'Cliente', ancho: 'max-w-[200px]' },
    { titulo: 'REFERENCIA', campo: 'Referencia', clase: 'hidden lg:table-cell' },
    { titulo: 'MARCA', campo: 'Marca', clase: 'hidden xl:table-cell' },
    { titulo: 'FUENTE', campo: 'Fuente', clase: 'hidden xl:table-cell' },
    { titulo: 'TIPO ACCIÓN', campo: 'TipoAccion', clase: 'hidden lg:table-cell' },
    { titulo: 'TIPO DEFECTO', campo: 'TipoDefecto', clase: 'hidden md:table-cell', ancho: 'max-w-[150px]' },
    { titulo: 'DESCRIPCIÓN RECLAMO', campo: 'DescripcionReclamo', clase: 'hidden xl:table-cell', ancho: 'max-w-[240px]' },
    { titulo: 'CAUSA RAIZ', campo: 'CausaRaiz', clase: 'hidden 2xl:table-cell', ancho: 'max-w-[240px]' },
    { titulo: 'PLAN ACCION', campo: 'PlanAccion', clase: 'hidden 2xl:table-cell', ancho: 'max-w-[240px]' },
    { titulo: 'RESPONSABLE', campo: 'Responsable', clase: 'hidden 2xl:table-cell', ancho: 'max-w-[160px]' },
    { titulo: 'FECHA RESPUESTA', campo: 'FechaRespuesta', tipo: 'fecha', clase: 'hidden lg:table-cell' },
    { titulo: 'DÍAS RESPUESTA', campo: 'DiasRespuesta', clase: 'hidden md:table-cell' },
    { titulo: 'ESTADO', campo: 'Estado' },
];

// Las fechas llegan como fecha pura (medianoche UTC); se leen en UTC para que
// no se corran un dia al pintarlas.
const fmtFecha = (v) => v
    ? new Date(v).toLocaleDateString('es-CO', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' })
    : '';

const fmtCelda = (row, col) => {
    const v = row[col.campo];
    if (v === null || v === undefined || v === '') return '';
    if (col.tipo === 'fecha') return fmtFecha(v);
    return String(v);
};

const estadoBadge = (estado) => {
    const map = {
        'Abierto': 'bg-white/5 text-gray-300 border-white/15',
        'En Revision': 'bg-amber-500/10 text-amber-400 border-amber-500/20',
        'En Progreso': 'bg-violet-500/10 text-violet-400 border-violet-500/20',
        'Resuelto': 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
        'Cerrado': 'bg-sky-500/10 text-sky-400 border-sky-500/20',
    };
    return map[estado] || 'bg-white/5 text-gray-400 border-white/10';
};

// Excel abre bien el punto y coma como separador en la configuracion regional
// de Colombia; el BOM evita que las tildes salgan rotas.
const descargarCsv = (rows) => {
    const escapar = (valor) => {
        const texto = valor === null || valor === undefined ? '' : String(valor);
        return `"${texto.replace(/"/g, '""')}"`;
    };
    const lineas = [COLUMNAS.map(c => escapar(c.titulo)).join(';')];
    rows.forEach(row => {
        lineas.push(COLUMNAS.map(col => escapar(
            col.tipo === 'fecha' ? fmtFecha(row[col.campo]) : row[col.campo]
        )).join(';'));
    });

    const blob = new Blob(['﻿' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BD_RECLAMOS_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
};

const BdReclamos = ({ onOpenTicket }) => {
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);

    const [search, setSearch] = useState('');
    const [filterTipo, setFilterTipo] = useState('');
    const [filterEstado, setFilterEstado] = useState('');
    const [filterAnio, setFilterAnio] = useState('');
    const [fechaDesde, setFechaDesde] = useState('');
    const [fechaHasta, setFechaHasta] = useState('');
    const [showFilters, setShowFilters] = useState(false);
    const [expandido, setExpandido] = useState(null);

    const activeFilterCount = [filterTipo, filterEstado, filterAnio, fechaDesde, fechaHasta].filter(Boolean).length;

    useEffect(() => {
        const t = setTimeout(() => {
            const cargar = async () => {
                setLoading(true);
                try {
                    const params = new URLSearchParams();
                    if (search) params.append('search', search);
                    if (filterTipo) params.append('tipo', filterTipo);
                    if (filterEstado) params.append('estado', filterEstado);
                    if (filterAnio) params.append('anio', filterAnio);
                    if (fechaDesde) params.append('fechaDesde', fechaDesde);
                    if (fechaHasta) params.append('fechaHasta', fechaHasta);
                    const res = await axios.get(`${API}/bd-reclamos?${params}`, { headers: authHeaders() });
                    setRows(res.data);
                } catch (e) {
                    console.error(e);
                    setRows([]);
                } finally {
                    setLoading(false);
                }
            };
            cargar();
        }, 300);
        return () => clearTimeout(t);
    }, [search, filterTipo, filterEstado, filterAnio, fechaDesde, fechaHasta]);

    // Los anios disponibles salen de lo que ya se trajo; el filtro por anio
    // vuelve a consultar, asi que se conserva el que este seleccionado.
    const [anios, setAnios] = useState([]);
    useEffect(() => {
        const vistos = new Set(rows.map(r => r.Anio).filter(Boolean));
        setAnios(prev => [...new Set([...prev, ...vistos])].sort((a, b) => b - a));
    }, [rows]);

    const resumen = useMemo(() => {
        const conRespuesta = rows.filter(r => r.DiasRespuesta !== null && r.DiasRespuesta !== undefined);
        const promedio = conRespuesta.length
            ? Math.round(conRespuesta.reduce((s, r) => s + r.DiasRespuesta, 0) / conRespuesta.length)
            : null;
        return {
            total: rows.length,
            cerrados: rows.filter(r => r.Estado === 'Cerrado' || r.Estado === 'Resuelto').length,
            abiertos: rows.filter(r => r.Estado !== 'Cerrado' && r.Estado !== 'Resuelto').length,
            promedio,
        };
    }, [rows]);

    return (
        <div className="flex flex-col gap-4">
            {/* Barra de acciones */}
            <div className="flex items-center gap-3 flex-wrap">
                <div className="relative flex-1 min-w-[180px]">
                    <Search className="w-4 h-4 text-textMuted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        placeholder="Buscar cliente, referencia, defecto, causa..."
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        className="w-full pl-9 pr-4 py-2.5 bg-white/5 rounded-xl text-sm border border-white/10 text-white placeholder:text-textDim focus:outline-none focus:border-primary/40 transition-colors"
                    />
                </div>
                <button
                    onClick={() => setShowFilters(p => !p)}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm border transition-colors ${showFilters || activeFilterCount > 0 ? 'bg-primary/15 border-primary/30 text-primary' : 'bg-white/5 border-white/10 text-white/60 hover:text-white'}`}
                >
                    <SlidersHorizontal className="w-4 h-4" />
                    {activeFilterCount > 0 && <span className="bg-primary text-white text-xs w-4 h-4 rounded-full flex items-center justify-center font-bold">{activeFilterCount}</span>}
                </button>
                <button
                    onClick={() => descargarCsv(rows)}
                    disabled={rows.length === 0}
                    className="bg-gradient-to-r from-primary to-primary-dark text-white px-4 py-2.5 rounded-xl text-sm font-semibold hover:shadow-glow-blue transition-all flex items-center gap-2 disabled:opacity-40"
                >
                    <Download className="w-4 h-4" />
                    <span className="hidden sm:inline">Exportar a Excel</span>
                </button>
            </div>

            {/* Filtros */}
            {showFilters && (
                <div className="glass-card rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
                    <div>
                        <label className="text-xs text-textMuted mb-1 block">Tipo</label>
                        <select value={filterTipo} onChange={e => setFilterTipo(e.target.value)}
                            className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                            <option value="" style={{ background: '#1e2d3d' }}>Todas</option>
                            <option value="Externa" style={{ background: '#1e2d3d' }}>Externas (cliente)</option>
                            <option value="Interna" style={{ background: '#1e2d3d' }}>Internas</option>
                        </select>
                    </div>
                    <div>
                        <label className="text-xs text-textMuted mb-1 block">Estado</label>
                        <select value={filterEstado} onChange={e => setFilterEstado(e.target.value)}
                            className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                            <option value="" style={{ background: '#1e2d3d' }}>Todos</option>
                            {ESTADOS.map(e => <option key={e} value={e} style={{ background: '#1e2d3d' }}>{e}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="text-xs text-textMuted mb-1 block">Año</label>
                        <select value={filterAnio} onChange={e => setFilterAnio(e.target.value)}
                            className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                            <option value="" style={{ background: '#1e2d3d' }}>Todos</option>
                            {anios.map(a => <option key={a} value={a} style={{ background: '#1e2d3d' }}>{a}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="text-xs text-textMuted mb-1 block">Recibido desde</label>
                        <input type="date" value={fechaDesde} onChange={e => setFechaDesde(e.target.value)}
                            className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white" />
                    </div>
                    <div>
                        <label className="text-xs text-textMuted mb-1 block">Recibido hasta</label>
                        <input type="date" value={fechaHasta} onChange={e => setFechaHasta(e.target.value)}
                            className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white" />
                    </div>
                </div>
            )}

            {/* Resumen */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="glass-card rounded-xl px-4 py-3">
                    <p className="text-[10px] text-textDim uppercase tracking-widest font-semibold">Reclamos</p>
                    <p className="text-xl font-bold text-white mt-0.5">{resumen.total}</p>
                </div>
                <div className="glass-card rounded-xl px-4 py-3">
                    <p className="text-[10px] text-textDim uppercase tracking-widest font-semibold">Cerrados / resueltos</p>
                    <p className="text-xl font-bold text-emerald-400 mt-0.5">{resumen.cerrados}</p>
                </div>
                <div className="glass-card rounded-xl px-4 py-3">
                    <p className="text-[10px] text-textDim uppercase tracking-widest font-semibold">En gestión</p>
                    <p className="text-xl font-bold text-amber-400 mt-0.5">{resumen.abiertos}</p>
                </div>
                <div className="glass-card rounded-xl px-4 py-3">
                    <p className="text-[10px] text-textDim uppercase tracking-widest font-semibold flex items-center gap-1">
                        <Clock className="w-3 h-3" /> Días respuesta (prom.)
                    </p>
                    <p className="text-xl font-bold text-white mt-0.5">{resumen.promedio ?? '—'}</p>
                </div>
            </div>

            {/* Tabla */}
            <div className="glass-card rounded-2xl overflow-hidden">
                {loading ? (
                    <div className="p-12 text-center text-textMuted text-sm">Cargando base de reclamos...</div>
                ) : rows.length === 0 ? (
                    <div className="p-12 text-center">
                        <Database className="w-10 h-10 text-textDim mx-auto mb-3" />
                        <p className="text-textMuted text-sm">No hay reclamos con estos filtros.</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-white/5">
                                    <th className="px-2 py-3"></th>
                                    {COLUMNAS.map(col => (
                                        <th key={col.titulo}
                                            className={`text-left px-3 py-3 text-[10px] text-textDim font-semibold uppercase tracking-wider whitespace-nowrap ${col.clase || ''}`}>
                                            {col.titulo}
                                        </th>
                                    ))}
                                    <th className="px-3 py-3"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {rows.map(row => {
                                    const abierto = expandido === row.TicketId;
                                    return [
                                        <tr
                                            key={row.TicketId}
                                            className={`hover:bg-white/3 transition-colors cursor-pointer ${abierto ? 'bg-primary/5' : ''}`}
                                            onClick={() => setExpandido(abierto ? null : row.TicketId)}
                                        >
                                            <td className="px-2 py-3 text-textDim">
                                                {abierto ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                                            </td>
                                            {COLUMNAS.map(col => (
                                                <td key={col.titulo}
                                                    className={`px-3 py-3 align-top ${col.clase || ''} ${col.campo === 'Codigo' ? 'font-semibold text-white whitespace-nowrap' : 'text-white/70'}`}>
                                                    {col.campo === 'Estado' ? (
                                                        <span className={`inline-flex items-center text-xs px-2 py-0.5 rounded-full border whitespace-nowrap ${estadoBadge(row.Estado)}`}>
                                                            {row.Estado}
                                                        </span>
                                                    ) : (
                                                        <div className={`text-xs ${col.ancho || ''} ${col.ancho ? 'truncate' : 'whitespace-nowrap'}`}>
                                                            {fmtCelda(row, col) || <span className="text-textDim">—</span>}
                                                        </div>
                                                    )}
                                                </td>
                                            ))}
                                            <td className="px-3 py-3" onClick={e => e.stopPropagation()}>
                                                <button
                                                    onClick={() => onOpenTicket && onOpenTicket(row.TicketId)}
                                                    title="Abrir la PQRS"
                                                    className="p-1.5 rounded-lg text-textDim hover:text-primary hover:bg-primary/10 transition-colors"
                                                >
                                                    <ExternalLink className="w-3.5 h-3.5" />
                                                </button>
                                            </td>
                                        </tr>,
                                        abierto && (
                                            <tr key={`${row.TicketId}-detalle`} className="bg-white/[0.02]">
                                                <td colSpan={COLUMNAS.length + 2} className="px-4 sm:px-6 py-4">
                                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                                        <Campo titulo="Descripción del reclamo" valor={row.DescripcionReclamo} />
                                                        <Campo titulo="Causa raíz" valor={row.CausaRaiz} />
                                                        <div>
                                                            <p className="text-[10px] text-textDim uppercase tracking-widest font-semibold mb-1.5">Plan de acción</p>
                                                            {row.Acciones?.length ? (
                                                                <ul className="space-y-2">
                                                                    {row.Acciones.map((a, i) => (
                                                                        <li key={i} className="text-xs text-textMuted leading-relaxed">
                                                                            <span className="text-primary/80 font-semibold mr-1">{i + 1}.</span>
                                                                            {a.Accion}
                                                                            <span className="block text-[11px] text-textDim mt-0.5">
                                                                                {a.Responsable || 'Sin responsable'}
                                                                                {a.Fecha ? ` · ${fmtFecha(a.Fecha)}` : ''}
                                                                                {a.Tipo ? ` · ${a.Tipo}` : ''}
                                                                            </span>
                                                                        </li>
                                                                    ))}
                                                                </ul>
                                                            ) : <p className="text-xs text-textDim">Sin acciones registradas.</p>}
                                                        </div>
                                                        <div className="space-y-2">
                                                            <Campo titulo="Fuente" valor={row.Fuente} />
                                                            <Campo titulo="Tipo de acción" valor={row.TipoAccion} />
                                                            <Campo titulo="Tipo de defecto" valor={row.TipoDefecto} />
                                                            <p className="text-[11px] text-textDim flex items-center gap-1.5 pt-1">
                                                                <CalendarDays className="w-3 h-3" />
                                                                Recepción {fmtFecha(row.FechaRecepcion) || '—'} · Respuesta {fmtFecha(row.FechaRespuesta) || '—'}
                                                                {row.DiasRespuesta != null ? ` · ${row.DiasRespuesta} días` : ''}
                                                            </p>
                                                            <button
                                                                onClick={() => onOpenTicket && onOpenTicket(row.TicketId)}
                                                                className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-white transition-colors"
                                                            >
                                                                <ExternalLink className="w-3.5 h-3.5" /> Abrir la PQRS {row.Codigo}
                                                            </button>
                                                        </div>
                                                    </div>
                                                </td>
                                            </tr>
                                        )
                                    ];
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};

const Campo = ({ titulo, valor }) => (
    <div>
        <p className="text-[10px] text-textDim uppercase tracking-widest font-semibold mb-1">{titulo}</p>
        <p className="text-xs text-textMuted whitespace-pre-wrap break-words leading-relaxed">{valor || '—'}</p>
    </div>
);

export default BdReclamos;
