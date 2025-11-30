/**
 * ChromeManager - Gestiona Chrome en modo debugging
 */

const { Builder } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const { spawn } = require('child_process');
const config = require('../config/config');
const {
    execPromise,
    getProcessIdByPort,
    isChromeDebugging,
    sleep,
    logger
} = require('../utils/helpers');

class ChromeManager {
    constructor() {
        this.chromeProcess = null;
        this.driver = null;
        this.chromePath = config.chrome.path;
        this.userDataDir = config.chrome.userDataDir;
        this.debuggingPort = config.chrome.debuggingPort;
    }

    /**
     * Cierra cualquier instancia existente de Chrome en modo debugging
     * @param {boolean} force - Si es true, fuerza el cierre aunque se pueda reutilizar
     */
    async closeExistingInstance(force = false) {
        const chromeIsDebugging = await isChromeDebugging(this.debuggingPort);

        if (chromeIsDebugging) {
            if (!force) {
                logger.info(`Instancia de Chrome detectada en puerto ${this.debuggingPort}. Reutilizando...`);
                return false; // No se cerró (se reutiliza)
            }

            logger.warn(`Se encontró una instancia de Chrome en modo depuración en el puerto ${this.debuggingPort}. Cerrándola...`);
            const pid = await getProcessIdByPort(this.debuggingPort);

            if (pid) {
                logger.debug(`PID encontrado: ${pid}. Cerrando proceso...`);
                try {
                    await execPromise(`taskkill /PID ${pid} /F`);
                    logger.success("Instancia anterior cerrada.");
                    // Espera para asegurarse de que el proceso se cierre correctamente
                    await sleep(4000);
                } catch (err) {
                    logger.error(`Error al cerrar proceso: ${err.message}`);
                }
            } else {
                logger.warn("No se pudo obtener el PID, pero se detectó una instancia.");
            }
        }
        return true; // Se cerró (o no existía)
    }

    /**
     * Inicia Chrome en modo debugging
     */
    async startChrome() {
        logger.info("Iniciando Chrome en modo depuración...");

        try {
            // Usar spawn con detached: true para que el proceso persista y no dependa del shell
            this.chromeProcess = spawn(this.chromePath, [
                `--remote-debugging-port=${this.debuggingPort}`,
                `--user-data-dir=${this.userDataDir}`,
                '--disable-blink-features=AutomationControlled',
                '--disable-dev-shm-usage',
                '--no-sandbox'
            ], {
                detached: true,
                stdio: 'ignore'
            });

            this.chromeProcess.unref();

            logger.success("Chrome iniciado en modo depuración con perfil aislado.");

            // Espera a que Chrome arranque correctamente
            await sleep(5000);
        } catch (err) {
            logger.error(`Error al iniciar Chrome: ${err.message}`);
            throw err;
        }
    }

    /**
     * Conecta Selenium al Chrome en modo debugging
     */
    async connectToChrome() {
        logger.info("Conectando a la instancia de Chrome en modo depuración...");

        let options = new chrome.Options();
        // Usar 127.0.0.1 en lugar de localhost para evitar problemas de resolución IPv6
        options.debuggerAddress(`127.0.0.1:${this.debuggingPort}`);

        try {
            this.driver = await new Builder()
                .forBrowser('chrome')
                .setChromeOptions(options)
                .build();

            // Ejecutar script para ocultar webdriver
            await this.driver.executeScript(`
                Object.defineProperty(navigator, 'webdriver', {
                    get: () => undefined
                });
            `);

            logger.success("Conexión establecida con Chrome.");
            return this.driver;
        } catch (err) {
            logger.error(`Error al conectar con Selenium: ${err.message}`);
            throw err;
        }
    }

    /**
     * Inicializa todo: cierra instancias previas (si es necesario), inicia Chrome y conecta Selenium
     */
    async initialize() {
        try {
            // Intentar reutilizar instancia existente
            const closed = await this.closeExistingInstance(false);

            // Si se cerró (o no existía), iniciar nueva instancia
            if (closed) {
                await this.startChrome();
            } else {
                logger.info("Saltando inicio de Chrome (reutilizando instancia).");
            }

            await this.connectToChrome();
            return this.driver;
        } catch (err) {
            logger.error(`Error en inicialización: ${err.message}`);
            throw err;
        }
    }

    /**
     * Cierra todo limpiamente
     */
    async cleanup() {
        try {
            if (this.driver) {
                logger.info("Cerrando driver de Selenium...");
                await this.driver.quit();
                logger.success("Driver cerrado.");
            }

            if (this.chromeProcess) {
                logger.info("Cerrando proceso de Chrome...");
                this.chromeProcess.kill();
                logger.success("Proceso de Chrome cerrado.");
            }
        } catch (err) {
            logger.error(`Error en cleanup: ${err.message}`);
        }
    }

    /**
     * Obtiene el driver actual
     */
    getDriver() {
        return this.driver;
    }
}

module.exports = ChromeManager;
