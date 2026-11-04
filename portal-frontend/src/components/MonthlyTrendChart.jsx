import { useState, useRef, useLayoutEffect, useCallback } from 'react';
import { BarChart3 } from 'lucide-react';

const CHART_H = 140;

// Redondea el techo del eje Y a un numero "limpio" (1, 2, 5, 10, 20, 50...)
const niceMax = (max) => {
    if (max <= 5) return Math.max(1, max);
    const magnitude = Math.pow(10, Math.floor(Math.log10(max)));
    const normalized = max / magnitude;
    const step = normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
    return step * magnitude;
};

// Grafica de barras agrupadas: PQRS Externas vs Internas por mes.
// data: [{ key, label, externa, interna }]
const MonthlyTrendChart = ({ data }) => {
    const [hovered, setHovered] = useState(null);
    const plotRef = useRef(null);
    const barRefs = useRef({});
    // Puntos de la linea de tendencia. Se miden sobre el DOM en vez de calcularse,
    // porque el ancho de las columnas depende del flex y de los gaps responsivos.
    const [puntos, setPuntos] = useState(null);

    const medir = useCallback(() => {
        const plot = plotRef.current;
        if (!plot) return;
        const base = plot.getBoundingClientRect();
        if (!base.width) return;
        const serie = (sufijo) => data.map((_, i) => {
            const el = barRefs.current[`${i}-${sufijo}`];
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { x: r.left - base.left + r.width / 2, y: r.top - base.top };
        }).filter(Boolean);
        setPuntos({ externa: serie('e'), interna: serie('i') });
    }, [data]);

    useLayoutEffect(() => {
        medir();
        const plot = plotRef.current;
        if (!plot || typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(medir);
        ro.observe(plot);
        // Las barras crecen con una transicion CSS: hay que reseguirlas mientras
        // animan, o la linea quedaria dibujada sobre las alturas viejas.
        Object.values(barRefs.current).forEach(el => el && ro.observe(el));
        return () => ro.disconnect();
    }, [medir]);

    const maxVal = Math.max(1, ...data.flatMap(d => [d.externa, d.interna]));
    const top = niceMax(maxVal);
    const ticks = [top, Math.round(top / 2), 0];
    const barPx = (v) => (v === 0 ? 0 : Math.max(4, Math.round((v / top) * CHART_H)));
    const hasData = data.some(d => d.externa > 0 || d.interna > 0);

    return (
        <div className="glass-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-primary" /> Tendencia Mensual
                </h3>
                <div className="flex items-center gap-4 text-xs text-textMuted">
                    <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-[3px] bg-primary inline-block"></span> Reclamos externos
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-[3px] bg-secondary-dark inline-block"></span> Internas
                    </span>
                </div>
            </div>

            {!hasData ? (
                <div className="py-10 text-center">
                    <BarChart3 className="w-8 h-8 text-textDim mx-auto mb-2 opacity-50" />
                    <p className="text-textMuted text-sm">Sin registros en este periodo</p>
                </div>
            ) : (
                <div className="flex mt-5">
                    {/* Eje Y */}
                    <div className="w-7 flex-shrink-0 flex flex-col justify-between text-[10px] text-textDim text-right pr-2" style={{ height: CHART_H }}>
                        {ticks.map((t, i) => <span key={i}>{t}</span>)}
                    </div>

                    <div className="flex-1 min-w-0">
                        <div ref={plotRef} className="relative flex items-end gap-2 sm:gap-4" style={{ height: CHART_H }}>
                            {/* Lineas guia */}
                            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
                                {ticks.map((_, i) => <div key={i} className="border-t border-white/5"></div>)}
                            </div>

                            {puntos && data.length > 1 && (
                                <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible" aria-hidden="true">
                                    {[
                                        { pts: puntos.externa, clase: 'stroke-primary', fill: 'fill-primary' },
                                        { pts: puntos.interna, clase: 'stroke-secondary-dark', fill: 'fill-secondary-dark' },
                                    ].map((serie, si) => serie.pts.length > 1 && (
                                        <g key={si}>
                                            <polyline
                                                points={serie.pts.map(p => `${p.x},${p.y}`).join(' ')}
                                                fill="none"
                                                strokeWidth="2"
                                                strokeLinejoin="round"
                                                strokeLinecap="round"
                                                className={serie.clase}
                                            />
                                            {serie.pts.map((p, pi) => (
                                                <circle
                                                    key={pi}
                                                    cx={p.x}
                                                    cy={p.y}
                                                    r="4"
                                                    strokeWidth="2"
                                                    style={{ stroke: 'var(--viz-surface)' }}
                                                    className={serie.fill}
                                                />
                                            ))}
                                        </g>
                                    ))}
                                </svg>
                            )}

                            {data.map((m, i) => {
                                const he = barPx(m.externa);
                                const hi = barPx(m.interna);
                                return (
                                    <div
                                        key={m.key}
                                        className="flex-1 h-full flex items-end justify-center relative"
                                        onMouseEnter={() => setHovered(i)}
                                        onMouseLeave={() => setHovered(null)}
                                        onFocus={() => setHovered(i)}
                                        onBlur={() => setHovered(null)}
                                        tabIndex={0}
                                    >
                                        {hovered === i && (
                                            <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 z-10 px-3 py-2 rounded-lg border border-white/10 shadow-xl text-[11px] whitespace-nowrap" style={{ background: '#1e2d3d' }}>
                                                <p className="text-textDim font-semibold mb-1">{m.label}</p>
                                                <p className="flex items-center gap-1.5">
                                                    <span className="w-2 h-2 rounded-full bg-primary inline-block"></span>
                                                    <span className="font-bold text-white">{m.externa}</span>
                                                    <span className="text-textDim">reclamos externos</span>
                                                </p>
                                                <p className="flex items-center gap-1.5">
                                                    <span className="w-2 h-2 rounded-full bg-secondary-dark inline-block"></span>
                                                    <span className="font-bold text-white">{m.interna}</span>
                                                    <span className="text-textDim">internas</span>
                                                </p>
                                            </div>
                                        )}
                                        <div className="flex items-end gap-1">
                                            <div className="relative w-3 sm:w-4">
                                                {m.externa > 0 && (
                                                    <span className="absolute -top-4 left-1/2 -translate-x-1/2 text-[10px] font-semibold text-textDim">{m.externa}</span>
                                                )}
                                                <div ref={el => { barRefs.current[`${i}-e`] = el; }} className="w-full bg-primary rounded-t-[4px] transition-all duration-300" style={{ height: he }}></div>
                                            </div>
                                            <div className="relative w-3 sm:w-4">
                                                {m.interna > 0 && (
                                                    <span className="absolute -top-4 left-1/2 -translate-x-1/2 text-[10px] font-semibold text-textDim">{m.interna}</span>
                                                )}
                                                <div ref={el => { barRefs.current[`${i}-i`] = el; }} className="w-full bg-secondary-dark rounded-t-[4px] transition-all duration-300" style={{ height: hi }}></div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="flex gap-2 sm:gap-4 mt-2">
                            {data.map(m => (
                                <div key={m.key} className="flex-1 text-center text-[10px] text-textDim font-medium truncate">{m.label}</div>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default MonthlyTrendChart;
