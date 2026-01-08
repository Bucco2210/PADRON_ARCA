#!/usr/bin/env node
/**
 * Sistema de consulta ARCA - Padrón de Contribuyentes
 * Permite consultar información de un CUIT desde el servicio ARCA de AFIP
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import Afip from '@afipsdk/afip.js';
import readline from 'readline';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configuración
export const CONFIG = {
  CUIT: '23363520499', // CUIT extraído del CSR
  CERT_PATH: path.join(__dirname, 'certificate.crt'),
  KEY_PATH: path.join(__dirname, 'private.key'),
  TA_FILES_PATH: path.join(__dirname, 'ta_files'),
  PRODUCTION: process.env.ARCA_PRODUCTION === 'true' || false
};

/**
 * Verifica que existan los certificados necesarios
 */
export function verificarCertificados() {
  if (!fs.existsSync(CONFIG.CERT_PATH)) {
    throw new Error(`No se encontró el certificado en: ${CONFIG.CERT_PATH}`);
  }
  
  if (!fs.existsSync(CONFIG.KEY_PATH)) {
    throw new Error(`No se encontró la clave privada en: ${CONFIG.KEY_PATH}`);
  }
  
  // Crear directorio para tokens si no existe
  if (!fs.existsSync(CONFIG.TA_FILES_PATH)) {
    fs.mkdirSync(CONFIG.TA_FILES_PATH, { recursive: true });
  }
}

/**
 * Inicializa el cliente AFIP
 */
export function inicializarClienteAFIP() {
  try {
    // Leer certificados
    const cert = fs.readFileSync(CONFIG.CERT_PATH);
    const key = fs.readFileSync(CONFIG.KEY_PATH);
    
    // Crear instancia de AFIP
    const afip = new Afip({
      CUIT: parseInt(CONFIG.CUIT),
      cert: cert,
      key: key,
      production: CONFIG.PRODUCTION,
      ta_folder: CONFIG.TA_FILES_PATH
    });
    
    return afip;
  } catch (error) {
    throw new Error(`Error al inicializar cliente AFIP: ${error.message}`);
  }
}

/**
 * Valida el formato de un CUIT
 */
export function validarCUIT(cuit) {
  const cuitLimpio = cuit.replace(/[-\s]/g, '');
  
  if (!/^\d{11}$/.test(cuitLimpio)) {
    return {
      valido: false,
      mensaje: `El CUIT debe tener 11 dígitos. Se recibió: ${cuit}`
    };
  }
  
  return {
    valido: true,
    cuit: cuitLimpio
  };
}

/**
 * Obtiene el Ticket de Acceso (TA) con mejor manejo de errores y diagnóstico
 */
async function obtenerTA(afip, servicio) {
  try {
    // Verificar si hay un TA guardado y válido
    const taPath = path.join(CONFIG.TA_FILES_PATH, `TA-${servicio}-${CONFIG.CUIT}.xml`);
    
    if (fs.existsSync(taPath)) {
      try {
        const taContent = fs.readFileSync(taPath, 'utf8');
        // Verificar si el TA sigue siendo válido (básico - la librería debería hacerlo)
        // Por ahora, intentamos obtener uno nuevo
      } catch (error) {
        // Si hay error leyendo el TA guardado, continuar para obtener uno nuevo
      }
    }
    
    // Intentar obtener el TA
    const ta = await afip.GetServiceTA(servicio);
    
    if (!ta) {
      throw new Error('No se obtuvo respuesta del TA desde WSAA');
    }
    
    // Verificar estructura del TA
    if (ta.credentials) {
      if (!ta.credentials.token || !ta.credentials.sign) {
        throw new Error('El TA no contiene token o sign válidos');
      }
      return ta;
    } else if (ta.token && ta.sign) {
      // Formato alternativo del TA
      return {
        credentials: {
          token: ta.token,
          sign: ta.sign
        }
      };
    } else {
      throw new Error('El TA no tiene el formato esperado');
    }
  } catch (error) {
    // Si el error es 401, es un problema de autenticación con WSAA
    if (error.message && (error.message.includes('401') || error.message.includes('Unauthorized'))) {
      throw new Error(`Error 401 al autenticarse con WSAA. El certificado puede no estar asociado al servicio WSAA o al CUIT ${CONFIG.CUIT}. Verifica en AFIP que el certificado esté correctamente asociado.`);
    }
    throw error;
  }
}

/**
 * Consulta información de un CUIT en el padrón ARCA
 */
