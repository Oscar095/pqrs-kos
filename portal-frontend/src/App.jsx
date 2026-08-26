import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Login from './Login';
import Dashboard from './Dashboard';
import { useState, useEffect } from 'react';
import axios from 'axios';

function App() {
  // La copia guardada se lee al crear el estado, no dentro de un efecto: asi no
  // se provoca un render en cascada nada mas montar.
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('user')) || null; } catch { return null; }
  });
  // Solo hay algo que esperar si existe una sesion previa que refrescar
  const [cargando, setCargando] = useState(() => !!localStorage.getItem('token'));

  // Al abrir se parte de la copia guardada para no parpadear, pero enseguida se
  // le pregunta al servidor quien es el usuario AHORA. Sin esto, los permisos
  // que concede un administrador no se veian hasta que la persona cerraba
  // sesion: el token y la copia local conservaban los modulos viejos.
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;

    axios.get('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => {
        setUser(res.data.user);
        localStorage.setItem('user', JSON.stringify(res.data.user));
        localStorage.setItem('token', res.data.token);
      })
      .catch(err => {
        // Sesion vencida o cuenta desactivada: se limpia y se pide entrar de nuevo
        if (err.response?.status === 401 || err.response?.status === 403) {
          localStorage.removeItem('user');
          localStorage.removeItem('token');
          setUser(null);
        }
      })
      .finally(() => setCargando(false));
  }, []);

  const handleLogin = (userData) => {
    setUser(userData);
    localStorage.setItem('user', JSON.stringify(userData));
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem('user');
    localStorage.removeItem('token');
  };

  if (cargando) {
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'var(--bg-body)', color: 'var(--text-muted)',
        fontFamily: 'Outfit, system-ui, sans-serif',
      }}>
        Cargando...
      </div>
    );
  }

  return (
    <Router>
      <Routes>
        <Route
          path="/login"
          element={!user ? <Login onLogin={handleLogin} /> : <Navigate to="/" />}
        />
        <Route
          path="/*"
          element={
            user ? (
              <Dashboard user={user} onLogout={handleLogout} />
            ) : (
              <Navigate to="/login" />
            )
          }
        />
      </Routes>
    </Router>
  );
}

export default App;
