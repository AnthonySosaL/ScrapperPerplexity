/**
 * ============================================
 * Archivo: batch-generate.js
 * Ubicación: /batch-generate.js (raíz del proyecto)
 * Propósito: Genera múltiples videos desde archivo temas.txt y los sube a YouTube
 * Uso: node batch-generate.js
 * ============================================
 */

const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const util = require('util');
const execPromise = util.promisify(exec);
const PerplexityScraper = require('./src/scrapers/PerplexityScraper');
const AudioGenerator = require('./src/services/AudioGenerator');
const PexelsClient = require('./src/services/PexelsClient');
const FFmpegService = require('./src/services/FFmpegService');
const prompts = require('./src/config/prompts');
const config = require('./src/config/config');
const { logger } = require('./src/utils/helpers');

const MAX_RETRIES = 3; // Máximo de reintentos por tema
const PROGRESS_FILE = path.join(__dirname, 'progress.json'); // Archivo de progreso

/**
 * Limpia y extrae JSON de respuesta de Perplexity
 */
function cleanAndExtractJSON(respuesta) {
    try {
        let cleaned = respuesta
            .replace(/[\u200B-\u200D\uFEFF]/g, '')
            .replace(/\s+/g, ' ')
            .trim();

        try {
            return JSON.parse(cleaned);
        } catch (e) {
            logger.warn("⚠️ JSON directo falló, intentando limpiar...");
        }

        const jsonBlockMatch = cleaned.match(/``````/);
        if (jsonBlockMatch) {
            logger.info("💡 JSON encontrado dentro de bloque de código");
            try {
                return JSON.parse(jsonBlockMatch[1].replace(/[\u200B-\u200D\uFEFF]/g, ''));
            } catch (e2) {
                logger.warn("⚠️ Bloque JSON también falló");
            }
        }

        const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            logger.info("💡 Extrayendo JSON entre llaves");
            const extracted = jsonMatch[0];

            // Intentar parsear primero SIN limpiar (puede ser JSON válido)
            try {
                return JSON.parse(extracted);
            } catch (e3) {
                logger.warn("⚠️ JSON directo no funcionó, aplicando limpieza...");

                // Solo si falla, aplicar limpieza
                const cleaned2 = extracted
                    .replace(/[\u200B-\u200D\uFEFF]/g, '')
                    .replace(/,(\s*[}\]])/g, '$1')
                    .replace(/\bTrue\b/g, 'true')
                    .replace(/\bFalse\b/g, 'false')
                    .replace(/\bNone\b/g, 'null');

                try {
                    return JSON.parse(cleaned2);
                } catch (e4) {
                    logger.error("❌ Limpieza falló");
                    fs.writeFileSync('./debug-json-failed.txt', extracted, 'utf-8');
                    logger.error(`JSON fallido guardado en: debug-json-failed.txt`);
                }
            }
        }

        logger.error("❌ No se pudo extraer JSON válido");
        throw new Error("No se pudo parsear JSON de la respuesta de Perplexity");

    } catch (err) {
        logger.error(`❌ Error en cleanAndExtractJSON: ${err.message}`);
        throw err;
    }
}

/**
 * Limpia archivos temporales de un tema
 */
function limpiarArchivosTemporales() {
    try {
        logger.info("🧹 Limpiando archivos temporales...");

        // Limpiar videos temporales
        const videoClipsDir = config.PATHS.TEMP_VIDEO_CLIPS || './output/temp/video-clips';
        if (fs.existsSync(videoClipsDir)) {
            const files = fs.readdirSync(videoClipsDir);
            files.forEach(file => {
                fs.unlinkSync(path.join(videoClipsDir, file));
            });
            logger.success(`   ✅ ${files.length} videos temporales eliminados`);
        }

        // Limpiar audio temporal
        const audioDir = config.PATHS.TEMP_AUDIO || './output/temp/audio';
        if (fs.existsSync(audioDir)) {
            const files = fs.readdirSync(audioDir);
            files.forEach(file => {
                fs.unlinkSync(path.join(audioDir, file));
            });
            logger.success(`   ✅ ${files.length} archivos de audio eliminados`);
        }

        // Limpiar archivos procesados de FFmpeg
        const tempDir = config.PATHS.TEMP || './output/temp';
        if (fs.existsSync(tempDir)) {
            const files = fs.readdirSync(tempDir);
            const toDelete = files.filter(f =>
                f.startsWith('processed-') ||
                f.startsWith('concat-') ||
                f.startsWith('subtitles-')
            );
            toDelete.forEach(file => {
                fs.unlinkSync(path.join(tempDir, file));
            });
            if (toDelete.length > 0) {
                logger.success(`   ✅ ${toDelete.length} archivos FFmpeg eliminados`);
            }
        }

        logger.success("✅ Limpieza completada\n");

    } catch (err) {
        logger.warn(`⚠️ Error limpiando temporales: ${err.message}`);
    }
}

