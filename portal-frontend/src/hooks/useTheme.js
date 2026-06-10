import { useState, useEffect } from 'react';

// Tema light/dark persistido en localStorage; aplica la clase .light en <html>.
export const useTheme = () => {
    const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');

    useEffect(() => {
        document.documentElement.classList.toggle('light', theme === 'light');
        localStorage.setItem('theme', theme);
    }, [theme]);

    return [theme, () => setTheme(t => (t === 'dark' ? 'light' : 'dark'))];
};
