/**
 * ============================================
 * Archivo: generate-short.js
 * Ubicación: /generate-short.js (raíz del proyecto)
 * Propósito: Genera un YouTube Short completo automáticamente
 * Uso: node generate-short.js "tema del video"
 * ============================================
 */

const fs = require('fs');
const path = require('path');
const PerplexityScraper = require('./src/scrapers/PerplexityScraper');
const AudioGenerator = require('./src/services/AudioGenerator');
const PexelsClient = require('./src/services/PexelsClient');
const FFmpegService = require('./src/services/FFmpegService');
const prompts = require('./src/config/prompts');
const config = require('./src/config/config');
const { logger } = require('./src/utils/helpers');

/**
 * Limpia y extrae JSON de respuesta de Perplexity
 */
function cleanAndExtractJSON(respuesta) {
    try {
        // 0. Limpiar caracteres Unicode raros
        let cleaned = respuesta
            // Eliminar zero-width spaces y otros invisibles
            .replace(/[\u200B-\u200D\uFEFF]/g, '')
            // Normalizar espacios
            .replace(/\s+/g, ' ')
            .trim();

        // 1. Intentar parsear directo
        try {
            return JSON.parse(cleaned);
        } catch (e) {
            logger.warn("⚠️ JSON directo falló, intentando limpiar más...");
        }

        // 2. Buscar bloques de código JSON
        const jsonBlockMatch = cleaned.match(/``````/);
        if (jsonBlockMatch) {
            logger.info("💡 JSON encontrado dentro de bloque de código");
            try {
                return JSON.parse(jsonBlockMatch[1].replace(/[\u200B-\u200D\uFEFF]/g, ''));
            } catch (e2) {
                logger.warn("⚠️ Bloque JSON también falló");
            }
        }

        // 3. Buscar entre llaves { ... }
        const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            logger.info("💡 Extrayendo JSON entre llaves");
            const extracted = jsonMatch[0]
                // Limpiar caracteres Unicode raros
                .replace(/[\u200B-\u200D\uFEFF]/g, '')
                // Limpiar comas finales antes de } o ]
                .replace(/,(\s*[}\]])/g, '$1')
                // Normalizar comillas (peligroso pero útil como último recurso)
                .replace(/\bTrue\b/g, 'true')
                .replace(/\bFalse\b/g, 'false')
                .replace(/\bNone\b/g, 'null');

            try {
                return JSON.parse(extracted);
            } catch (e3) {
                logger.error("❌ Limpieza falló");
                // Mostrar primeros 500 caracteres para debug
                logger.error(`Muestra del JSON limpio:\n${extracted.substring(0, 500)}...`);
                // Guardar en archivo para análisis
                fs.writeFileSync('./debug-json-failed.txt', extracted, 'utf-8');
                logger.error(`JSON fallido guardado en: debug-json-failed.txt`);
            }
        }

        // 4. Falló todo
        logger.error("❌ No se pudo extraer JSON válido");
        logger.error(`Primeros 500 caracteres de respuesta:\n${cleaned.substring(0, 500)}...`);
        throw new Error("No se pudo parsear JSON de la respuesta de Perplexity");

    } catch (err) {
        logger.error(`❌ Error en cleanAndExtractJSON: ${err.message}`);
        throw err;
    }
}

/**
 * Función principal - Pipeline completo
 */