/**
 * Carga el progreso anterior (si existe)
 */
function cargarProgreso() {
    try {
        if (fs.existsSync(PROGRESS_FILE)) {
            const data = fs.readFileSync(PROGRESS_FILE, 'utf-8');
            return JSON.parse(data);
        }
    } catch (err) {
        logger.warn(`⚠️ Error leyendo progreso: ${err.message}`);
    }
    return { completados: [], pendientes: [] };
}

/**
 * Guarda el progreso actual
 */
function guardarProgreso(progreso) {
    try {
        fs.writeFileSync(PROGRESS_FILE, JSON.stringify(progreso, null, 2), 'utf-8');
        logger.info(`💾 Progreso guardado: ${progreso.completados.length} completados`);
    } catch (err) {
        logger.warn(`⚠️ Error guardando progreso: ${err.message}`);
    }
}

/**
 * Marca un tema como completado
 */
function marcarCompletado(progreso, tema, resultado) {
    progreso.completados.push({
        tema,
        timestamp: new Date().toISOString(),
        videoPath: resultado.videoPath,
        youtubeUrl: resultado.youtubeUrl,
        videoId: resultado.videoId
    });
    guardarProgreso(progreso);
}

/**
 * Genera metadatos para YouTube usando Perplexity
 */
async function generarMetadatosYoutube(scraper, scriptJSON) {
    try {
        logger.info("📺 PASO 5/6: Generando metadatos para YouTube...");

        // Recargar Perplexity para nueva pregunta
        await scraper.driver.get('https://www.perplexity.ai/');
        await scraper.driver.sleep(3000);

        const prompt = prompts.PROMPT_YOUTUBE_METADATA(scriptJSON);
        await scraper.askQuestion(prompt);
        const respuesta = await scraper.getResponse();

        const metadata = cleanAndExtractJSON(respuesta);

        logger.success(`✅ Metadatos generados:`);
        logger.info(`   📝 Título: ${metadata.title}`);
        logger.info(`   🏷️ Tags: ${metadata.tags.join(', ')}`);
        logger.info(`   🔒 Privacidad: ${metadata.privacy_status}\n`);

        return metadata;

    } catch (err) {
        logger.error(`❌ Error generando metadatos: ${err.message}`);
        throw err;
    }
}

/**
 * Sube video a YouTube usando el script Python
 */
async function subirVideoAYoutube(videoPath, metadata) {
    try {
        logger.info("📤 PASO 6/6: Subiendo a YouTube...");

        // Guardar metadatos en JSON temporal
        const metadataFile = path.join(__dirname, 'temp-youtube-metadata.json');
        fs.writeFileSync(metadataFile, JSON.stringify(metadata, null, 2), 'utf-8');
        logger.info(`📄 Metadatos guardados en: ${metadataFile}`);

        // Comando Python (usar 'python' simplificado como en ejecución manual)
        const pythonScript = path.join(__dirname, 'upload-youtube.py');
        const command = `python "${pythonScript}" "${videoPath}" "${metadataFile}"`;

        logger.info(`🐍 Ejecutando script de subida...`);
        logger.info(`   (Esto puede tardar 5-10 minutos dependiendo del tamaño del video)\n`);

        try {
            const { stdout, stderr } = await execPromise(command, {
                timeout: 600000, // 10 minutos
                windowsHide: true,
                encoding: 'utf8'
            });

            if (stdout) {
                logger.info("📤 Salida del script de subida:");
                logger.info(stdout);
            }
            if (stderr) logger.warn(`⚠️ stderr: ${stderr}`);
        } catch (execError) {
            // Capturar y mostrar TODO el error del script de Python
            logger.error(`❌ Error ejecutando Python:`);
            logger.error(`   Código de salida: ${execError.code}`);
            if (execError.stdout) {
                logger.error(`   stdout: ${execError.stdout}`);
            }
            if (execError.stderr) {
                logger.error(`   stderr: ${execError.stderr}`);
            }
            throw new Error(`Script Python falló con código ${execError.code}: ${execError.stderr || execError.message}`);
        }

        // Leer resultado
        const resultFile = metadataFile.replace('.json', '_result.json');
        if (fs.existsSync(resultFile)) {
            const result = JSON.parse(fs.readFileSync(resultFile, 'utf-8'));

            // Limpiar archivos temporales
            if (fs.existsSync(metadataFile)) fs.unlinkSync(metadataFile);
            if (fs.existsSync(resultFile)) fs.unlinkSync(resultFile);

            if (result.success) {
                logger.success(`\n${"=".repeat(60)}`);
                logger.success(`✅ VIDEO SUBIDO A YOUTUBE`);
                logger.success("=".repeat(60));
                logger.info(`🆔 Video ID: ${result.video_id}`);
                logger.info(`🔗 URL: ${result.url}`);
                logger.success("=".repeat(60) + "\n");
                return result;
            } else {
                throw new Error(`Subida falló: ${result.error}`);
            }
        } else {
            throw new Error('No se generó archivo de resultado de la subida');
        }

    } catch (err) {
        logger.error(`❌ Error subiendo a YouTube: ${err.message}`);
        throw err;
    }
}

