/**
 * ============================================
 * Archivo: BaseScraper.js
 * Ubicación: /src/core/BaseScraper.js
 * Propósito: Clase base para todos los scrapers
 * Descripción: Proporciona métodos comunes para scraping con Selenium
 * ============================================
 */

const { By, until } = require('selenium-webdriver');
const ChromeManager = require('../managers/ChromeManager');
const config = require('../config/config');
const { logger, randomDelay } = require('../utils/helpers');

class BaseScraper {
    constructor() {
        this.chromeManager = new ChromeManager();
        this.driver = null;
    }

    /**
     * Inicializa el scraper
     */
    async initialize() {
        logger.info("Inicializando scraper...");
        this.driver = await this.chromeManager.initialize();

        // Configurar timeouts
        await this.driver.manage().setTimeouts({
            implicit: config.scraping.implicitWait,
            pageLoad: config.scraping.pageLoadTimeout
        });

        logger.success("Scraper inicializado correctamente.");
    }

    /**
     * Navega a una URL de forma segura
     */
    async navigate(url) {
        logger.info(`Navegando a: ${url}`);
        await this.driver.get(url);
        await randomDelay(); // Delay aleatorio para parecer humano
        logger.success(`Página cargada: ${url}`);
    }

    /**
     * Espera a que un elemento esté presente
     */
    async waitForElement(selector, timeout = config.scraping.defaultTimeout, by = By.css) {
        try {
            logger.debug(`🔍 Esperando elemento: ${selector}`);
            const element = await this.driver.wait(
                until.elementLocated(by(selector)),
                timeout
            );
            await this.driver.wait(until.elementIsVisible(element), timeout);
            logger.debug(`🔍 Elemento encontrado: ${selector}`);
            return element;
        } catch (err) {
            logger.error(`❌ Elemento no encontrado: ${selector}`);
            throw err;
        }
    }

    /**
     * Click seguro en un elemento
     */
    async click(selector, by = By.css) {
        const element = await this.waitForElement(selector, config.scraping.defaultTimeout, by);
        await randomDelay(500, 1500); // Delay antes del click
        await element.click();
        logger.debug(`🔍 Click realizado en: ${selector}`);
        await randomDelay(); // Delay después del click
    }