(async function main() {
    try {
        logger.info("╔════════════════════════════════════════════╗");
        logger.info("║  🎬 GENERADOR DE YOUTUBE SHORTS           ║");
        logger.info("║  Pipeline completo automático             ║");
        logger.info("╚════════════════════════════════════════════╝\n");

        // ============================================
        // PASO 1: OBTENER TEMA
        // ============================================

        const tema = process.argv[2] || "Las estrategias de trading más rentables";

        logger.info("📝 PASO 1/5: Configuración");
        logger.info(`   Tema: "${tema}"`);
        logger.info("");

        // ============================================
        // PASO 2: GENERAR SCRIPT CON PERPLEXITY
        // ============================================

        logger.info("🤖 PASO 2/5: Generando script con Perplexity AI...");

        const scraper = new PerplexityScraper();
        await scraper.initialize();
        await scraper.extractData();

        const prompt = prompts.buildPromptWithExample(tema);
        await scraper.askQuestion(prompt);
        const respuesta = await scraper.getResponse();

        // Debug: Guardar respuesta cruda
        const debugPath = './debug-respuesta.txt';
        fs.writeFileSync(debugPath, respuesta, 'utf-8');
        logger.info(`📄 Respuesta cruda guardada en: ${debugPath}`);

        let scriptJSON = null;
        try {
            // Usar función de limpieza mejorada
            scriptJSON = cleanAndExtractJSON(respuesta);

            logger.success(`✅ Script generado: "${scriptJSON.titulo}"`);
            logger.info(`   Duración: ${scriptJSON.duracion_total}s`);
            logger.info(`   Secciones: ${scriptJSON.secciones?.length || 0}`);
        } catch (parseError) {
            logger.error("❌ Error: La respuesta de Perplexity no es JSON válido");
            logger.error(`   Revisa el archivo: ${debugPath}`);
            throw parseError;
        }

        // Guardar script
        const scriptsDir = path.join(__dirname, config.PATHS.SCRIPTS || './output/scripts');
        if (!fs.existsSync(scriptsDir)) {
            fs.mkdirSync(scriptsDir, { recursive: true });
        }

        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
        const scriptFile = path.join(scriptsDir, `script-${timestamp}.json`);

        const resultado = {
            fecha: new Date().toISOString(),
            tema: tema,
            prompt_usado: "buildPromptWithExample",
            es_json_valido: true,
            respuesta: scriptJSON,
            metadata: {
                longitud_respuesta: respuesta.length,
                tiene_hook: !!scriptJSON?.hook,
                tiene_secciones: scriptJSON?.secciones?.length > 0,
                duracion_valida: scriptJSON?.duracion_total === 45
            }
        };

        fs.writeFileSync(scriptFile, JSON.stringify(resultado, null, 2), 'utf-8');
        fs.writeFileSync('./resultado.json', JSON.stringify(resultado, null, 2), 'utf-8');
        logger.info(`   Guardado: ${scriptFile}\n`);

        // ============================================
        // PASO 3: GENERAR AUDIO CON TTS
        // ============================================

        logger.info("🎙️ PASO 3/5: Generando audio con edge-tts...");

        const audioGenerator = new AudioGenerator();
        const audioData = await audioGenerator.generateFromScript(scriptJSON);

        logger.success(`✅ Audio generado: ${path.basename(audioData.audioPath)}`);
        if (audioData.timestamps) {
            logger.info(`   Timestamps: ${audioData.timestamps.word_count} palabras`);
            logger.info(`   Duración: ${audioData.timestamps.duration.toFixed(2)}s`);

            // Ajustar duraciones del script si hay diferencia significativa
            const realDuration = audioData.timestamps.realDuration || audioData.timestamps.duration;
            const expectedDuration = scriptJSON.duracion_total;

            if (Math.abs(realDuration - expectedDuration) > 2) {
                logger.warn(`\n⚠️ AJUSTANDO DURACIONES DEL SCRIPT:`);
                logger.warn(`   Original: ${expectedDuration}s`);
                logger.warn(`   Audio real: ${realDuration.toFixed(2)}s`);

                // Calcular factor de ajuste
                const factor = realDuration / expectedDuration;

                // Ajustar duraciones proporcionalmente
                if (scriptJSON.hook) {
                    scriptJSON.hook.duracion = Math.round(scriptJSON.hook.duracion * factor);
                }
                if (scriptJSON.secciones) {
                    scriptJSON.secciones.forEach(seccion => {
                        seccion.duracion = Math.round(seccion.duracion * factor);
                    });
                }
                if (scriptJSON.cta) {
                    scriptJSON.cta.duracion = Math.round(scriptJSON.cta.duracion * factor);
                }

                scriptJSON.duracion_total = Math.round(realDuration);

                logger.success(`✅ Duraciones ajustadas a ${scriptJSON.duracion_total}s\n`);
            }
        }
        logger.info("");

        // ============================================
        // PASO 4: DESCARGAR VIDEOS DE PEXELS
        // ============================================

        logger.info("📹 PASO 4/5: Descargando videos de Pexels...");

        const pexelsClient = new PexelsClient();
        const videoPaths = await pexelsClient.downloadVideosFromScript(scriptJSON);

        logger.success(`✅ ${videoPaths.length} videos descargados`);
        videoPaths.forEach((v, i) => {
            logger.info(`   ${i + 1}. ${v.section}: ${v.keyword}`);
        });
        logger.info("");

        // ============================================
        // PASO 5: ENSAMBLAR VIDEO FINAL CON FFMPEG
        // ============================================

        logger.info("🎬 PASO 5/5: Ensamblando video final...");

        const ffmpegService = new FFmpegService();
        const videoPath = await ffmpegService.assembleVideo(
            scriptJSON,
            videoPaths,
            audioData
        );

        // Limpiar archivos temporales
        ffmpegService.cleanProcessedFiles();

        logger.success("\n╔════════════════════════════════════════════╗");
        logger.success("║  ✅ ¡VIDEO GENERADO EXITOSAMENTE!         ║");
        logger.success("╚════════════════════════════════════════════╝");
        logger.info("");
        logger.info("📂 Ubicación del video:");
        logger.info(`   ${videoPath}`);
        logger.info("");

        const stats = fs.statSync(videoPath);
        logger.info("📊 Detalles:");
        logger.info(`   Tamaño: ${(stats.size / 1024 / 1024).toFixed(2)} MB`);
        logger.info(`   Duración: ${scriptJSON.duracion_total}s`);
        logger.info(`   Resolución: 1080x1920 (vertical)`);
        logger.info("");

        logger.info("🎉 ¡Listo para subir a YouTube Shorts!");
        logger.info("");

        process.exit(0);

    } catch (err) {
        logger.error("\n╔════════════════════════════════════════════╗");
        logger.error("║  ❌ ERROR EN EL PROCESO                    ║");
        logger.error("╚════════════════════════════════════════════╝");
        logger.error(`\n${err.message}`);

        if (config.logging.verbose) {
            logger.error(`\nStack trace:\n${err.stack}`);
        }

        logger.info("\n💡 SUGERENCIAS:");

        if (err.message.includes('ECONNREFUSED')) {
            logger.info("   1. Asegúrate de ejecutar primero: node launch-chrome.js");
        } else if (err.message.includes('PEXELS_API_KEY')) {
            logger.info("   1. Configura tu API key de Pexels en .env");
        } else if (err.message.includes('ffmpeg')) {
            logger.info("   1. Instala FFmpeg: https://ffmpeg.org/download.html");
        } else if (err.message.includes('python')) {
            logger.info("   1. Instala: pip install edge-tts mutagen");
        } else if (err.message.includes('JSON')) {
            logger.info("   1. Revisa debug-respuesta.txt para ver la respuesta cruda");
            logger.info("   2. Perplexity puede estar agregando texto extra");
            logger.info("   3. Intenta regenerar con el mismo tema");
        }

        logger.info("");
        process.exit(1);
    }
})();