/**
 * Procesa un tema individual con reintentos (INCLUYE SUBIDA A YOUTUBE)
 */
async function processTemaConReintentos(scraper, tema, index, total) {
    let intento = 1;

    while (intento <= MAX_RETRIES) {
        try {
            const intentoText = intento > 1 ? ` (Intento ${intento}/${MAX_RETRIES})` : '';

            logger.info(`\n${"=".repeat(60)}`);
            logger.info(`📹 VIDEO ${index}/${total}: "${tema}"${intentoText}`);
            logger.info("=".repeat(60) + "\n");

            // PASO 1: Recargar Perplexity limpio
            logger.info("🔄 Recargando Perplexity (página limpia)...");
            await scraper.driver.get('https://www.perplexity.ai/');
            await scraper.driver.sleep(3000);
            logger.success("✅ Perplexity recargado\n");

            // PASO 2: Generar script
            logger.info("🤖 PASO 1/6: Generando script con Perplexity AI...");
            const prompt = prompts.buildPromptWithExample(tema);
            await scraper.askQuestion(prompt);
            const respuesta = await scraper.getResponse();

            const scriptJSON = cleanAndExtractJSON(respuesta);
            logger.success(`✅ Script generado: "${scriptJSON.titulo}"`);
            logger.info(`   Duración: ${scriptJSON.duracion_total}s\n`);

            // PASO 3: Generar audio
            logger.info("🎙️ PASO 2/6: Generando audio con edge-tts...");
            const audioGenerator = new AudioGenerator();
            const audioData = await audioGenerator.generateFromScript(scriptJSON);
            logger.success(`✅ Audio generado\n`);

            // Ajustar duraciones si es necesario
            if (audioData.timestamps) {
                const realDuration = audioData.timestamps.realDuration || audioData.timestamps.duration;
                const expectedDuration = scriptJSON.duracion_total;

                if (Math.abs(realDuration - expectedDuration) > 2) {
                    logger.warn(`⚠️ Ajustando duraciones: ${expectedDuration}s → ${realDuration.toFixed(2)}s`);
                    const factor = realDuration / expectedDuration;

                    if (scriptJSON.hook) scriptJSON.hook.duracion = Math.round(scriptJSON.hook.duracion * factor);
                    if (scriptJSON.secciones) {
                        scriptJSON.secciones.forEach(s => s.duracion = Math.round(s.duracion * factor));
                    }
                    if (scriptJSON.cta) scriptJSON.cta.duracion = Math.round(scriptJSON.cta.duracion * factor);
                    scriptJSON.duracion_total = Math.round(realDuration);
                    logger.success(`✅ Duraciones ajustadas\n`);
                }
            }

            // PASO 4: Descargar videos
            logger.info("📹 PASO 3/6: Descargando videos de Pexels...");
            const pexelsClient = new PexelsClient();
            const videoPaths = await pexelsClient.downloadVideosFromScript(scriptJSON);
            logger.success(`✅ ${videoPaths.length} videos descargados\n`);

            // PASO 5: Ensamblar video
            logger.info("🎬 PASO 4/6: Ensamblando video final...");
            const ffmpegService = new FFmpegService();
            const videoPath = await ffmpegService.assembleVideo(scriptJSON, videoPaths, audioData);
            logger.success(`✅ Video ensamblado: ${path.basename(videoPath)}\n`);

            // PASO 6: Generar metadatos de YouTube
            const metadata = await generarMetadatosYoutube(scraper, scriptJSON);

            // PASO 7: Subir a YouTube
            const uploadResult = await subirVideoAYoutube(videoPath, metadata);

            logger.success(`\n${"=".repeat(60)}`);
            logger.success(`✅ VIDEO ${index}/${total} COMPLETADO Y SUBIDO`);
            logger.success("=".repeat(60));
            logger.info(`📂 Archivo local: ${path.basename(videoPath)}`);
            logger.info(`🔗 YouTube: ${uploadResult.url}`);
            logger.info(`🆔 Video ID: ${uploadResult.video_id}`);
            logger.success("=".repeat(60) + "\n");

            // LIMPIAR archivos temporales (solo si TODO fue exitoso)
            limpiarArchivosTemporales();

            return {
                success: true,
                videoPath,
                youtubeUrl: uploadResult.url,
                videoId: uploadResult.video_id,
                tema,
                intentos: intento
            };

        } catch (err) {
            logger.error(`\n❌ Intento ${intento}/${MAX_RETRIES} falló: ${err.message}\n`);

            // Limpiar archivos temporales del intento fallido
            limpiarArchivosTemporales();

            if (intento < MAX_RETRIES) {
                logger.warn(`⏳ Esperando 10 segundos antes del siguiente intento...\n`);
                await scraper.driver.sleep(10000);
                intento++;
            } else {
                logger.error(`❌ Tema "${tema}" falló después de ${MAX_RETRIES} intentos\n`);
                return {
                    success: false,
                    error: err.message,
                    tema,
                    intentos: intento
                };
            }
        }
    }
}

