import { useState, useRef, useEffect, useMemo } from 'react';
import { Search, Loader2, ChevronDown } from 'lucide-react';

const SearchableSelect = ({
    options = [],
    value,
    onChange,
    placeholder = 'Buscar...',
    disabled = false,
    required = false,
    loading = false,
    loadingText = 'Cargando...',
}) => {
    const [query, setQuery] = useState('');
    const [isOpen, setIsOpen] = useState(false);
    const [highlightIdx, setHighlightIdx] = useState(0);
    const containerRef = useRef(null);
    const listRef = useRef(null);
    const inputRef = useRef(null);

    const normalized = useMemo(() =>
        options.map(opt =>
            typeof opt === 'string'
                ? { label: opt, value: opt }
                : { label: opt.Cliente || opt.razon_social || opt.label || '', value: opt.Cliente || opt.razon_social || opt.value || '' }
        ),
    [options]);

    const filtered = useMemo(() => {
        if (!query.trim()) return normalized;
        const lower = query.toLowerCase();
        return normalized.filter(opt => opt.label.toLowerCase().includes(lower));
    }, [normalized, query]);

    // Reset highlight when filtered list changes
    useEffect(() => { setHighlightIdx(0); }, [filtered]);

    // Close on outside click/touch
    useEffect(() => {
        const handler = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setIsOpen(false);
                setQuery('');
            }
        };
        document.addEventListener('mousedown', handler);
        document.addEventListener('touchstart', handler);
        return () => {
            document.removeEventListener('mousedown', handler);
            document.removeEventListener('touchstart', handler);
        };
    }, []);

    // Scroll highlighted item into view
    useEffect(() => {
        if (!listRef.current) return;
        const item = listRef.current.children[highlightIdx];
        if (item) item.scrollIntoView({ block: 'nearest' });
    }, [highlightIdx]);

    const selectOption = (opt) => {
        onChange(opt.value);
        setIsOpen(false);
        setQuery('');
    };

    const onKeyDown = (e) => {
        if (!isOpen) {
            if (e.key === 'ArrowDown' || e.key === 'Enter') {
                e.preventDefault();
                setIsOpen(true);
            }
            return;
        }
        switch (e.key) {
            case 'ArrowDown':
                e.preventDefault();
                setHighlightIdx(i => (i + 1) % filtered.length);
                break;
            case 'ArrowUp':
                e.preventDefault();
                setHighlightIdx(i => (i - 1 + filtered.length) % filtered.length);
                break;
            case 'Enter':
                e.preventDefault();
                if (filtered[highlightIdx]) selectOption(filtered[highlightIdx]);
                break;
            case 'Escape':
                e.preventDefault();
                setIsOpen(false);
                setQuery('');
                break;
        }
    };

    const highlightMatch = (text, q) => {
        if (!q.trim()) return text;
        const idx = text.toLowerCase().indexOf(q.toLowerCase());
        if (idx === -1) return text;
        return (
            <>
                {text.slice(0, idx)}
                <span className="bg-primary/30 text-white rounded-sm px-0.5">{text.slice(idx, idx + q.length)}</span>
                {text.slice(idx + q.length)}
            </>
        );
    };

    const displayValue = isOpen ? query : (value || '');
    const inputCls = "w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder:text-textDim text-sm transition-all";

    return (
        <div ref={containerRef} className="relative">
            {/* Hidden input for form validation */}
            {required && (
                <input
                    type="text"
                    required
                    value={value || ''}
                    onChange={() => {}}
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden="true"
                />
            )}

            <div className="relative">
                <input
                    ref={inputRef}
                    type="text"
                    value={displayValue}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        if (!isOpen) setIsOpen(true);
                    }}
                    onFocus={() => setIsOpen(true)}
                    onKeyDown={onKeyDown}
                    placeholder={loading ? loadingText : placeholder}
                    disabled={disabled || loading}
                    className={`${inputCls} pr-10 ${!value && !isOpen ? 'text-textDim' : ''}`}
                    style={{ background: '#0f1923' }}
                    autoComplete="off"
                />
                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                    {loading
                        ? <Loader2 className="w-4 h-4 animate-spin text-textDim" />
                        : <ChevronDown className={`w-4 h-4 text-textDim transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    }
                </div>
            </div>

            {isOpen && !loading && (
                <ul
                    ref={listRef}
                    className="absolute z-50 mt-1 w-full max-h-60 overflow-y-auto rounded-xl border border-white/10 shadow-lg"
                    style={{ background: '#0f1923' }}
                >
                    {filtered.length === 0 ? (
                        <li className="px-4 py-3 text-textDim text-sm flex items-center gap-2">
                            <Search className="w-4 h-4" />
                            Sin resultados para "{query}"
                        </li>
                    ) : (
                        filtered.map((opt, idx) => (
                            <li
                                key={opt.value}
                                onMouseDown={(e) => { e.preventDefault(); selectOption(opt); }}
                                className={`px-4 py-2.5 text-sm cursor-pointer transition-colors ${
                                    idx === highlightIdx
                                        ? 'bg-primary/15 text-white'
                                        : 'text-textMuted hover:bg-white/5'
                                } ${opt.value === value ? 'border-l-2 border-primary' : ''}`}
                            >
                                {highlightMatch(opt.label, query)}
                            </li>
                        ))
                    )}
                </ul>
            )}
        </div>
    );
};

export default SearchableSelect;
