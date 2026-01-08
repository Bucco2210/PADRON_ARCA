#!/usr/bin/env node
/**
 * Servidor Express para la aplicación web de consulta ARCA
 */

import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { consultarCUIT, inicializarClienteAFIP, verificarCertificados, diagnosticarConfiguracion, CONFIG } from './main.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Inicializar cliente AFIP una vez al iniciar el servidor
let afipClient = null;

async function inicializarServicio() {
  try {
    verificarCertificados();
    afipClient = inicializarClienteAFIP();
    console.log('✓ Servicio ARCA inicializado correctamente');
  } catch (error) {
    console.error('❌ Error al inicializar servicio:', error.message);
  }
}

// Ruta principal - servir index.html
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// API: Consultar CUIT
app.post('/api/consultar', async (req, res) => {
  try {
    const { cuit } = req.body;

    if (!cuit) {
      return res.status(400).json({
        error: true,
        mensaje: 'Debe proporcionar un CUIT'
      });
    }

    if (!afipClient) {
      return res.status(503).json({
        error: true,
        mensaje: 'Servicio no inicializado. Verifica los certificados.'
      });
    }

    const resultado = await consultarCUIT(afipClient, cuit);
    
    if (resultado.error) {
      return res.status(400).json(resultado);
    }

    res.json(resultado);
  } catch (error) {
    res.status(500).json({
      error: true,
      mensaje: `Error inesperado: ${error.message}`
    });
  }
});

// API: Estado del servicio
app.get('/api/estado', (req, res) => {
  res.json({
    servicio: 'ARCA - Padrón de Contribuyentes',
    estado: afipClient ? 'activo' : 'inactivo',
    ambiente: CONFIG.PRODUCTION ? 'PRODUCCIÓN' : 'HOMOLOGACIÓN',
    cuit: CONFIG.CUIT
  });
});

// API: Diagnóstico del sistema
app.get('/api/diagnostico', async (req, res) => {
  try {
    if (!afipClient) {
      return res.status(503).json({
        error: true,
        mensaje: 'Servicio no inicializado'
      });
    }
    
    const diagnosticos = await diagnosticarConfiguracion(afipClient);
    
    res.json({
      error: false,
      diagnosticos: diagnosticos
    });
  } catch (error) {
    res.status(500).json({
      error: true,
      mensaje: `Error en diagnóstico: ${error.message}`
    });
  }
});

// Iniciar servidor
async function iniciarServidor() {
  await inicializarServicio();
  
  app.listen(PORT, () => {
    console.log('='.repeat(60));
    console.log('Servidor ARCA iniciado');
    console.log('='.repeat(60));
    console.log(`✓ Servidor corriendo en http://localhost:${PORT}`);
    console.log(`✓ Ambiente: ${CONFIG.PRODUCTION ? 'PRODUCCIÓN' : 'HOMOLOGACIÓN'}`);
    console.log(`✓ CUIT configurado: ${CONFIG.CUIT}`);
    console.log('='.repeat(60));
  });
}

iniciarServidor().catch(error => {
  console.error('Error al iniciar servidor:', error);
  process.exit(1);
});
