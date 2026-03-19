import { useState } from 'react';
import axios from 'axios';
import { LogIn, Eye, EyeOff } from 'lucide-react';

const Login = ({ onLogin }) => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        try {
            const response = await axios.post('/api/auth/login', { email, password });
            const { token, user } = response.data;
            localStorage.setItem('token', token);
            onLogin(user);
        } catch (err) {
            setError(err.response?.data?.message || 'Error al conectar con el servidor.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center p-4 relative overflow-y-auto noise-overlay">
            {/* Background */}
            <div className="mesh-bg"></div>
            <div className="bg-orb orb-blue"></div>
            <div className="bg-orb orb-orange"></div>

            {/* Card */}
            <div className="relative z-10 w-full max-w-md">

                {/* Logo header outside card */}
                <div className="text-center mb-4 sm:mb-8">
                    <div className="inline-flex items-center justify-center w-14 h-14 sm:w-20 sm:h-20 rounded-[24px] bg-gradient-to-br from-primary to-secondary shadow-2xl shadow-primary/30 mb-4 sm:mb-5">
                        <img src="/logo-kos.png" alt="Kos Colombia" className="h-8 sm:h-12 brightness-0 invert" />
                    </div>
                    <h1 className="text-3xl font-extrabold text-white">Kos Colombia</h1>
                    <div className="inline-flex items-center gap-2 mt-2 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/20">
                        <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse"></div>
                        <span className="text-xs font-semibold text-primary tracking-widest uppercase">Portal PQRS</span>
                    </div>
                </div>

                {/* Form card */}
                <div className="glass-card rounded-[24px] p-8 border border-white/10">

                    {error && (
                        <div className="bg-slaDanger/10 border border-slaDanger/25 text-red-400 px-4 py-3 rounded-2xl mb-6 text-sm text-center font-medium">
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-5">
                        <div>
                            <label className="block text-sm font-semibold text-textMuted mb-2">
                                Correo Electronico
                            </label>
                            <input
                                type="email"
                                required
                                className="w-full px-4 py-3.5 rounded-2xl bg-white/5 border border-white/10 text-white placeholder:text-textDim text-sm transition-all"
                                placeholder="tu@koscolombia.com"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-semibold text-textMuted mb-2">
                                Contrasena
                            </label>
                            <div className="relative">
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    required
                                    className="w-full px-4 py-3.5 pr-12 rounded-2xl bg-white/5 border border-white/10 text-white placeholder:text-textDim text-sm transition-all"
                                    placeholder="Ingresa tu contrasena"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-textDim hover:text-primary transition-colors"
                                >
                                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                                </button>
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-gradient-to-r from-primary to-primary-dark text-white font-bold py-4 px-4 rounded-2xl transition-all flex items-center justify-center gap-2 group disabled:opacity-60 hover:shadow-glow-blue mt-2"
                        >
                            {loading ? (
                                <>
                                    <div className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin"></div>
                                    Ingresando...
                                </>
                            ) : (
                                <>
                                    Iniciar Sesion
                                    <LogIn className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                                </>
                            )}
                        </button>
                    </form>

                    <p className="text-center text-xs text-textDim mt-6">
                        &copy; {new Date().getFullYear()} Kos Xpress &mdash; Gestion de Calidad y PQRS
                    </p>
                </div>
            </div>
        </div>
    );
};

export default Login;
