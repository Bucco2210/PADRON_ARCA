# Sistema de Consulta ARCA - Padrón de Contribuyentes

Sistema que permite consultar información de contribuyentes desde el servicio ARCA de AFIP mediante la ingesta de un CUIT.

## 📋 Requisitos Previos

- Node.js 16.0 o superior
- npm (incluido con Node.js)
- Certificado digital emitido por AFIP (`certificate.crt`)
- Clave privada correspondiente (`private.key`)
- CUIT habilitado para consumir servicios web de AFIP

## 🚀 Instalación

1. **Clonar o descargar el proyecto**

2. **Instalar dependencias:**
   ```bash
   npm install
   ```

3. **Verificar certificados:**
   - Asegúrate de que `certificate.crt` y `private.key` estén en el directorio raíz del proyecto
   - Verifica que el certificado esté vigente y asociado a tu CUIT

## ⚙️ Configuración

El sistema está configurado para usar el CUIT **23363520499** (extraído del CSR). Si necesitas cambiar el CUIT, edita la línea correspondiente en `main.js`:

```javascript
const CONFIG = {
  CUIT: 'TU_CUIT_AQUI',
  // ...
};
```

### Ambientes

- **Homologación (por defecto)**: Para pruebas y desarrollo
- **Producción**: Para uso real con datos de producción

Para usar producción, establece la variable de entorno:
```bash
export ARCA_PRODUCTION=true
node main.js
```

O en Windows:
```bash
set ARCA_PRODUCTION=true
node main.js
```

O modifica directamente en `main.js`:
```javascript
PRODUCTION: true  // en lugar de false
```

## 📖 Uso

### Interfaz Web (Recomendado)

El sistema incluye una interfaz web moderna. Para iniciar el servidor:

```bash
npm start
```

Esto iniciará el servidor en `http://localhost:3000`. Abre tu navegador y accede a esa URL.

**Características de la interfaz web:**
- ✅ Diseño moderno y responsive
- ✅ Validación en tiempo real del CUIT
- ✅ Indicador de estado del servicio
- ✅ Visualización clara de resultados
- ✅ Manejo de errores con mensajes detallados

### Modo CLI (Línea de comandos)

Si prefieres usar la línea de comandos:

```bash
npm run cli
```

O directamente:

```bash
node main.js
```

El sistema te pedirá ingresar un CUIT (11 dígitos, sin guiones) y mostrará la información del contribuyente.

### Listar métodos disponibles

Para ver todos los métodos disponibles en el servicio:

```bash
npm test
```

O directamente:

```bash
node main.js --metodos
```

## 📁 Estructura del Proyecto

```
PADRON_ARCA/
├── certificate.crt          # Certificado X.509 de AFIP
├── private.key              # Clave privada del certificado
├── request.csr              # Solicitud de certificado (CSR)
├── package.json             # Dependencias del proyecto (Node.js)
├── package-lock.json        # Lock file de dependencias (generado automáticamente)
├── main.js                  # Lógica principal de consulta ARCA
├── server.js                # Servidor Express para la interfaz web
├── README.md                # Este archivo
├── .gitignore               # Archivos a ignorar en git
├── ta_files/                # Directorio para tokens de acceso (se crea automáticamente)
└── public/                  # Archivos estáticos de la interfaz web
    ├── index.html           # Página principal
    ├── styles.css           # Estilos CSS
    └── app.js               # JavaScript del frontend
```

## 🔒 Seguridad

- **NUNCA** subas `certificate.crt` o `private.key` a repositorios públicos
- Agrega estos archivos a `.gitignore`:
  ```
  certificate.crt
  private.key
  *.key
  *.crt
  ta_files/
  ```
- Mantén tus certificados seguros y con permisos restrictivos

## 🛠️ Funcionalidades

- ✅ Consulta de información de contribuyentes por CUIT
- ✅ Validación de formato de CUIT
- ✅ Manejo automático de tokens de acceso (TA)
- ✅ Firma WSSE automática
- ✅ Soporte para ambiente de homologación y producción
- ✅ Listado de métodos disponibles del servicio
- ✅ Manejo de errores y mensajes informativos

## 📝 Ejemplo de Uso

### Interfaz Web

1. Inicia el servidor:
   ```bash
   npm start
   ```

2. Abre tu navegador en `http://localhost:3000`

3. Ingresa un CUIT en el formulario y haz clic en "Consultar"

4. Los resultados se mostrarán en la interfaz con formato claro y organizado

### Línea de Comandos

```bash
$ npm run cli
============================================================
Sistema de Consulta ARCA - Padrón de Contribuyentes
============================================================

Verificando certificados...
✓ Certificados encontrados

Configurando servicio en ambiente: HOMOLOGACIÓN
✓ Servicio configurado correctamente

------------------------------------------------------------
Ingrese el CUIT a consultar (11 dígitos, sin guiones): 20123456789

Consultando información del CUIT: 20123456789...

============================================================
✓ CONSULTA EXITOSA

Información del contribuyente:
------------------------------------------------------------
denominacion: EMPRESA EJEMPLO S.A.
domicilioFiscal: ...
estadoClave: ACTIVO
...
============================================================
```

## ⚠️ Solución de Problemas

### Error: "No se encontró el certificado"
- Verifica que `certificate.crt` y `private.key` estén en el directorio del proyecto
- Verifica que los nombres de archivo coincidan exactamente

### Error: "Error al consultar CUIT"
- Verifica que el certificado esté vigente
- Verifica que el CUIT esté habilitado para consumir servicios web
- Asegúrate de estar usando el ambiente correcto (homologación/producción)
- Verifica tu conexión a internet

### Error de autenticación
- Verifica que el certificado corresponda a la clave privada
- Verifica que el certificado esté asociado al CUIT configurado
- En homologación, asegúrate de haber obtenido el certificado desde WSASS

## 📚 Referencias

- [Documentación ARCA](https://www.arca.gob.ar/)
- [Librería @afipsdk/afip.js](https://github.com/AfipSDK/afip.js)
- [Documentación AFIP SDK](https://docs.afipsdk.com/integracion)
- [AFIP - Servicios Web](https://www.afip.gob.ar/fe/documentos/manual_desarrollador_COMPG_v2_10.pdf)

## 📄 Licencia

Este proyecto es de uso personal/empresarial. Asegúrate de cumplir con los términos y condiciones de AFIP para el uso de sus servicios web.

## 👤 Autor

Sistema desarrollado para consulta del padrón ARCA de AFIP.
