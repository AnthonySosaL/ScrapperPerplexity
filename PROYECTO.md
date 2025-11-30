# 📋 Proyecto de Automatización de Videos

> **Fecha de inicio:** 30 de noviembre de 2025  
> **Estado:** En desarrollo inicial

---

## 📝 Descripción del Proyecto

Este documento sirve como guía central y registro de todo lo que se vaya creando en el proyecto de automatización de videos.

---

## 🎯 Objetivos

- [x] Definir los objetivos principales del proyecto
- [x] Establecer la estructura de archivos y carpetas
- [x] Documentar cada componente desarrollado
- [x] Crear sistema modular de web scraping
- [ ] Implementar scrapers específicos por IA

---

## 📂 Estructura del Proyecto

```
proyectoautomatizadovideos/
├── src/
│   ├── core/
│   │   ├── ChromeManager.js       # Gestión de Chrome en modo debug
│   │   └── BaseScraper.js         # Clase base para scrapers
│   ├── scrapers/
│   │   └── .gitkeep               # (scrapers específicos por IA)
│   ├── utils/
│   │   └── helpers.js             # Funciones auxiliares
│   └── config/
│       └── config.js              # Configuración centralizada
├── index.js                       # Punto de entrada
├── package.json                   # Dependencias
├── README.md                      # Guía de uso
└── PROYECTO.md                    # Este archivo
```

---

## 🔧 Componentes Desarrollados

### 1. Documentación Inicial
- **Archivo:** `PROYECTO.md`
- **Fecha:** 30/11/2025
- **Descripción:** Documento maestro para organizar el proyecto
- **Estado:** ✅ Completado

### 2. ChromeManager (Core)
- **Archivo:** `src/core/ChromeManager.js`
- **Fecha:** 30/11/2025
- **Descripción:** Gestiona Chrome en modo debugging, evita detección de automatización
- **Funcionalidades:**
  - Cierra instancias previas de Chrome
  - Inicia Chrome con flags anti-detección
  - Conecta Selenium al navegador
  - Manejo de ciclo de vida completo
- **Estado:** ✅ Completado

### 3. BaseScraper (Core)
- **Archivo:** `src/core/BaseScraper.js`
- **Fecha:** 30/11/2025
- **Descripción:** Clase base reutilizable para crear scrapers específicos
- **Funcionalidades:**
  - Navegación segura
  - Espera inteligente de elementos
  - Click y typing con delays humanos
  - Extracción de texto
  - Screenshots
  - Ejecución de JavaScript
- **Estado:** ✅ Completado

### 4. Helpers (Utilidades)
- **Archivo:** `src/utils/helpers.js`
- **Fecha:** 30/11/2025
- **Descripción:** Funciones auxiliares del sistema
- **Funcionalidades:**
  - Ejecución de comandos async
  - Detección de Chrome debugging
  - Obtención de PID por puerto
  - Sistema de logging con timestamps
  - Delays aleatorios
- **Estado:** ✅ Completado

### 5. Configuración
- **Archivo:** `src/config/config.js`
- **Fecha:** 30/11/2025
- **Descripción:** Configuración centralizada del proyecto
- **Parámetros:**
  - Rutas de Chrome
  - Puerto de debugging (9222)
  - Timeouts y reintentos
  - Delays entre acciones
- **Estado:** ✅ Completado

### 6. Sistema de Paquetes
- **Archivo:** `package.json`
- **Fecha:** 30/11/2025
- **Descripción:** Gestión de dependencias
- **Dependencias:**
  - selenium-webdriver
- **Estado:** ✅ Completado

### 7. Punto de Entrada
- **Archivo:** `index.js`
- **Fecha:** 30/11/2025
- **Descripción:** Ejemplo de uso del sistema
- **Estado:** ✅ Completado

### 8. Documentación de Uso
- **Archivo:** `README.md`
- **Fecha:** 30/11/2025
- **Descripción:** Guía completa de uso y referencia
- **Estado:** ✅ Completado

### 9. Perplexity AI Scraper
- **Archivo:** `src/scrapers/PerplexityScraper.js`
- **Fecha:** 30/11/2025
- **Descripción:** Scraper específico para Perplexity AI
- **Funcionalidades:**
  - Abre múltiples pestañas (Google + Perplexity)
  - Envía preguntas a Perplexity
  - Extrae respuestas
  - Gestión de pestañas
- **Estado:** ✅ Completado

---

## 📚 Tecnologías y Herramientas

- **Node.js** - Runtime de JavaScript
- **Selenium WebDriver** - Automatización del navegador
- **Chrome** - Navegador en modo debugging
- **PowerShell** - Shell para Windows

---

## 🚀 Próximos Pasos

1. **Instalar dependencias:** Ejecutar `npm install`
2. **Probar sistema base:** Ejecutar `node index.js`
3. **Crear scraper específico:** Para la IA que se va a scrapear
4. **Implementar lógica de extracción:** Según los datos necesarios
5. **Agregar sistema de persistencia:** Guardar datos extraídos

---

## 📌 Notas Importantes

- Este documento se actualiza conforme avanza el proyecto
- Cada componente se registra con fecha y estado
- El sistema es **modular y escalable** - fácil agregar nuevos scrapers
- Chrome se ejecuta en **modo debugging** para evitar detección
- Todos los scrapers heredan de `BaseScraper` para reutilizar código

---

## 🔧 Características del Sistema

✅ **Anti-detección de automatización**
- Chrome en modo debugging
- Eliminación de flags de webdriver
- Delays aleatorios entre acciones
- Typing letra por letra

✅ **Arquitectura modular**
- Separación de responsabilidades
- Fácil mantener y extender
- Configuración centralizada
- Logging detallado

✅ **Robusto y confiable**
- Manejo de errores
- Limpieza automática de recursos
- Cierre de instancias previas
- Timeouts configurables

---

## 🔄 Historial de Cambios

| Fecha | Cambio | Responsable |
|-------|--------|-------------|
| 30/11/2025 08:22 | Creación del documento inicial | Sistema |
| 30/11/2025 08:44 | Arquitectura completa implementada | Sistema |
| 30/11/2025 08:44 | ChromeManager, BaseScraper, helpers, config creados | Sistema |
| 30/11/2025 08:44 | Package.json y README agregados | Sistema |
| 30/11/2025 08:53 | ChromeManager arreglado, PerplexityScraper creado | Sistema |

