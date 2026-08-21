import { useState } from 'react';
import { PieChart } from 'lucide-react';

// Paleta ciclica para las barras. Se repite si hay mas motivos que colores.
const COLORS = [
    'bg-primary',
    'bg-secondary-dark',
    'bg-amber-500',
    'bg-emerald-500',
    'bg-violet-500',
    'bg-sky-500',
    'bg-rose-500',
    'bg-teal-500',
];

// Clasificacion de PQRS Externas por motivo detalle, con su peso porcentual.
// data: [{ key, detalle, maestro, count, pct, sinAsignar }] ya ordenada de mayor a menor.
// total: base sobre la que se calculan los porcentajes.
const MotivoDetalleChart = ({ data, total, periodoLabel }) => {
    const [hovered, setHovered] = useState(null);

    return (
        <div className="glass-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <PieChart className="w-4 h-4 text-primary" /> Motivo Detalle · PQRS Externas
                </h3>
                <span className="text-[11px] text-textDim">
                    {periodoLabel} · {total} PQRS
                </span>
            </div>

            {total === 0 ? (
                <div className="py-10 text-center">
                    <PieChart className="w-8 h-8 text-textDim mx-auto mb-2 opacity-50" />
                    <p className="text-textMuted text-sm">Sin PQRS externas en este periodo</p>
                </div>
            ) : (
                <>
                    {/* Barra apilada: la composicion completa de un vistazo */}
                    <div className="flex h-3 rounded-full overflow-hidden bg-white/5 mt-4 mb-4">
                        {data.map((d, i) => (
                            <div
                                key={d.key}
                                className={`${d.sinAsignar ? 'bg-white/15' : COLORS[i % COLORS.length]} transition-all duration-300`}
                                style={{ width: `${d.pct}%` }}
                                onMouseEnter={() => setHovered(i)}
                                onMouseLeave={() => setHovered(null)}
                                title={`${d.detalle}: ${d.pct.toFixed(1)}%`}
                            ></div>
                        ))}
                    </div>

                    {/* Detalle por motivo */}
                    <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                        {data.map((d, i) => (
                            <div
                                key={d.key}
                                className={`rounded-lg px-2 py-1.5 -mx-2 transition-colors ${hovered === i ? 'bg-white/5' : ''}`}
                                onMouseEnter={() => setHovered(i)}
                                onMouseLeave={() => setHovered(null)}
                            >
                                <div className="flex items-baseline justify-between gap-3 mb-1">
                                    <div className="min-w-0 flex items-baseline gap-1.5">
                                        <span className={`w-2.5 h-2.5 rounded-[3px] flex-shrink-0 self-center ${d.sinAsignar ? 'bg-white/15' : COLORS[i % COLORS.length]}`}></span>
                                        <span className="text-xs text-textMuted break-words">
                                            {d.maestro && <span className="text-textDim">{d.maestro} › </span>}
                                            {d.detalle}
                                        </span>
                                    </div>
                                    <div className="flex items-baseline gap-2 flex-shrink-0">
                                        <span className="text-[11px] text-textDim">{d.count}</span>
                                        <span className="text-sm font-bold text-white tabular-nums">{d.pct.toFixed(1)}%</span>
                                    </div>
                                </div>
                                <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
                                    <div
                                        className={`h-full rounded-full transition-all duration-300 ${d.sinAsignar ? 'bg-white/15' : COLORS[i % COLORS.length]}`}
                                        style={{ width: `${d.pct}%` }}
                                    ></div>
                                </div>
                            </div>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
};

export default MotivoDetalleChart;
