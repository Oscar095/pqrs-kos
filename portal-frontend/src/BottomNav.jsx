const BottomNav = ({ navItems, activeTab, setActiveTab }) => {
    const visibleItems = navItems.slice(0, 5);
    const shortLabels = {
        dashboard: 'Inicio', externas: 'Externas', internas: 'Internas',
        usuarios: 'Usuarios', configuracion: 'Config', analisis: 'Análisis',
        aprobaciones: 'Aprob.',
        evidencias: 'Evidencias',
    };
    return (
        <nav
            className="fixed bottom-0 left-0 right-0 z-40 lg:hidden flex items-stretch border-t border-white/[0.08]"
            style={{ background: 'linear-gradient(180deg, #0c1929 0%, #0a1422 100%)', paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
            {visibleItems.map(item => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                    <button
                        key={item.id}
                        onClick={() => setActiveTab(item.id)}
                        className={`relative flex-1 flex flex-col items-center justify-center gap-1 py-2.5 min-h-[56px] text-[10px] font-semibold uppercase tracking-wide transition-colors ${isActive ? 'text-primary' : 'text-white/35 active:text-white/70'}`}
                    >
                        {isActive && <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2px] rounded-b-full bg-primary" />}
                        <Icon className="w-5 h-5" />
                        <span>{shortLabels[item.id] || item.label}</span>
                    </button>
                );
            })}
        </nav>
    );
};
export default BottomNav;
