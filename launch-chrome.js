/**
 * ============================================
 * Archivo: launch-chrome.js
 * Ubicación: /launch-chrome.js (raíz del proyecto)
 * Propósito: Iniciar Chrome en modo debugging
 * Uso: node launch-chrome.js
 * ============================================
 */

const { spawn } = require('child_process');
const config = require('./src/config/config');
const { logger } = require('./src/utils/helpers');

(async function launchChrome() {
    const chromePath = config.chrome.path;
    const userDataDir = config.chrome.userDataDir;
    const debuggingPort = config.chrome.debuggingPort;

    logger.info("🚀 Iniciando Chrome en modo debugging...");
    logger.info(`📁 Perfil: ${userDataDir}`);
    logger.info(`🔌 Puerto: ${debuggingPort}`);

    // Usar spawn con detached: true para que persista
    const chromeProcess = spawn(chromePath, [
        `--remote-debugging-port=${debuggingPort}`,
        `--user-data-dir=${userDataDir}`,
        '--disable-blink-features=AutomationControlled',
        '--disable-dev-shm-usage',
        '--no-sandbox'
    ], {
        detached: true,
        stdio: 'ignore'
    });

    chromeProcess.unref();

    logger.success("✅ Chrome iniciado correctamente.");
    logger.info("Ahora puedes ejecutar tus scripts de scraping.");
    logger.info("Ejemplo: node index.js");

})();