export async function consultarCUIT(afip, cuitConsultar) {
  try {
    // Validar CUIT
    const validacion = validarCUIT(cuitConsultar);
    if (!validacion.valido) {
      return {
        error: true,
        mensaje: validacion.mensaje
      };
    }
    
    const cuit = validacion.cuit;
    
    // Intentar primero con RegisterScope (método recomendado de la librería)
    if (afip.RegisterScope && typeof afip.RegisterScope.getPersona === 'function') {
      try {
        const response = await afip.RegisterScope.getPersona(parseInt(cuit));
        return {
          error: false,
          datos: response,
          servicioUsado: 'RegisterScope'
        };
      } catch (error) {
        // Si RegisterScope falla, continuar con otros métodos
        console.log('RegisterScope no disponible o falló, intentando otros métodos...');
      }
    }
    
    // Lista de servicios de padrón a intentar (en orden de preferencia)
    const serviciosPadron = [
      'ws_sr_constancia_inscripcion'  // Servicio alternativo
    ];
    
    let ultimoError = null;
    let erroresDetallados = [];
    
    // Intentar con cada servicio hasta que uno funcione
    for (const servicio of serviciosPadron) {
      try {
        // Obtener Ticket de Acceso (TA) para el servicio usando función mejorada
        const ta = await obtenerTA(afip, servicio);
        
        if (!ta || !ta.credentials) {
          throw new Error('No se obtuvo respuesta del TA');
        }
        
        if (!ta.credentials.token || !ta.credentials.sign) {
          throw new Error('El TA no contiene las credenciales necesarias');
        }
        
        // Crear cliente SOAP
        const soapClient = await afip.CreateSoapClient(servicio);
        
        // Preparar parámetros de autenticación
        const auth = {
          Token: ta.credentials.token,
          Sign: ta.credentials.sign,
          Cuit: afip.CUIT
        };
        
        // Realizar consulta - intentar diferentes formatos de parámetros
        let response;
        let formatoUsado = '';
        
        // Formato 1: con Auth y cuit (formato estándar)
        try {
          const params1 = {
            Auth: auth,
            cuit: parseInt(cuit)
          };
          response = await soapClient.getPersona(params1);
          formatoUsado = 'Auth + cuit';
        } catch (err1) {
          // Formato 2: con Auth y idPersona
          try {
            const params2 = {
              Auth: auth,
              idPersona: parseInt(cuit)
            };
            response = await soapClient.getPersona(params2);
            formatoUsado = 'Auth + idPersona';
          } catch (err2) {
            // Formato 3: con token, sign, cuitRepresentada e idPersona
            try {
              const params3 = {
                token: ta.credentials.token,
                sign: ta.credentials.sign,
                cuitRepresentada: afip.CUIT,
                idPersona: parseInt(cuit)
              };
              response = await soapClient.getPersona(params3);
              formatoUsado = 'token + sign + cuitRepresentada + idPersona';
            } catch (err3) {
              // Formato 4: solo con cuit (sin Auth)
              try {
                const params4 = {
                  cuit: parseInt(cuit)
                };
                response = await soapClient.getPersona(params4);
                formatoUsado = 'solo cuit';
              } catch (err4) {
                // Formato 5: con Auth y cuitRepresentada
                try {
                  const params5 = {
                    Auth: auth,
                    cuitRepresentada: afip.CUIT,
                    idPersona: parseInt(cuit)
                  };
                  response = await soapClient.getPersona(params5);
                  formatoUsado = 'Auth + cuitRepresentada + idPersona';
                } catch (err5) {
                  throw new Error(`Todos los formatos fallaron. Último error: ${err1.message}`);
                }
              }
            }
          }
        }
        
        return {
          error: false,
          datos: response,
          servicioUsado: servicio,
          formatoUsado: formatoUsado
        };
        
      } catch (error) {
        const errorMsg = error.message || 'Error desconocido';
        erroresDetallados.push(`${servicio}: ${errorMsg}`);
        ultimoError = error;
        
        // Si es un error 401, continuar con el siguiente servicio
        if (errorMsg.includes('401') || errorMsg.includes('Unauthorized')) {
          continue;
        }
        
        // Si es un error de TA, puede ser que el certificado no esté asociado
        if (errorMsg.includes('TA') || errorMsg.includes('Token')) {
          continue;
        }
        
        // Si es otro tipo de error, puede ser un problema más serio
        if (!errorMsg.includes('Request failed')) {
          throw error;
        }
      }
    }
    
    // Si llegamos aquí, todos los servicios fallaron
    const mensajeError = ultimoError ? ultimoError.message : 'Todos los servicios de padrón fallaron';
    
    let mensajeDetallado = `Error al consultar CUIT: ${mensajeError}\n\n`;
    if (erroresDetallados.length > 0) {
      mensajeDetallado += `Errores detallados por servicio:\n`;
      erroresDetallados.forEach((err, idx) => {
        mensajeDetallado += `${idx + 1}. ${err}\n`;
      });
      mensajeDetallado += `\n`;
    }
    mensajeDetallado += `Posibles causas:\n`;
    mensajeDetallado += `\n1. El servicio puede estar temporalmente no disponible\n`;
    mensajeDetallado += `2. Problema de conectividad con los servidores de AFIP\n`;
    mensajeDetallado += `3. El formato de los parámetros puede no ser el esperado por el servicio\n`;
    mensajeDetallado += `\nIntenta nuevamente en unos momentos o verifica la documentación: https://docs.afipsdk.com/integracion`;
    
    return {
      error: true,
      mensaje: mensajeDetallado
    };
    
  } catch (error) {
    return {
      error: true,
      mensaje: `Error inesperado: ${error.message}`
    };
  }
}

