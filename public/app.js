// Estado de la aplicación
const state = {
    consultando: false
};

// Elementos del DOM
const elementos = {
    form: document.getElementById('consultaForm'),
    cuitInput: document.getElementById('cuit'),
    btnConsultar: document.getElementById('btnConsultar'),
    btnText: document.querySelector('.btn-text'),
    btnLoader: document.querySelector('.btn-loader'),
    resultado: document.getElementById('resultado'),
    resultadoTitulo: document.getElementById('resultadoTitulo'),
    resultadoContenido: document.getElementById('resultadoContenido'),
    btnCerrar: document.getElementById('btnCerrar'),
    error: document.getElementById('error'),
    errorMensaje: document.getElementById('errorMensaje'),
    errorDetalles: document.getElementById('errorDetalles'),
    statusBadge: document.getElementById('statusBadge'),
    statusText: document.getElementById('statusText'),
    statusDot: document.querySelector('.status-dot'),
    ambienteInfo: document.getElementById('ambienteInfo'),
    cuitInfo: document.getElementById('cuitInfo')
};

// Inicialización
document.addEventListener('DOMContentLoaded', () => {
    verificarEstadoServicio();
    configurarEventos();
    formatearCUITInput();
});

// Verificar estado del servicio
async function verificarEstadoServicio() {
    try {
        const response = await fetch('/api/estado');
        const data = await response.json();
        
        actualizarEstadoServicio(data.estado === 'activo');
        elementos.ambienteInfo.textContent = data.ambiente;
        elementos.cuitInfo.textContent = data.cuit;
    } catch (error) {
        actualizarEstadoServicio(false);
        console.error('Error al verificar estado:', error);
    }
}

// Actualizar estado visual del servicio
function actualizarEstadoServicio(activo) {
    if (activo) {
        elementos.statusDot.classList.add('active');
        elementos.statusDot.classList.remove('error');
        elementos.statusText.textContent = 'Servicio activo';
    } else {
        elementos.statusDot.classList.remove('active');
        elementos.statusDot.classList.add('error');
        elementos.statusText.textContent = 'Servicio inactivo';
    }
}

// Configurar eventos
function configurarEventos() {
    elementos.form.addEventListener('submit', manejarSubmit);
    elementos.btnCerrar.addEventListener('click', cerrarResultado);
    elementos.cuitInput.addEventListener('input', formatearCUITInput);
}

// Formatear input de CUIT
function formatearCUITInput() {
    let value = elementos.cuitInput.value.replace(/\D/g, '');
    if (value.length > 11) {
        value = value.slice(0, 11);
    }
    elementos.cuitInput.value = value;
}

// Manejar envío del formulario
async function manejarSubmit(e) {
    e.preventDefault();
    
    const cuit = elementos.cuitInput.value.trim();
    
    if (!cuit || cuit.length !== 11) {
        mostrarError('El CUIT debe tener exactamente 11 dígitos');
        return;
    }
    
    await consultarCUIT(cuit);
}

// Consultar CUIT
async function consultarCUIT(cuit) {
    // Ocultar resultados anteriores
    ocultarResultado();
    ocultarError();
    
    // Mostrar estado de carga
    setConsultando(true);
    
    try {
        const response = await fetch('/api/consultar', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ cuit })
        });
        
        const data = await response.json();
        
        if (data.error) {
            mostrarError(data.mensaje);
        } else {
            mostrarResultado(data.datos, data.servicioUsado);
        }
    } catch (error) {
        mostrarError(`Error de conexión: ${error.message}`);
    } finally {
        setConsultando(false);
    }
}

