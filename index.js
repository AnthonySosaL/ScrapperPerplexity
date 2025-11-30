/**
 * ============================================
 * Archivo: index.js
 * Ubicación: /index.js (raíz del proyecto)
 * Propósito: Punto de entrada principal - Ejecuta scraper de Perplexity
 * Uso: node index.js
 * Dependencias: PerplexityScraper, prompts, config, helpers
 * ============================================
 */

const fs = require('fs');
const path = require('path');
const PerplexityScraper = require('./src/scrapers/PerplexityScraper');
const prompts = require('./src/config/prompts');
const config = require('./src/config/config');
const { logger } = require('./src/utils/helpers');

/**
 * Función principal
 */
(async function main() {
    const scraper = new PerplexityScraper();

    try {
        logger.info("=== Iniciando Perplexity Scraper ===");

        // Inicializar (conecta a Chrome existente o lanza error si no hay)
        await scraper.initialize();
        logger.success("Conectado a Chrome.");

        // Ejecutar flujo principal (abre pestañas)
        await scraper.extractData();

        logger.info("=== Sistema Listo ===");
        logger.info("🌐 Pestaña 1: Google");
        logger.info("🤖 Pestaña 2: Perplexity");

        // ============================================
        // CONFIGURACIÓN DEL TEMA
        // ============================================

        // OPCIÓN 1: Tema específico (cambia esto por el que quieras)
        //const tema = "El pulpo tiene tres corazones";

        // OPCIÓN 2: Leer tema desde argumentos de línea de comandos
        const tema = process.argv[2] || "El pulpo tiene tres corazones";
        // Uso: node index.js "Las jirafas duermen solo 30 minutos"

        // ============================================
        // GENERAR PROMPT ESTRUCTURADO
        // ============================================

        logger.info(`📝 Tema seleccionado: "${tema}"`);

        // Usar el prompt mejorado con ejemplo
        const prompt = prompts.buildPromptWithExample(tema);

        logger.info(`🤖 Enviando prompt estructurado a Perplexity...`);
        logger.info(`📏 Longitud del prompt: ${prompt.length} caracteres`);

        // ============================================
        // ENVIAR PREGUNTA Y OBTENER RESPUESTA
        // ============================================

        await scraper.askQuestion(prompt);
        const respuesta = await scraper.getResponse();

        logger.info(`📦 Respuesta recibida: ${respuesta.length} caracteres`);

        // ============================================
        // VALIDAR Y PARSEAR JSON
        // ============================================

        let scriptJSON = null;
        let isValidJSON = false;

        try {
            // Intentar parsear el JSON
            scriptJSON = JSON.parse(respuesta);
            isValidJSON = true;

            logger.success("✅ JSON válido recibido de Perplexity");
            logger.info(`📊 Estructura detectada:`);
            logger.info(`   - Título: ${scriptJSON.titulo || 'N/A'}`);
            logger.info(`   - Duración: ${scriptJSON.duracion_total || 'N/A'}s`);
            logger.info(`   - Secciones: ${scriptJSON.secciones?.length || 0}`);

        } catch (parseError) {
            logger.warn("⚠️ La respuesta no es JSON válido. Guardando como texto.");
            logger.warn(`Error: ${parseError.message}`);
            isValidJSON = false;
        }

        // ============================================
        // GUARDAR RESULTADO
        // ============================================

        const resultado = {
            fecha: new Date().toISOString(),
            tema: tema,
            prompt_usado: "buildPromptWithExample", // Identificador del prompt
            es_json_valido: isValidJSON,
            respuesta: isValidJSON ? scriptJSON : respuesta,
            metadata: {
                longitud_respuesta: respuesta.length,
                tiene_hook: scriptJSON?.hook ? true : false,
                tiene_secciones: scriptJSON?.secciones?.length > 0 || false,
                duracion_valida: scriptJSON?.duracion_total === 45 || false
            }
        };

        // Crear directorio de scripts si no existe
        const scriptsDir = path.join(__dirname, config.PATHS.SCRIPTS || './output/scripts');
        if (!fs.existsSync(scriptsDir)) {
            fs.mkdirSync(scriptsDir, { recursive: true });
            logger.info(`📁 Creado directorio: ${scriptsDir}`);
        }

        // Generar nombre de archivo único con timestamp
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
        const nombreArchivo = `script-${timestamp}.json`;
        const archivoSalida = path.join(scriptsDir, nombreArchivo);

        // Guardar JSON
        fs.writeFileSync(archivoSalida, JSON.stringify(resultado, null, 2), 'utf-8');

        logger.success(`✅ Resultado guardado en: ${archivoSalida}`);

        // También guardar en resultado.json para compatibilidad con versión anterior
        const archivoLegacy = path.join(__dirname, 'resultado.json');
        fs.writeFileSync(archivoLegacy, JSON.stringify(resultado, null, 2), 'utf-8');
        logger.info(`📄 Copia guardada en: ${archivoLegacy}`);

        // ============================================
        // VALIDACIONES ADICIONALES
        // ============================================

        if (isValidJSON && scriptJSON) {
            logger.info("\n=== VALIDACIONES ===");

            // Validar duración total
            if (scriptJSON.duracion_total !== 45) {
                logger.warn(`⚠️ Duración incorrecta: ${scriptJSON.duracion_total}s (esperado: 45s)`);
            } else {
                logger.success("✅ Duración correcta: 45s");
            }

            // Validar secciones
            if (!scriptJSON.secciones || scriptJSON.secciones.length === 0) {
                logger.warn("⚠️ No se encontraron secciones");
            } else {
                logger.success(`✅ ${scriptJSON.secciones.length} secciones detectadas`);

                // Calcular suma de duraciones
                const duracionHook = scriptJSON.hook?.duracion || 0;
                const duracionCTA = scriptJSON.cta?.duracion || 0;
                const duracionSecciones = scriptJSON.secciones.reduce(
                    (sum, sec) => sum + (sec.duracion || 0),
                    0
                );
                const duracionTotal = duracionHook + duracionSecciones + duracionCTA;

                logger.info(`📊 Suma de duraciones: ${duracionTotal}s`);

                if (duracionTotal !== 45) {
                    logger.warn(`⚠️ Las duraciones no suman 45s (suma: ${duracionTotal}s)`);
                }
            }

            // Validar keywords en inglés
            if (scriptJSON.keywords_generales && scriptJSON.keywords_generales.length > 0) {
                logger.success(`✅ ${scriptJSON.keywords_generales.length} keywords generales encontrados`);
            } else {
                logger.warn("⚠️ No se encontraron keywords generales");
            }
        }

        // ============================================
        // MANTENER PROCESO VIVO
        // ============================================

        logger.info("\n" + "=".repeat(50));
        logger.info("El navegador permanecerá abierto para uso manual.");
        logger.info("Presiona Ctrl+C para terminar este proceso.");
        logger.info("El navegador seguirá abierto después de terminar.");
        logger.info("=".repeat(50) + "\n");

        // Mantener proceso vivo indefinidamente
        await new Promise(() => { });

    } catch (err) {
        logger.error(`❌ Error principal: ${err.message}`);

        // Stack trace en modo verbose
        if (config.logging.verbose) {
            logger.error(`Stack: ${err.stack}`);
        }

        // Sugerencias según el tipo de error
        if (err.message.includes('ECONNREFUSED')) {
            logger.warn("\n💡 SUGERENCIA:");
            logger.warn("   Chrome no está ejecutándose en modo debugging.");
            logger.warn("   Ejecuta primero: node launch-chrome.js\n");
        } else if (err.message.includes('Timeout')) {
            logger.warn("\n💡 SUGERENCIA:");
            logger.warn("   Perplexity tardó demasiado en responder.");
            logger.warn("   Intenta con un tema más simple o verifica tu conexión.\n");
        }

        process.exit(1);
    }
})();
