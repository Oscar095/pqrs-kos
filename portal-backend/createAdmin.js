const createAdmin = async () => {
    try {
        const res = await fetch('http://localhost:4000/api/auth/setup-admin', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: 'Admin Principal',
                email: 'admin@koscolombia.com',
                password: 'admin' // Cambiar en producción
            })
        });
        const data = await res.json();
        console.log(data.message);
    } catch (err) {
        console.log('Error de conexión:', err);
    }
};

createAdmin();
