/**
 * PerplexityScraper - Scraper específico para Perplexity AI
 */

const BaseScraper = require('../core/BaseScraper');
const { By, until, Key } = require('selenium-webdriver');
const { logger, randomDelay } = require('../utils/helpers');

class PerplexityScraper extends BaseScraper {
    constructor() {
        super();
    }

    /**
     * Abre múltiples pestañas (Google primero, luego Perplexity)
     */
    async openTabs() {
        try {
            logger.info("Abriendo pestaña de Google...");

            // Primera pestaña - Google
            await this.navigate('https://www.google.com');
            await randomDelay(2000, 3000);

            logger.success("Google abierto en primera pestaña");

            // Abrir nueva pestaña usando JavaScript
            logger.info("Abriendo nueva pestaña para Perplexity...");
            await this.executeScript("window.open('about:blank', '_blank');");
            await randomDelay(1000, 2000);

            // Cambiar a la nueva pestaña
            const handles = await this.driver.getAllWindowHandles();
            await this.driver.switchTo().window(handles[1]);

            // Navegar a Perplexity
            logger.info("Navegando a Perplexity AI...");
            await this.navigate('https://www.perplexity.ai/');

            logger.success("Perplexity AI abierto en segunda pestaña");

            return {
                googleTab: handles[0],
                perplexityTab: handles[1]
            };

        } catch (err) {
            logger.error(`Error al abrir pestañas: ${err.message}`);
            throw err;
        }
    }

    /**
     * Cambia entre pestañas
     */
    async switchTab(tabHandle) {
        await this.driver.switchTo().window(tabHandle);
        logger.debug(`Cambiado a pestaña: ${tabHandle.substring(0, 8)}...`);
    }

    /**
     * Envía una pregunta a Perplexity
     */
    async askQuestion(question) {
        try {
            logger.info(`Enviando pregunta de ${question.length} caracteres`);

            const inputSelector = 'div#ask-input';
            const submitButtonSelector = 'button[data-testid="submit-button"]:not([disabled])';

            // 1. Click en el input
            await this.waitForElement(inputSelector);
            await this.click(inputSelector);
            await randomDelay(1000, 1500);

            // 2. Obtener el elemento
            const inputElement = await this.driver.findElement(By.css(inputSelector));

            // 3. LIMPIAR SALTOS DE LÍNEA ✅ CLAVE
            const cleanQuestion = question.replace(/\n/g, ' ').replace(/\r/g, '');

            logger.info("✍️ Escribiendo texto rápidamente...");
            await inputElement.sendKeys(cleanQuestion);

            logger.success(`✅ ${cleanQuestion.length} caracteres escritos`);
            await randomDelay(3000, 4000);

            // 4. Esperar botón o usar Enter
            logger.info("⏳ Esperando botón habilitado...");

            try {
                await this.driver.wait(
                    until.elementLocated(By.css(submitButtonSelector)),
                    10000
                );

                await randomDelay(500, 1000);
                const submitButton = await this.driver.findElement(By.css(submitButtonSelector));
                await submitButton.click();

                logger.success("✅ Enviado con botón");

            } catch (err) {
                logger.warn("⚠️ Enviando con Enter...");
                await inputElement.sendKeys(Key.RETURN);

                logger.success("✅ Enviado con Enter");
            }

        } catch (err) {
            logger.error(`❌ Error: ${err.message}`);
            throw err;
        }
    }





    /**
     * Espera a que termine la generación y obtiene la respuesta
     */
    /**
     * Espera a que termine la generación y obtiene la respuesta
     */
    async getResponse() {
        try {
            logger.info("Esperando respuesta de Perplexity...");

            // Selector del botón de stop (indica que está generando)
            const stopButtonSelector = 'button[data-testid="stop-generating-response-button"]';

            // 1. Esperar a que aparezca el botón de stop (inicio de generación)
            try {
                await this.driver.wait(
                    until.elementLocated(By.css(stopButtonSelector)),
                    5000
                );
                logger.info("Generación detectada (botón Stop visible)...");
            } catch (e) {
                logger.warn("No se detectó el botón de Stop (¿respuesta muy rápida o error?)");
            }

            // 2. Esperar a que DESAPAREZCA el botón de stop (fin de generación)
            await this.driver.wait(
                async () => {
                    const stopButtons = await this.driver.findElements(By.css(stopButtonSelector));
                    return stopButtons.length === 0;
                },
                60000, // Esperar hasta 60 segundos
                "Timeout esperando a que termine la generación"
            );

            logger.success("Generación finalizada.");
            await randomDelay(1000, 2000);

            // 3. Extraer el texto de la última respuesta
            const responseSelector = '.prose';
            const responses = await this.driver.findElements(By.css(responseSelector));

            if (responses.length > 0) {
                const lastResponse = responses[responses.length - 1];

                // Intentar encontrar un bloque de código dentro de la respuesta
                const codeBlocks = await lastResponse.findElements(By.css('code'));

                if (codeBlocks.length > 0) {
                    logger.info(`Encontrados ${codeBlocks.length} bloques de código. Extrayendo el primero...`);
                    let codeText = await codeBlocks[0].getText();

                    // Limpieza básica (por si acaso)
                    codeText = codeText.trim();

                    // Intentar validar si es JSON
                    try {
                        JSON.parse(codeText);
                        logger.success("✅ JSON válido extraído correctamente.");
                        return codeText; // Devolvemos solo el JSON limpio
                    } catch (e) {
                        logger.warn("El bloque de código no es un JSON válido. Devolviendo texto completo por seguridad.");
                    }
                }

                // Si no hay bloques de código o no es JSON, devolver todo el texto
                const text = await lastResponse.getText();
                logger.success(`Respuesta obtenida (${text.length} caracteres) - Texto completo`);
                return text;
            } else {
                throw new Error("No se encontraron contenedores de respuesta (.prose)");
            }

        } catch (err) {
            logger.error(`Error al obtener respuesta: ${err.message}`);
            throw err;
        }
    }

    /**
     * Flujo completo de extracción de datos
     */
    async extractData(question = null) {
        try {
            logger.info("=== Iniciando scraping de Perplexity ===");

            // Abrir pestañas
            const tabs = await this.openTabs();

            // Si se proporciona una pregunta, hacerla
            if (question) {
                await this.askQuestion(question);
                const response = await this.getResponse();

                return {
                    question,
                    response,
                    tabs
                };
            }

            // Si no hay pregunta, solo dejar las pestañas abiertas
            logger.info("Pestañas abiertas y listas para uso manual");
            return { tabs };

        } catch (err) {
            logger.error(`Error en extractData: ${err.message}`);
            throw err;
        }
    }
}

module.exports = PerplexityScraper;
