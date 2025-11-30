# 🤖 Proyecto Automatizado de Videos - Web Scraping

Sistema modular de web scraping usando Selenium con Chrome en modo debugging para evitar detección de automatización.

## 📋 Requisitos

- Node.js (v14 o superior)
- Google Chrome instalado
- Windows (PowerShell)

## 🚀 Instalación

```powershell
# Instalar dependencias
npm install
```

## 📁 Estructura del Proyecto

```
proyectoautomatizadovideos/
├── src/
│   ├── core/
│   │   ├── ChromeManager.js       # Gestión de Chrome en modo debug
│   │   └── BaseScraper.js         # Clase base para scrapers
│   ├── scrapers/
│   │   └── (scrapers específicos por IA)
│   ├── utils/
│   │   └── helpers.js             # Funciones auxiliares
│   └── config/
│       └── config.js              # Configuración centralizada
├── index.js                       # Punto de entrada
├── package.json
└── README.md
```

## 💻 Uso Básico

### 1. Iniciar Chrome (Recomendado)
Para mayor estabilidad, inicia Chrome primero con el script dedicado:

```powershell
node launch-chrome.js
```

Esto abrirá Chrome y lo dejará listo para recibir comandos.

### 2. Ejecutar Scraper
Una vez abierto Chrome, ejecuta el script principal:

```powershell
node index.js
```

Esto conectará con Chrome, abrirá Google y Perplexity, y dejará todo listo para trabajar.

## 🛠️ Crear un Scraper Personalizado

```javascript
const BaseScraper = require('./src/core/BaseScraper');

class MiScraper extends BaseScraper {
  async extractData() {
    // Tu lógica de scraping aquí
    await this.navigate('https://example.com');
    await this.click('.button-selector');
    const data = await this.getText('.data-selector');
    return data;
  }
}

// Usar el scraper
const scraper = new MiScraper();
await scraper.initialize();
await scraper.extractData();
await scraper.cleanup();
```

## ⚙️ Configuración

Edita `src/config/config.js` para ajustar:
- Ruta de Chrome
- Puerto de debugging
- Timeouts
- Delays entre acciones

## 🔍 Características Principales

✅ **Sin detección de automatización**
- Chrome en modo debugging
- Eliminación de flags de webdriver
- Delays aleatorios entre acciones

✅ **Modular y escalable**
- Clase base reutilizable
- Fácil crear nuevos scrapers
- Configuración centralizada

✅ **Logging detallado**
- Seguimiento de todas las operaciones
- Timestamps en cada acción
- Niveles de log (info, success, error, debug)

## 📝 Métodos Disponibles en BaseScraper

- `initialize()` - Inicializa el navegador
- `navigate(url)` - Navega a una URL
- `waitForElement(selector)` - Espera un elemento
- `click(selector)` - Click en elemento
- `typeText(selector, text)` - Escribe texto
- `getText(selector)` - Obtiene texto
- `takeScreenshot(filepath)` - Toma screenshot
- `executeScript(script)` - Ejecuta JavaScript
- `cleanup()` - Limpia recursos

## 🎯 Próximos Pasos

1. Crear scrapers específicos para cada IA
2. Implementar sistema de colas
3. Agregar manejo de errores avanzado
4. Sistema de reintentos automáticos