    /**
     * Escribe texto usando JavaScript (más robusto que sendKeys)
     * ✅ FIX: Evita stale element reference
     */
    async typeText(selector, text, by = By.css) {
        try {
            logger.debug(`✍️ Escribiendo texto en: ${selector}`);

            // Esperar a que el elemento exista
            await this.waitForElement(selector, config.scraping.defaultTimeout, by);
            await randomDelay(500, 1000);

            // Escapar caracteres especiales para JavaScript
            const escapedText = text
                .replace(/\\/g, '\\\\')  // Backslashes
                .replace(/`/g, '\\`')    // Backticks
                .replace(/\$/g, '\\$')   // Dollar signs
                .replace(/\n/g, '\\n')   // Newlines
                .replace(/\r/g, '\\r');  // Carriage returns

            // Usar JavaScript directo para escribir (más confiable)
            await this.executeScript(`
                const element = document.querySelector('${selector}');
                if (element) {
                    // Intentar varios métodos según el tipo de elemento
                    if (element.isContentEditable || element.tagName === 'DIV') {
                        element.innerText = \`${escapedText}\`;
                        element.textContent = \`${escapedText}\`;
                    } else if (element.tagName === 'TEXTAREA' || element.tagName === 'INPUT') {
                        element.value = \`${escapedText}\`;
                    }
                    
                    // Disparar eventos para que la página detecte el cambio
                    element.dispatchEvent(new Event('input', { bubbles: true }));
                    element.dispatchEvent(new Event('change', { bubbles: true }));
                    element.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true }));
                    element.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
                }
            `);

            await randomDelay(500, 1000);
            logger.debug(`✅ Texto escrito correctamente`);

        } catch (err) {
            logger.error(`❌ Error escribiendo texto: ${err.message}`);

            // Fallback: Intentar método tradicional si falla JavaScript
            logger.warn(`⚠️ Intentando método fallback (sendKeys)...`);
            await this.typeTextLegacy(selector, text, by);
        }
    }

    /**
     * Método legacy de escritura (fallback)
     * Escribe letra por letra con delays aleatorios
     */
    async typeTextLegacy(selector, text, by = By.css) {
        const element = await this.waitForElement(selector, config.scraping.defaultTimeout, by);
        await randomDelay(500, 1500);

        // Escribir letra por letra con delays aleatorios
        for (let char of text) {
            await element.sendKeys(char);
            await randomDelay(50, 150); // Delay entre teclas
        }

        logger.debug(`Texto escrito (método legacy) en: ${selector}`);
    }

    /**
     * Escribe texto rápido sin animación (útil para textos muy largos)
     */
    async typeTextFast(selector, text, by = By.css) {
        await this.waitForElement(selector, config.scraping.defaultTimeout, by);
        await randomDelay(300, 500);

        const escapedText = text
            .replace(/\\/g, '\\\\')
            .replace(/`/g, '\\`')
            .replace(/\$/g, '\\$')
            .replace(/\n/g, '\\n');

        await this.executeScript(`
            const element = document.querySelector('${selector}');
            if (element) {
                if (element.isContentEditable) {
                    element.innerText = \`${escapedText}\`;
                } else {
                    element.value = \`${escapedText}\`;
                }
                element.dispatchEvent(new Event('input', { bubbles: true }));
            }
        `);

        logger.debug(`Texto escrito (modo rápido) en: ${selector}`);
    }

    /**
     * Obtiene texto de un elemento
     */
    async getText(selector, by = By.css) {
        const element = await this.waitForElement(selector, config.scraping.defaultTimeout, by);
        const text = await element.getText();
        logger.debug(`Texto obtenido de ${selector}: ${text.substring(0, 50)}...`);
        return text;
    }

    /**
     * Verifica si un elemento existe (sin lanzar error)
     */
    async elementExists(selector, by = By.css) {
        try {
            const elements = await this.driver.findElements(by(selector));
            return elements.length > 0;
        } catch (err) {
            return false;
        }
    }

    /**
     * Espera a que un elemento desaparezca
     */
    async waitForElementToDisappear(selector, timeout = config.scraping.defaultTimeout, by = By.css) {
        try {
            await this.driver.wait(
                async () => {
                    const elements = await this.driver.findElements(by(selector));
                    return elements.length === 0;
                },
                timeout,
                `Elemento ${selector} no desapareció después de ${timeout}ms`
            );
            logger.debug(`Elemento desapareció: ${selector}`);
        } catch (err) {
            logger.error(`Timeout esperando desaparición de: ${selector}`);
            throw err;
        }
    }

    /**
     * Toma screenshot
     */
    async takeScreenshot(filepath) {
        const screenshot = await this.driver.takeScreenshot();
        require('fs').writeFileSync(filepath, screenshot, 'base64');
        logger.success(`📸 Screenshot guardado: ${filepath}`);
    }

    /**
     * Ejecuta JavaScript en la página
     */
    async executeScript(script) {
        return await this.driver.executeScript(script);
    }

    /**
     * Scroll a un elemento
     */
    async scrollToElement(selector, by = By.css) {
        const element = await this.waitForElement(selector, config.scraping.defaultTimeout, by);
        await this.executeScript('arguments[0].scrollIntoView({behavior: "smooth", block: "center"});', element);
        await randomDelay(500, 1000);
        logger.debug(`Scroll realizado a: ${selector}`);
    }

    /**
     * Método abstracto - debe ser implementado por las clases hijas
     */
    async extractData() {
        throw new Error('extractData() debe ser implementado por la clase hija');
    }

    /**
     * Limpieza de recursos
     */
    async cleanup() {
        logger.info("Limpiando recursos del scraper...");
        await this.chromeManager.cleanup();
        logger.success("Recursos liberados.");
    }

    /**
     * Obtiene el driver
     */
    getDriver() {
        return this.driver;
    }
}

module.exports = BaseScraper;