/**
 * Función de diagnóstico para verificar la configuración
 */
export async function diagnosticarConfiguracion(afip) {
  const diagnosticos = [];
  
  try {
    // Verificar que el cliente AFIP esté inicializado
    if (!afip) {
      diagnosticos.push({ tipo: 'error', mensaje: 'Cliente AFIP no inicializado' });
      return diagnosticos;
    }
    
    diagnosticos.push({ tipo: 'info', mensaje: `CUIT configurado: ${afip.CUIT}` });
    diagnosticos.push({ tipo: 'info', mensaje: `Ambiente: ${CONFIG.PRODUCTION ? 'PRODUCCIÓN' : 'HOMOLOGACIÓN'}` });
    
    // Verificar certificados
    try {
      const cert = fs.readFileSync(CONFIG.CERT_PATH);
      const certInfo = cert.toString();
      if (certInfo.includes('BEGIN CERTIFICATE')) {
        diagnosticos.push({ tipo: 'success', mensaje: 'Certificado encontrado y válido' });
      }
    } catch (error) {
      diagnosticos.push({ tipo: 'error', mensaje: `Error al leer certificado: ${error.message}` });
    }
    
    try {
      const key = fs.readFileSync(CONFIG.KEY_PATH);
      const keyInfo = key.toString();
      if (keyInfo.includes('BEGIN PRIVATE KEY') || keyInfo.includes('BEGIN RSA PRIVATE KEY')) {
        diagnosticos.push({ tipo: 'success', mensaje: 'Clave privada encontrada y válida' });
      }
    } catch (error) {
      diagnosticos.push({ tipo: 'error', mensaje: `Error al leer clave privada: ${error.message}` });
    }
    
    // Intentar obtener TA para verificar autenticación
    try {
      const ta = await obtenerTA(afip, 'ws_sr_constancia_inscripcion');
      if (ta && ta.credentials && ta.credentials.token && ta.credentials.sign) {
        diagnosticos.push({ tipo: 'success', mensaje: 'Token de Acceso obtenido correctamente para ws_sr_padron_a5' });
      } else {
        diagnosticos.push({ tipo: 'error', mensaje: 'No se pudo obtener Token de Acceso válido para ws_sr_padron_a5' });
      }
    } catch (error) {
      let mensajeError = `Error al obtener TA para ws_sr_padron_a5: ${error.message}`;
      
      // Si es error 401, agregar información más específica
      if (error.message && (error.message.includes('401') || error.message.includes('Unauthorized'))) {
        mensajeError += '\n\nEste error 401 indica que el certificado no está siendo aceptado por WSAA.';
        mensajeError += '\nPosibles causas:';
        mensajeError += '\n1. El certificado no está asociado al servicio WSAA en AFIP';
        mensajeError += '\n2. El certificado no corresponde al CUIT configurado';
        mensajeError += '\n3. El certificado está vencido o es inválido';
        mensajeError += '\n\nPara resolver:';
        mensajeError += '\n- En HOMOLOGACIÓN: Verifica en WSASS (https://wsass.afip.gov.ar/) que el certificado esté asociado';
        mensajeError += '\n- En PRODUCCIÓN: Verifica en el portal de AFIP > Administrador de Relaciones de Clave Fiscal';
      }
      
      diagnosticos.push({ 
        tipo: 'error', 
        mensaje: mensajeError
      });
    }
    
    // Verificar si RegisterScope está disponible
    if (afip.RegisterScope && typeof afip.RegisterScope.getPersona === 'function') {
      diagnosticos.push({ tipo: 'success', mensaje: 'RegisterScope.getPersona está disponible' });
    } else {
      diagnosticos.push({ tipo: 'warning', mensaje: 'RegisterScope.getPersona no está disponible' });
    }
    
  } catch (error) {
    diagnosticos.push({ tipo: 'error', mensaje: `Error en diagnóstico: ${error.message}` });
  }
  
  return diagnosticos;
}

/**
 * Lista los métodos disponibles en el servicio
 */
