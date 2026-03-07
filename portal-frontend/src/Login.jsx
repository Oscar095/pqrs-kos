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
            const response = await axios.post('http://localhost:4000/api/auth/login', {
                email,
                password
            });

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
        <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
            {/* Animated Orbs */}
            <div className="bg-orb orb-blue"></div>
            <div className="bg-orb orb-orange"></div>

            {/* Login Card */}
            <div className="glass-strong p-10 rounded-[24px] w-full max-w-md relative z-10 hover-lift">

                {/* Logo + Title */}
                <div className="text-center mb-8">
                    <img
                        src="/logo-kos.png"
                        alt="KosXpress"
                        className="h-16 mx-auto mb-4 drop-shadow-md"
                    />
                    <div className="inline-block px-4 py-1.5 rounded-full text-sm font-semibold text-primary bg-primary/10 border border-primary/20 mb-3">
                        Portal PQRS
                    </div>
                    <p className="text-textMuted text-sm">
                        Gesti&oacute;n de Peticiones, Quejas, Reclamos y Sugerencias
                    </p>
                </div>

                {/* Error Message */}
                {error && (
                    <div className="bg-slaDanger/10 border border-slaDanger/30 text-slaDanger px-4 py-3 rounded-kos mb-6 text-sm text-center font-medium">
                        {error}
                    </div>
                )}

                {/* Form */}
                <form onSubmit={handleSubmit} className="space-y-5">
                    <div>
                        <label className="block text-sm font-semibold text-textMain mb-2">
                            Correo Electr&oacute;nico
                        </label>
                        <input
                            type="email"
                            required
                            className="w-full px-4 py-3 rounded-kos border border-borderLight bg-white/70 backdrop-blur-sm text-textMain placeholder:text-textMuted/60 transition-all"
                            placeholder="tu@kosxpress.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-semibold text-textMain mb-2">
                            Contrase&ntilde;a
                        </label>
                        <div className="relative">
                            <input
                                type={showPassword ? 'text' : 'password'}
                                required
                                className="w-full px-4 py-3 pr-11 rounded-kos border border-borderLight bg-white/70 backdrop-blur-sm text-textMain placeholder:text-textMuted/60 transition-all"
                                placeholder="Ingresa tu contrase&#241;a"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-textMuted hover:text-primary transition-colors"
                            >
                                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                            </button>
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-gradient-to-r from-primary to-primary-dark hover:shadow-lg text-white font-bold py-3.5 px-4 rounded-kos transition-all flex items-center justify-center gap-2 group disabled:opacity-70 disabled:cursor-not-allowed"
                    >
                        {loading ? (
                            <>
                                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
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

                <p className="text-center text-xs text-textMuted mt-6">
                    &copy; {new Date().getFullYear()} Kos Xpress &mdash; Todos los derechos reservados
                </p>
            </div>
        </div>
    );
};

export default Login;
