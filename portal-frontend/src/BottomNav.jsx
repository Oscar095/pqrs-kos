import { useState } from 'react';
import { MoreHorizontal } from 'lucide-react';

const BottomNav = ({ navItems, activeTab, setActiveTab }) => {
    const [showMore, setShowMore] = useState(false);

    const needsOverflow = navItems.length > 5;
    const visibleItems = needsOverflow ? navItems.slice(0, 4) : navItems.slice(0, 5);
    const overflowItems = needsOverflow ? navItems.slice(4) : [];
    const isOverflowActive = overflowItems.some(item => item.id === activeTab);

    const shortLabels = {
        dashboard: 'Inicio', externas: 'Externas', internas: 'Internas',
        usuarios: 'Usuarios', configuracion: 'Config', analisis: 'Análisis',
        aprobaciones: 'Aprob.',
        evidencias: 'Evidencias',
    };

    return (
        <>
            {/* Backdrop to close overflow menu */}
            {showMore && (
                <div className="fixed inset-0 z-30 lg:hidden" onClick={() => setShowMore(false)} />
            )}

            <nav
                className="fixed bottom-0 left-0 right-0 z-40 lg:hidden flex items-stretch border-t border-white/[0.08]"
                style={{ background: 'linear-gradient(180deg, #0c1929 0%, #0a1422 100%)', paddingBottom: 'env(safe-area-inset-bottom)' }}
            >
                {/* Overflow popover */}
                {showMore && overflowItems.length > 0 && (
                    <div className="absolute bottom-full left-0 right-0 glass-card rounded-t-2xl border border-white/10 border-b-0 p-2 shadow-2xl"
                        style={{ background: 'linear-gradient(180deg, #0c1929 0%, #0a1422 100%)' }}>
                        <div className="grid grid-cols-3 gap-1">
                            {overflowItems.map(item => {
                                const Icon = item.icon;
                                const isActive = activeTab === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        onClick={() => { setActiveTab(item.id); setShowMore(false); }}
                                        className={`flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-xl text-[11px] font-semibold transition-colors ${isActive ? 'text-primary bg-primary/10' : 'text-white/50 active:text-white/70 active:bg-white/5'}`}
                                    >
                                        <Icon className="w-5 h-5" />
                                        <span>{shortLabels[item.id] || item.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                {visibleItems.map(item => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;
                    return (
                        <button
                            key={item.id}
                            onClick={() => { setActiveTab(item.id); setShowMore(false); }}
                            className={`relative flex-1 flex flex-col items-center justify-center gap-1 py-2.5 min-h-[56px] text-[10px] font-semibold uppercase tracking-wide transition-colors ${isActive ? 'text-primary' : 'text-white/35 active:text-white/70'}`}
                        >
                            {isActive && <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2px] rounded-b-full bg-primary" />}
                            <Icon className="w-5 h-5" />
                            <span>{shortLabels[item.id] || item.label}</span>
                        </button>
                    );
                })}

                {/* "Más" button */}
                {needsOverflow && (
                    <button
                        onClick={() => setShowMore(prev => !prev)}
                        className={`relative flex-1 flex flex-col items-center justify-center gap-1 py-2.5 min-h-[56px] text-[10px] font-semibold uppercase tracking-wide transition-colors ${isOverflowActive ? 'text-primary' : showMore ? 'text-white/70' : 'text-white/35 active:text-white/70'}`}
                    >
                        {isOverflowActive && <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2px] rounded-b-full bg-primary" />}
                        <MoreHorizontal className="w-5 h-5" />
                        <span>Más</span>
                    </button>
                )}
            </nav>
        </>
    );
};
export default BottomNav;
