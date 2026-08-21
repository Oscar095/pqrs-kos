import { useState } from 'react';
import { PieChart } from 'lucide-react';

const SIZE = 200;          // lado del cuadro SVG
const RADIUS = 78;         // radio de la linea central del anillo
const THICKNESS = 30;      // grosor del anillo
const GAP_PX = 2;          // separacion entre porciones, en px de arco

const CIRC = 2 * Math.PI * RADIUS;

// Grafica de torta (anillo) de PQRS Externas por motivo detalle.
// data: [{ key, detalle, maestro, count, pct, color }] ordenada de mayor a menor.
const MotivoDetalleChart = ({ data, total, periodoLabel }) => {
    const [hovered, setHovered] = useState(null);

    // Cada porcion se dibuja como un tramo del trazo del circulo. El hueco de 2px
    // se descuenta del largo del arco para que las porciones no se toquen.
    const segments = data.reduce((acc, d, i) => {
        const arc = (d.pct / 100) * CIRC;
        const offset = i === 0 ? 0 : acc[i - 1].offset + acc[i - 1].arc;
        acc.push({ ...d, i, arc, offset, dash: Math.max(arc - GAP_PX, 0.5) });
        return acc;
    }, []);

    const activo = hovered !== null ? data[hovered] : null;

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
                                        strokeWidth={hovered === s.i ? THICKNESS + 6 : THICKNESS}
                                        strokeDasharray={`${s.dash} ${CIRC - s.dash}`}
                                        strokeDashoffset={-s.offset}
                                        className="transition-all duration-200 cursor-default"
                                        style={{ opacity: hovered === null || hovered === s.i ? 1 : 0.35 }}
                                        onMouseEnter={() => setHovered(s.i)}
                                        onMouseLeave={() => setHovered(null)}
                                    />
                                ))}
                            </g>
                        </svg>

                        {/* Centro: total del periodo, o el motivo sobre el que se pasa el mouse */}
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-9 pointer-events-none">
                            {activo ? (
                                <>
                                    <span className="text-2xl font-extrabold text-white tabular-nums leading-none">
                                        {activo.pct.toFixed(1)}%
                                    </span>
                                    <span className="text-[10px] text-textDim mt-1 leading-tight break-words line-clamp-3">
                                        {activo.detalle}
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
                            <div
                                key={d.key}
                                className={`flex items-baseline gap-2 px-2 py-1 rounded-lg transition-colors ${hovered === i ? 'bg-white/5' : ''}`}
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
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

export default MotivoDetalleChart;
