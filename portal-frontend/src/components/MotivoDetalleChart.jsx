import { useState } from 'react';
import { PieChart, ChevronRight, ChevronDown, X } from 'lucide-react';
import { ticketCode } from '../utils/ticketCode';

const SIZE = 200;          // lado del cuadro SVG
const RADIUS = 78;         // radio de la linea central del anillo
const THICKNESS = 30;      // grosor del anillo
const GAP_PX = 2;          // separacion entre porciones, en px de arco

const CIRC = 2 * Math.PI * RADIUS;

const ESTADO_COLOR = {
    'Abierto': 'text-gray-300',
    'En Revision': 'text-amber-400',
    'En Progreso': 'text-violet-400',
    'Resuelto': 'text-emerald-400',
    'Cerrado': 'text-sky-400',
};

const fecha = (v) => (v ? new Date(v).toLocaleDateString('es-CO', { day: '2-digit', month: 'short' }) : '');

// Lista de tickets de un motivo. Cada fila abre la PQRS correspondiente.
const TicketList = ({ tickets, onTicketClick }) => (
    <ul className="space-y-1">
        {tickets.map(t => (
            <li key={t.Id}>
                <button
                    type="button"
                    onClick={() => onTicketClick?.(t.Id)}
                    className="w-full text-left flex items-baseline gap-2 px-2 py-1.5 rounded-lg hover:bg-white/5 transition-colors group"
                >
                    <span className="text-[11px] font-mono font-bold text-primary flex-shrink-0">{ticketCode(t)}</span>
                    <span className="text-xs text-textMuted min-w-0 flex-1 break-words group-hover:text-white transition-colors">
                        {t.Titulo}
                        {t.Cliente_Nombre && <span className="text-textDim"> · {t.Cliente_Nombre}</span>}
                    </span>
                    <span className={`text-[10px] font-semibold flex-shrink-0 ${ESTADO_COLOR[t.Estado] || 'text-textDim'}`}>
                        {t.Estado}
                    </span>
                    <span className="text-[10px] text-textDim flex-shrink-0 tabular-nums">{fecha(t.CreatedAt)}</span>
                </button>
            </li>
        ))}
    </ul>
);