/**
 * Función principal
 */
(async function main() {
    try {
        logger.info("╔════════════════════════════════════════════╗");
        logger.info("║  🎬 GENERADOR BATCH DE YOUTUBE SHORTS     ║");
        logger.info("║  Procesa múltiples temas desde temas.txt  ║");
        logger.info("║  Con subida automática a YouTube          ║");
        logger.info("╚════════════════════════════════════════════╝\n");

        // Leer archivo de temas
        const temasFile = path.join(__dirname, 'temas.txt');
        if (!fs.existsSync(temasFile)) {
            logger.error(`❌ No se encontró el archivo: ${temasFile}`);
            logger.info(`\nCrea un archivo "temas.txt" con un tema por línea, ejemplo:`);
            logger.info(`Ecuador Quito festivals`);
            logger.info(`Trading strategies for beginners`);
            logger.info(`Giraffes sleep only 30 minutes`);
            process.exit(1);
        }

        const temasContent = fs.readFileSync(temasFile, 'utf-8');
        const temas = temasContent
            .split('\n')
            .map(t => t.trim())
            .filter(t => t.length > 0 && !t.startsWith('#'));

        if (temas.length === 0) {
            logger.error(`❌ El archivo temas.txt está vacío`);
            process.exit(1);
        }

        logger.info(`📋 Temas encontrados: ${temas.length}`);
        temas.forEach((t, i) => logger.info(`   ${i + 1}. ${t}`));
        logger.info('');

        // Verificar que existe upload-youtube.py
        const pythonScript = path.join(__dirname, 'upload-youtube.py');
        if (!fs.existsSync(pythonScript)) {
            logger.error(`❌ No se encontró: ${pythonScript}`);
            logger.info(`\nAsegúrate de tener el archivo upload-youtube.py en la raíz del proyecto`);
            process.exit(1);
        }

        // Verificar que existe client_secret.json (credenciales de YouTube)
        const hasCredentials = fs.existsSync('client_secret.json') || fs.existsSync('credentials.json');
        if (!hasCredentials) {
            logger.warn(`\n⚠️ ADVERTENCIA: No se encontraron credenciales de YouTube`);
            logger.warn(`   Se necesita 'client_secret.json' o 'credentials.json'`);
            logger.warn(`   Descárgalo desde: https://console.cloud.google.com/apis/credentials`);
            logger.warn(`   La subida a YouTube fallará sin las credenciales\n`);
        }

        // Inicializar scraper UNA VEZ
        const scraper = new PerplexityScraper();
        await scraper.initialize();
        await scraper.extractData();
        logger.success("✅ Scraper inicializado\n");

        // Cargar progreso anterior
        const progreso = cargarProgreso();
        const temasCompletados = progreso.completados.map(c => c.tema);

        if (temasCompletados.length > 0) {
            logger.info(`\n📋 Progreso anterior encontrado:`);
            logger.info(`   ✅ ${temasCompletados.length} temas ya completados`);
            logger.info(`   ⏭️ Saltando temas completados...\n`);
        }

        // Filtrar temas pendientes
        const temasPendientes = temas.filter(t => !temasCompletados.includes(t));

        if (temasPendientes.length === 0) {
            logger.success(`\n✅ ¡Todos los temas ya están completados!`);
            logger.info(`Para reiniciar desde cero, elimina el archivo: progress.json\n`);
            process.exit(0);
        }

        logger.info(`📝 Temas pendientes: ${temasPendientes.length}/${temas.length}\n`);

        // Procesar cada tema pendiente CON REINTENTOS
        const resultados = [];
        for (let i = 0; i < temasPendientes.length; i++) {
            const tema = temasPendientes[i];
            const numeroGlobal = temas.indexOf(tema) + 1; // Número en lista original

            const resultado = await processTemaConReintentos(scraper, tema, numeroGlobal, temas.length);
            resultados.push(resultado);

            // Guardar progreso si fue exitoso
            if (resultado.success) {
                marcarCompletado(progreso, tema, resultado);
            }

            // Pausa entre videos (opcional)
            if (i < temasPendientes.length - 1) {
                logger.info(`⏸️ Pausa de 10 segundos antes del siguiente video...\n`);
                await scraper.driver.sleep(10000);
            }
        }

        // Combinar con resultados anteriores
        const todosLosResultados = [
            ...progreso.completados.map(c => ({ success: true, tema: c.tema, videoPath: c.videoPath, youtubeUrl: c.youtubeUrl, videoId: c.videoId })),
            ...resultados
        ];

        // Resumen final
        logger.info("\n" + "=".repeat(60));
        logger.info("📊 RESUMEN FINAL");
        logger.info("=".repeat(60));

        const exitosos = todosLosResultados.filter(r => r.success).length;
        const fallidos = todosLosResultados.filter(r => !r.success).length;

        logger.info(`✅ Exitosos: ${exitosos}/${temas.length}`);
        logger.info(`❌ Fallidos: ${fallidos}/${temas.length}\n`);

        logger.info("VIDEOS SUBIDOS:");
        logger.info("-".repeat(60));

        todosLosResultados.forEach((r, i) => {
            if (r.success) {
                logger.success(`✅ ${i + 1}. ${r.tema}`);
                logger.info(`   📂 Archivo: ${path.basename(r.videoPath)}`);
                logger.info(`   🔗 YouTube: ${r.youtubeUrl}`);
                if (r.intentos) logger.info(`   🔄 Intentos: ${r.intentos}`);
                logger.info('');
            } else {
                logger.error(`❌ ${i + 1}. ${r.tema}`);
                logger.error(`   Error: ${r.error}`);
                if (r.intentos) logger.error(`   Intentos fallidos: ${r.intentos}`);
                logger.info('');
            }
        });

        logger.info("=".repeat(60));
        logger.info("\n🎉 ¡Proceso completado!");
        logger.info(`✅ ${exitosos} videos subidos exitosamente a YouTube`);
        logger.info(`❌ ${fallidos} videos fallaron\n`);

        // Limpiar archivo de progreso si todo salió bien
        if (fallidos === 0 && temasPendientes.length > 0) {
            try {
                fs.unlinkSync(PROGRESS_FILE);
                logger.success(`🧹 Archivo de progreso eliminado (todo completado)\n`);
            } catch (err) {
                // Ignorar error si no existe
            }
        }

        process.exit(0);

    } catch (err) {
        logger.error(`\n❌ ERROR FATAL: ${err.message}`);
        if (config.logging.verbose) {
            logger.error(`\nStack trace:\n${err.stack}`);
        }
        process.exit(1);
    }
})();