async function listarMetodos(afip) {
  try {
    console.log('\n=== Métodos disponibles en el servicio ===');
    
    // Intentar obtener métodos del cliente SOAP
    try {
      const soapClient = await afip.CreateSoapClient('ws_sr_constancia_inscripcion');
      const metodos = Object.keys(soapClient);
      
      metodos.forEach(metodo => {
        if (typeof soapClient[metodo] === 'function') {
          console.log(`  - ${metodo}`);
        }
      });
    } catch (error) {
      // Si CreateSoapClient no está disponible, mostrar métodos de la instancia afip
      console.log('Métodos disponibles en la instancia AFIP:');
      const metodos = Object.keys(afip);
      metodos.forEach(metodo => {
        if (typeof afip[metodo] === 'function') {
          console.log(`  - ${metodo}`);
        }
      });
    }
    
    console.log('\nPara más información, consulta: https://docs.afipsdk.com/integracion\n');
  } catch (error) {
    console.error(`Error al listar métodos: ${error.message}`);
  }
}

/**
 * Crea una interfaz de lectura para entrada del usuario
 */
function crearInterfazLectura() {
  return readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
}

/**
 * Solicita entrada del usuario
 */
function solicitarEntrada(rl, pregunta) {
  return new Promise((resolve) => {
    rl.question(pregunta, (respuesta) => {
      resolve(respuesta.trim());
    });
  });
}

/**
 * Función principal
 */
async function main() {
  console.log('='.repeat(60));
  console.log('Sistema de Consulta ARCA - Padrón de Contribuyentes');
  console.log('='.repeat(60));
  
  try {
    // Verificar certificados
    console.log('\nVerificando certificados...');
    verificarCertificados();
    console.log('✓ Certificados encontrados');
    
    // Inicializar cliente
    const ambiente = CONFIG.PRODUCTION ? 'PRODUCCIÓN' : 'HOMOLOGACIÓN';
    console.log(`\nConfigurando servicio en ambiente: ${ambiente}`);
    const afip = inicializarClienteAFIP();
    console.log('✓ Servicio configurado correctamente');
    
    // Si se solicita listar métodos
    if (process.argv.includes('--metodos')) {
      await listarMetodos(afip);
      process.exit(0);
    }
    
    // Solicitar CUIT al usuario
    const rl = crearInterfazLectura();
    console.log('\n' + '-'.repeat(60));
    const cuitConsultar = await solicitarEntrada(
      rl,
      'Ingrese el CUIT a consultar (11 dígitos, sin guiones): '
    );
    rl.close();
    
    if (!cuitConsultar) {
      console.log('Error: Debe ingresar un CUIT');
      process.exit(1);
    }
    
    // Realizar consulta
    console.log(`\nConsultando información del CUIT: ${cuitConsultar}...`);
    const resultado = await consultarCUIT(afip, cuitConsultar);
    
    // Mostrar resultado
    console.log('\n' + '='.repeat(60));
    if (resultado.error) {
      console.log('❌ ERROR');
      console.log(`Mensaje: ${resultado.mensaje}`);
    } else {
      console.log('✓ CONSULTA EXITOSA');
      console.log('\nInformación del contribuyente:');
      console.log('-'.repeat(60));
      
      // Formatear y mostrar los datos
      const datos = resultado.datos;
      if (datos && typeof datos === 'object') {
        mostrarObjeto(datos, '');
      } else {
        console.log(datos);
      }
    }
    
    console.log('='.repeat(60));
    
  } catch (error) {
    console.error(`\n❌ Error: ${error.message}`);
    
    if (error.message.includes('No se encontró')) {
      console.log('\nAsegúrate de que los archivos "certificate.crt" y "private.key"');
      console.log('estén en el directorio del proyecto.');
    }
    
    process.exit(1);
  }
}

/**
 * Muestra un objeto de forma formateada
 */
function mostrarObjeto(obj, indentacion = '') {
  for (const [clave, valor] of Object.entries(obj)) {
    if (valor && typeof valor === 'object' && !Array.isArray(valor)) {
      console.log(`${indentacion}${clave}:`);
      mostrarObjeto(valor, indentacion + '  ');
    } else if (Array.isArray(valor)) {
      console.log(`${indentacion}${clave}:`);
      valor.forEach((item, index) => {
        console.log(`${indentacion}  [${index}]:`);
        if (item && typeof item === 'object') {
          mostrarObjeto(item, indentacion + '    ');
        } else {
          console.log(`${indentacion}    ${item}`);
        }
      });
    } else {
      console.log(`${indentacion}${clave}: ${valor}`);
    }
  }
}

// Ejecutar función principal
main().catch(error => {
  console.error('Error inesperado:', error);
  process.exit(1);
});