// Mostrar resultado
function mostrarResultado(datos, servicioUsado) {
    elementos.resultadoTitulo.textContent = 'Consulta exitosa';
    elementos.resultadoContenido.innerHTML = '';
    
    if (datos && typeof datos === 'object') {
        const infoItems = crearInfoItems(datos);
        elementos.resultadoContenido.innerHTML = infoItems;
    } else {
        elementos.resultadoContenido.textContent = datos || 'Sin información disponible';
    }
    
    if (servicioUsado) {
        const servicioInfo = document.createElement('div');
        servicioInfo.className = 'info-item';
        servicioInfo.innerHTML = `
            <span class="info-label">Servicio utilizado</span>
            <span class="info-value">${servicioUsado}</span>
        `;
        elementos.resultadoContenido.prepend(servicioInfo);
    }
    
    elementos.resultado.style.display = 'block';
    elementos.resultado.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// Crear items de información
function crearInfoItems(obj, nivel = 0) {
    let html = '';
    
    for (const [clave, valor] of Object.entries(obj)) {
        if (valor === null || valor === undefined) {
            continue;
        }
        
        if (typeof valor === 'object' && !Array.isArray(valor)) {
            html += `
                <div class="info-item" style="padding-left: ${nivel * 20}px;">
                    <span class="info-label">${formatearClave(clave)}</span>
                    <span class="info-value"></span>
                </div>
            `;
            html += crearInfoItems(valor, nivel + 1);
        } else if (Array.isArray(valor)) {
            html += `
                <div class="info-item" style="padding-left: ${nivel * 20}px;">
                    <span class="info-label">${formatearClave(clave)}</span>
                    <span class="info-value">${valor.length} elemento(s)</span>
                </div>
            `;
            valor.forEach((item, index) => {
                if (typeof item === 'object') {
                    html += crearInfoItems(item, nivel + 1);
                } else {
                    html += `
                        <div class="info-item" style="padding-left: ${(nivel + 1) * 20}px;">
                            <span class="info-label">[${index}]</span>
                            <span class="info-value">${item}</span>
                        </div>
                    `;
                }
            });
        } else {
            html += `
                <div class="info-item" style="padding-left: ${nivel * 20}px;">
                    <span class="info-label">${formatearClave(clave)}</span>
                    <span class="info-value">${formatearValor(valor)}</span>
                </div>
            `;
        }
    }
    
    return html;
}

// Formatear clave
function formatearClave(clave) {
    return clave
        .replace(/([A-Z])/g, ' $1')
        .replace(/^./, str => str.toUpperCase())
        .trim();
}

// Formatear valor
function formatearValor(valor) {
    if (typeof valor === 'boolean') {
        return valor ? 'Sí' : 'No';
    }
    if (typeof valor === 'string' && valor.length > 100) {
        return valor.substring(0, 100) + '...';
    }
    return valor;
}

// Mostrar error
function mostrarError(mensaje) {
    elementos.errorMensaje.textContent = mensaje.split('\n')[0];
    
    // Si el mensaje tiene múltiples líneas, mostrar detalles
    const lineas = mensaje.split('\n');
    if (lineas.length > 1) {
        elementos.errorDetalles.textContent = lineas.slice(1).join('\n');
        elementos.errorDetalles.style.display = 'block';
    } else {
        elementos.errorDetalles.style.display = 'none';
    }
    
    elementos.error.style.display = 'block';
    elementos.error.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// Ocultar resultado
function ocultarResultado() {
    elementos.resultado.style.display = 'none';
}

// Ocultar error
function ocultarError() {
    elementos.error.style.display = 'none';
}

// Cerrar resultado
function cerrarResultado() {
    ocultarResultado();
}

// Estado de consulta
function setConsultando(consultando) {
    state.consultando = consultando;
    
    elementos.btnConsultar.disabled = consultando;
    elementos.cuitInput.disabled = consultando;
    
    if (consultando) {
        elementos.btnText.style.display = 'none';
        elementos.btnLoader.style.display = 'flex';
        elementos.form.classList.add('loading');
    } else {
        elementos.btnText.style.display = 'inline';
        elementos.btnLoader.style.display = 'none';
        elementos.form.classList.remove('loading');
    }
}