// Desglose de "Otros motivos": primero que motivos agrupa, y cada uno se abre
// para ver sus tickets.
const OtrosBreakdown = ({ subgrupos, onTicketClick }) => {
    const [abierto, setAbierto] = useState(null);

    return (
        <div className="space-y-1">
            {subgrupos.map(g => {
                const expandido = abierto === g.key;
                return (
                    <div key={g.key} className="rounded-lg border border-white/5">
                        <button
                            type="button"
                            onClick={() => setAbierto(expandido ? null : g.key)}
                            className="w-full flex items-baseline gap-2 px-2 py-1.5 hover:bg-white/5 rounded-lg transition-colors text-left"
                        >
                            {expandido
                                ? <ChevronDown className="w-3 h-3 text-textDim flex-shrink-0 self-center" />
                                : <ChevronRight className="w-3 h-3 text-textDim flex-shrink-0 self-center" />}
                            <span className="text-xs text-textMuted min-w-0 flex-1 break-words">
                                {g.maestro && <span className="text-textDim">{g.maestro} › </span>}
                                {g.detalle}
                            </span>
                            <span className="text-[11px] text-textDim tabular-nums flex-shrink-0">{g.count}</span>
                            <span className="text-xs font-bold text-white tabular-nums flex-shrink-0 w-12 text-right">
                                {g.pct.toFixed(1)}%
                            </span>
                        </button>
                        {expandido && (
                            <div className="px-1 pb-1.5">
                                <TicketList tickets={g.tickets} onTicketClick={onTicketClick} />
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
};

// Grafica de torta (anillo) de PQRS Externas por motivo detalle.
// data: [{ key, detalle, maestro, count, pct, color, tickets, subgrupos? }]
const MotivoDetalleChart = ({ data, total, periodoLabel, onTicketClick }) => {
    const [hovered, setHovered] = useState(null);
    const [seleccion, setSeleccion] = useState(null);   // key de la porcion abierta

    // Cada porcion se dibuja como un tramo del trazo del circulo. El hueco de 2px
    // se descuenta del largo del arco para que las porciones no se toquen.
    const segments = data.reduce((acc, d, i) => {
        const arc = (d.pct / 100) * CIRC;
        const offset = i === 0 ? 0 : acc[i - 1].offset + acc[i - 1].arc;
        acc.push({ ...d, i, arc, offset, dash: Math.max(arc - GAP_PX, 0.5) });
        return acc;
    }, []);

    const detalleAbierto = data.find(d => d.key === seleccion) || null;
    const activo = hovered !== null ? data[hovered] : null;

    const toggle = (key) => setSeleccion(prev => (prev === key ? null : key));

    // Resalta la porcion abierta; si no hay ninguna, la que tiene el mouse encima
    const resaltada = detalleAbierto ? detalleAbierto.key : (activo ? activo.key : null);

    return (
        <div className="glass-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <PieChart className="w-4 h-4 text-primary" /> Motivo Detalle · PQRS Externas
                </h3>
                <span className="text-[11px] text-textDim">{periodoLabel}</span>
            </div>

            {total === 0 ? (
                <div className="py-10 text-center">
                    <PieChart className="w-8 h-8 text-textDim mx-auto mb-2 opacity-50" />
                    <p className="text-textMuted text-sm">Sin PQRS externas en este periodo</p>
                </div>
            ) : (
                <>
                    <div className="flex flex-col sm:flex-row items-center gap-5 mt-4">
                        {/* Anillo */}
                        <div className="relative flex-shrink-0" style={{ width: SIZE, height: SIZE }}>
                            <svg
                                width={SIZE}
                                height={SIZE}
                                viewBox={`0 0 ${SIZE} ${SIZE}`}
                                role="img"
                                aria-label={`Distribucion de ${total} PQRS externas por motivo detalle`}
                            >
                                {/* Arranca en las 12 en punto y avanza en sentido horario */}
                                <g transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}>
                                    {segments.map(s => (
                                        <circle
                                            key={s.key}
                                            cx={SIZE / 2}
                                            cy={SIZE / 2}
                                            r={RADIUS}
                                            fill="none"
                                            stroke={s.color}
                                            strokeWidth={resaltada === s.key ? THICKNESS + 6 : THICKNESS}
                                            strokeDasharray={`${s.dash} ${CIRC - s.dash}`}
                                            strokeDashoffset={-s.offset}
                                            className="transition-all duration-200 cursor-pointer"
                                            style={{ opacity: resaltada === null || resaltada === s.key ? 1 : 0.35 }}
                                            onMouseEnter={() => setHovered(s.i)}
                                            onMouseLeave={() => setHovered(null)}
                                            onClick={() => toggle(s.key)}
                                        />
                                    ))}
                                </g>
                            </svg>

                            {/* Centro: total del periodo, o el motivo enfocado */}
                            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-9 pointer-events-none">
                                {(detalleAbierto || activo) ? (
                                    <>
                                        <span className="text-2xl font-extrabold text-white tabular-nums leading-none">
                                            {(detalleAbierto || activo).pct.toFixed(1)}%
                                        </span>
                                        <span className="text-[10px] text-textDim mt-1 leading-tight break-words line-clamp-3">
                                            {(detalleAbierto || activo).detalle}
                                        </span>
                                    </>
                                ) : (
                                    <>
                                        <span className="text-3xl font-extrabold text-white tabular-nums leading-none">{total}</span>
                                        <span className="text-[10px] text-textDim mt-1 uppercase tracking-widest">Externas</span>
                                    </>
                                )}
                            </div>
                        </div>

                        {/* Leyenda: nombra cada porcion con su conteo y porcentaje,
                            para que la identidad nunca dependa solo del color */}
                        <div className="flex-1 min-w-0 w-full space-y-1 max-h-56 overflow-y-auto pr-1">
                            {data.map((d, i) => (
                                <button
                                    key={d.key}
                                    type="button"
                                    onClick={() => toggle(d.key)}
                                    className={`w-full text-left flex items-baseline gap-2 px-2 py-1 rounded-lg transition-colors ${
                                        seleccion === d.key ? 'bg-white/10' : hovered === i ? 'bg-white/5' : 'hover:bg-white/5'
                                    }`}
                                    onMouseEnter={() => setHovered(i)}
                                    onMouseLeave={() => setHovered(null)}
                                >
                                    <span
                                        className="w-2.5 h-2.5 rounded-[3px] flex-shrink-0 self-center"
                                        style={{ background: d.color }}
                                    ></span>
                                    <span className="text-xs text-textMuted break-words min-w-0 flex-1">
                                        {d.maestro && <span className="text-textDim">{d.maestro} › </span>}
                                        {d.detalle}
                                    </span>
                                    <span className="text-[11px] text-textDim tabular-nums flex-shrink-0">{d.count}</span>
                                    <span className="text-xs font-bold text-white tabular-nums flex-shrink-0 w-12 text-right">
                                        {d.pct.toFixed(1)}%
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Desglose de la porcion seleccionada */}
                    {detalleAbierto && (
                        <div className="mt-4 pt-4 border-t border-white/5">
                            <div className="flex items-start justify-between gap-3 mb-3">
                                <div className="min-w-0">
                                    <div className="flex items-baseline gap-2 flex-wrap">
                                        <span
                                            className="w-2.5 h-2.5 rounded-[3px] flex-shrink-0 self-center"
                                            style={{ background: detalleAbierto.color }}
                                        ></span>
                                        <span className="text-sm font-bold text-white break-words">
                                            {detalleAbierto.maestro && <span className="text-textDim font-semibold">{detalleAbierto.maestro} › </span>}
                                            {detalleAbierto.detalle}
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-textDim mt-1">
                                        {detalleAbierto.count} de {total} PQRS externas del periodo
                                        {' · '}{detalleAbierto.pct.toFixed(1)}%
                                        {detalleAbierto.subgrupos
                                            ? ` · agrupa ${detalleAbierto.subgrupos.length} motivos`
                                            : ' · clic en un ticket para abrirlo'}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setSeleccion(null)}
                                    className="p-1 text-textDim hover:text-white hover:bg-white/5 rounded-lg transition-colors flex-shrink-0"
                                    title="Cerrar desglose"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            </div>

                            <div className="max-h-64 overflow-y-auto pr-1">
                                {detalleAbierto.subgrupos
                                    ? <OtrosBreakdown subgrupos={detalleAbierto.subgrupos} onTicketClick={onTicketClick} />
                                    : <TicketList tickets={detalleAbierto.tickets || []} onTicketClick={onTicketClick} />}
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
    );
};

export default MotivoDetalleChart;
