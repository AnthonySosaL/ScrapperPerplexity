/**
 * ============================================
 * Archivo: FFmpegService.js
 * Ubicación: /src/services/FFmpegService.js
 * Propósito: Ensamblar video final con FFmpeg
 * Descripción: Une videos, audio, subtítulos con efecto ZOOM dinámico
 * ============================================
 */

const ffmpeg = require('fluent-ffmpeg');
const path = require('path');
const fs = require('fs');
const config = require('../config/config');
const { logger } = require('../utils/helpers');

class FFmpegService {
    constructor() {
        this.outputDir = config.PATHS.OUTPUT || './output/videos';
        this.tempDir = config.PATHS.TEMP || './output/temp';

        // Configuración de video
        this.width = config.video?.resolution?.width || 1080;
        this.height = config.video?.resolution?.height || 1920;
        this.fps = config.video?.fps || 30;
    }

    /**
     * Obtiene la duración de un video con ffprobe
     */
    getVideoDuration(videoPath) {
        return new Promise((resolve, reject) => {
            ffmpeg.ffprobe(videoPath, (err, metadata) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(metadata.format.duration);
                }
            });
        });
    }

    /**
     * Ensambla el video final desde el script JSON
     */
    async assembleVideo(scriptJSON, videoPaths, audioData) {
        try {
            logger.info("🎬 Ensamblando video final...\n");

            // Manejar audioData como string (legacy) u objeto nuevo
            const audioPath = typeof audioData === 'string' ? audioData : audioData.audioPath;
            const timestamps = typeof audioData === 'object' ? audioData.timestamps : null;

            // Crear directorio de salida si no existe
            if (!fs.existsSync(this.outputDir)) {
                fs.mkdirSync(this.outputDir, { recursive: true });
            }

            // Nombre del archivo de salida
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
            const outputFilename = `${scriptJSON.titulo.replace(/[^a-z0-9]/gi, '-')}-${timestamp}.mp4`;
            const outputPath = path.join(this.outputDir, outputFilename);

            logger.info(`📝 Título: ${scriptJSON.titulo}`);
            logger.info(`⏱️ Duración total: ${scriptJSON.duracion_total}s`);
            logger.info(`📹 Videos a procesar: ${videoPaths.length} secciones`);
            logger.info(`🎙️ Audio: ${path.basename(audioPath)}`);
            if (timestamps) {
                const realDur = timestamps.realDuration || timestamps.duration;
                logger.info(`🎤 Timestamps: ${timestamps.word_count} palabras, ${realDur.toFixed(2)}s`);
            }
            logger.info(`📐 Resolución: ${this.width}x${this.height}`);
            logger.info(`🔍 Efecto: ZOOM DINÁMICO activado ✨\n`);

            // Crear lista de videos con duraciones
            const videoSegments = await this.prepareVideoSegmentsWithMultiple(scriptJSON, videoPaths);

            // Crear archivo de concatenación
            const concatFile = await this.createConcatFile(videoSegments);

            // Generar subtítulos en formato ASS (con timestamps si están disponibles)
            const subtitlesFile = this.generateSubtitlesASS(scriptJSON, timestamps);

            logger.info("🔧 Procesando con FFmpeg...");
            logger.info("Esto puede tardar 2-4 minutos...\n");

            // Comando FFmpeg
            await this.executeFFmpeg(concatFile, audioPath, outputPath, subtitlesFile);

            // Limpiar archivos temporales
            fs.unlinkSync(concatFile);
            if (subtitlesFile && fs.existsSync(subtitlesFile)) {
                fs.unlinkSync(subtitlesFile);
            }

            logger.success(`\n✅ ¡Video generado exitosamente!`);
            logger.info(`📂 Ubicación: ${outputPath}`);

            const stats = fs.statSync(outputPath);
            logger.info(`📊 Tamaño: ${(stats.size / 1024 / 1024).toFixed(2)} MB`);

            return outputPath;

        } catch (err) {
            logger.error(`❌ Error ensamblando video: ${err.message}`);
            throw err;
        }
    }

    /**
     * Prepara los segmentos de video usando múltiples opciones (sin loops)
     */
    async prepareVideoSegmentsWithMultiple(scriptJSON, videoPaths) {
        const segments = [];

        // Hook
        if (scriptJSON.hook && videoPaths[0]) {
            const hookPaths = videoPaths[0].paths || [videoPaths[0].path];
            segments.push({
                paths: hookPaths,
                duration: scriptJSON.hook.duracion,
                section: 'hook'
            });
        }

        // Secciones
        if (scriptJSON.secciones) {
            scriptJSON.secciones.forEach((seccion, index) => {
                const videoData = videoPaths.find(v => v.section === `seccion-${seccion.orden}`);
                if (videoData) {
                    const seccionPaths = videoData.paths || [videoData.path];
                    segments.push({
                        paths: seccionPaths,
                        duration: seccion.duracion,
                        section: `seccion-${seccion.orden}`
                    });
                }
            });
        }

        // CTA
        if (scriptJSON.cta) {
            const ctaVideo = videoPaths.find(v => v.section === 'cta');
            if (ctaVideo) {
                const ctaPaths = ctaVideo.paths || [ctaVideo.path];
                segments.push({
                    paths: ctaPaths,
                    duration: scriptJSON.cta.duracion,
                    section: 'cta'
                });
            }
        }

        logger.info("📊 Segmentos preparados:");
        segments.forEach((seg, i) => {
            logger.info(`   ${i + 1}. ${seg.section} - ${seg.duration}s - ${seg.paths.length} opciones`);
        });
        logger.info('');

        return segments;
    }

    /**
     * Crea archivo de concatenación para FFmpeg (usa múltiples videos si es necesario)
     */
    async createConcatFile(segments) {
        // Crear directorio temp si no existe
        if (!fs.existsSync(this.tempDir)) {
            fs.mkdirSync(this.tempDir, { recursive: true });
            logger.info(`📁 Creado directorio: ${this.tempDir}`);
        }

        const concatFilePath = path.join(this.tempDir, `concat-${Date.now()}.txt`);
        const processedSegments = [];

        for (let i = 0; i < segments.length; i++) {
            const seg = segments[i];
            const targetDuration = seg.duration;

            logger.info(`⚙️ Procesando ${seg.section} (necesita ${targetDuration}s)...`);

            let accumulatedDuration = 0;
            const videosToUse = [];

            // Usar múltiples videos hasta completar la duración
            for (let videoPath of seg.paths) {
                if (accumulatedDuration >= targetDuration) break;

                try {
                    const videoDuration = await this.getVideoDuration(videoPath);
                    logger.info(`   Video ${path.basename(videoPath)}: ${videoDuration.toFixed(2)}s`);

                    const remainingTime = targetDuration - accumulatedDuration;
                    const useTime = Math.min(videoDuration, remainingTime);

                    videosToUse.push({
                        path: videoPath,
                        duration: useTime
                    });

                    accumulatedDuration += useTime;

                } catch (err) {
                    logger.warn(`   ⚠️ Error obteniendo duración de ${path.basename(videoPath)}: ${err.message}`);
                }
            }

            logger.info(`   ✅ Usando ${videosToUse.length} video(s), total: ${accumulatedDuration.toFixed(2)}s`);

            // Procesar cada video
            for (let j = 0; j < videosToUse.length; j++) {
                const video = videosToUse[j];
                const processedPath = path.join(this.tempDir, `processed-${i}-${j}.mp4`);

                await this.processVideoSegment(video.path, processedPath, video.duration);
                processedSegments.push(processedPath);
            }
        }

        // Crear archivo concat con rutas absolutas
        const concatContent = processedSegments
            .map(p => `file '${path.resolve(p).replace(/\\/g, '/')}'`)
            .join('\n');

        fs.writeFileSync(concatFilePath, concatContent, 'utf-8');

        logger.info(`\n✅ ${processedSegments.length} clips procesados con zoom dinámico\n`);

        return concatFilePath;
    }

    /**
     * Procesa un segmento individual con ZOOM PULSANTE (efecto viral)
     * El zoom hace IN → OUT constantemente para mantener atención
     */
    processVideoSegment(inputPath, outputPath, targetDuration) {
        return new Promise((resolve, reject) => {
            logger.info(`   🔍 Aplicando zoom dinámico...`);

            ffmpeg(inputPath)
                .videoFilters([
                    // 1. Escalar y recortar primero
                    `scale=${this.width * 1.2}:${this.height * 1.2}:force_original_aspect_ratio=increase`,
                    `crop=${this.width * 1.2}:${this.height * 1.2}`,

                    // 2. ZOOM PULSANTE - Hace IN y OUT constantemente
                    // Formula: zoom oscila entre 1.0 (normal) y 1.15 (15% más grande)
                    // Velocidad: completa un ciclo cada ~3 segundos
                    `zoompan=z='min(1.15,1.0+0.0008*mod(on,187))':d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${this.width}x${this.height}:fps=${this.fps}`
                ])
                .fps(this.fps)
                .duration(targetDuration)
                .videoCodec('libx264')
                .noAudio()  // ⚠️ REMOVER AUDIO del video original
                .outputOptions([
                    '-preset medium',  // Cambiado de 'fast' para mejor calidad con zoom
                    '-crf 23',
                    '-pix_fmt yuv420p'
                ])
                .output(outputPath)
                .on('end', () => {
                    logger.info(`   ✅ Zoom aplicado correctamente`);
                    resolve(outputPath);
                })
                .on('error', (err) => reject(err))
                .run();
        });
    }

    /**
     * Genera archivo de subtítulos ASS (Advanced SubStation Alpha)
     * Con timestamps reales y efecto karaoke palabra por palabra
     * ESTILO: Letras BLANCAS, animación MORADA
     */
    generateSubtitlesASS(scriptJSON, timestamps = null) {
        try {
            const subtitlesPath = path.join(this.tempDir, `subtitles-${Date.now()}.ass`);

            // Header ASS con estilo moderno (blancas → moradas al hablar)
            let assContent = `[Script Info]
Title: ${scriptJSON.titulo}
ScriptType: v4.00+
WrapStyle: 2
PlayResX: ${this.width}
PlayResY: ${this.height}

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Impact,80,&H00FFFFFF,&H00FF008B,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,5,2,2,50,50,200,1

`;

            // Función helper para formatear tiempo ASS
            const formatTime = (seconds) => {
                const hours = Math.floor(seconds / 3600);
                const minutes = Math.floor((seconds % 3600) / 60);
                const secs = Math.floor(seconds % 60);
                const cs = Math.floor((seconds % 1) * 100);
                return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
            };

            assContent += `\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`;

            // Si tenemos timestamps de palabras, usarlos (karaoke)
            if (timestamps && timestamps.words && timestamps.words.length > 0) {
                logger.info(`🎤 Usando timestamps reales: ${timestamps.word_count} palabras`);

                // Agrupar palabras en líneas (max 35 caracteres por línea)
                const lines = [];
                let currentLine = { words: [], start: 0, end: 0, text: '' };
                const maxCharsPerLine = 35;

                timestamps.words.forEach((word, index) => {
                    const testText = currentLine.text + (currentLine.text ? ' ' : '') + word.text;

                    if (testText.length > maxCharsPerLine && currentLine.words.length > 0) {
                        // Guardar línea actual y empezar nueva
                        lines.push(currentLine);
                        currentLine = {
                            words: [word],
                            start: word.start,
                            end: word.end,
                            text: word.text
                        };
                    } else {
                        // Agregar palabra a línea actual
                        if (currentLine.words.length === 0) {
                            currentLine.start = word.start;
                        }
                        currentLine.words.push(word);
                        currentLine.end = word.end;
                        currentLine.text = testText;
                    }
                });

                // Agregar última línea
                if (currentLine.words.length > 0) {
                    lines.push(currentLine);
                }

                logger.info(`📝 Dividido en ${lines.length} líneas de subtítulos`);

                // Generar eventos ASS con efecto karaoke
                lines.forEach((line, lineIndex) => {
                    let karaokeText = '';

                    line.words.forEach((word, wordIndex) => {
                        // Calcular duración en centisegundos
                        const duration = Math.round(word.duration * 100);

                        // Agregar tag de karaoke: {\k}palabra
                        karaokeText += `{\\k${duration}}${word.text}`;

                        // Agregar espacio si no es la última palabra
                        if (wordIndex < line.words.length - 1) {
                            karaokeText += ' ';
                        }
                    });

                    // Crear evento de diálogo con karaoke
                    const startTime = formatTime(line.start);
                    const endTime = formatTime(line.end);
                    assContent += `Dialogue: 0,${startTime},${endTime},Default,,0,0,0,,${karaokeText}\n`;
                });

            } else {
                // Fallback: usar duraciones estimadas del script (sin karaoke)
                logger.warn('⚠️ No se encontraron timestamps, usando duraciones estimadas');

                const wrapText = (text, maxChars = 35) => {
                    const words = text.split(' ');
                    const lines = [];
                    let currentLine = '';

                    words.forEach(word => {
                        if ((currentLine + word).length > maxChars && currentLine.length > 0) {
                            lines.push(currentLine.trim());
                            currentLine = word + ' ';
                        } else {
                            currentLine += word + ' ';
                        }
                    });

                    if (currentLine.trim().length > 0) {
                        lines.push(currentLine.trim());
                    }

                    return lines.join('\\N'); // \\N es salto de línea en ASS
                };

                let currentTime = 0;

                // Hook
                if (scriptJSON.hook?.texto) {
                    const start = currentTime;
                    const end = currentTime + scriptJSON.hook.duracion;
                    const wrappedText = wrapText(scriptJSON.hook.texto);
                    assContent += `Dialogue: 0,${formatTime(start)},${formatTime(end)},Default,,0,0,0,,${wrappedText}\n`;
                    currentTime = end;
                }

                // Secciones
                if (scriptJSON.secciones) {
                    scriptJSON.secciones.forEach(seccion => {
                        const start = currentTime;
                        const end = currentTime + seccion.duracion;
                        const wrappedText = wrapText(seccion.texto);
                        assContent += `Dialogue: 0,${formatTime(start)},${formatTime(end)},Default,,0,0,0,,${wrappedText}\n`;
                        currentTime = end;
                    });
                }

                // CTA
                if (scriptJSON.cta?.texto) {
                    const start = currentTime;
                    const end = currentTime + scriptJSON.cta.duracion;
                    const wrappedText = wrapText(scriptJSON.cta.texto);
                    assContent += `Dialogue: 0,${formatTime(start)},${formatTime(end)},Default,,0,0,0,,${wrappedText}\n`;
                }
            }

            fs.writeFileSync(subtitlesPath, assContent, 'utf-8');
            logger.info(`📝 Subtítulos ASS generados: ${path.basename(subtitlesPath)}`);

            return subtitlesPath;

        } catch (err) {
            logger.error(`❌ Error generando subtítulos: ${err.message}`);
            return null;
        }
    }

    /**
     * Ejecuta FFmpeg para concatenar, añadir audio y subtítulos
     */
    executeFFmpeg(concatFile, audioPath, outputPath, subtitlesFile = null) {
        return new Promise((resolve, reject) => {
            // Escapar ruta de subtítulos para Windows
            const escapedSubPath = subtitlesFile
                ? subtitlesFile.replace(/\\/g, '/').replace(/:/g, '\\:')
                : null;

            const videoFilters = [];

            // Agregar subtítulos si existen
            if (escapedSubPath && fs.existsSync(subtitlesFile)) {
                videoFilters.push(`ass=${escapedSubPath}`);
                logger.info(`📝 Subtítulos ASS incluidos (quemados en el video)`);
            }

            const ffmpegCommand = ffmpeg()
                .input(concatFile)
                .inputOptions(['-f concat', '-safe 0'])
                .input(audioPath)
                .videoCodec('libx264')
                .audioCodec('aac')
                .fps(this.fps);

            // Aplicar filtros de video si hay subtítulos
            if (videoFilters.length > 0) {
                ffmpegCommand.videoFilters(videoFilters);
            }

            ffmpegCommand
                .outputOptions([
                    '-map 0:v',          // Usar solo VIDEO del concat (input 0)
                    '-map 1:a',          // Usar solo AUDIO del narration (input 1)
                    '-preset medium',
                    '-crf 23',
                    '-pix_fmt yuv420p',
                    '-movflags +faststart',
                    // NO usar -shortest para que use duración del audio
                    `-s ${this.width}x${this.height}`
                ])
                .output(outputPath)
                .on('start', (cmd) => {
                    logger.debug(`Comando FFmpeg: ${cmd.substring(0, 200)}...`);
                })
                .on('progress', (progress) => {
                    if (progress.percent) {
                        process.stdout.write(`\r⏳ Progreso: ${Math.round(progress.percent)}%`);
                    }
                })
                .on('end', () => {
                    process.stdout.write('\r');
                    resolve(outputPath);
                })
                .on('error', (err) => {
                    reject(err);
                })
                .run();
        });
    }

    /**
     * Limpia archivos temporales procesados
     */
    cleanProcessedFiles() {
        try {
            const files = fs.readdirSync(this.tempDir);
            const processedFiles = files.filter(f =>
                f.startsWith('processed-') ||
                f.startsWith('concat-') ||
                f.startsWith('subtitles-')
            );

            processedFiles.forEach(file => {
                fs.unlinkSync(path.join(this.tempDir, file));
            });

            if (processedFiles.length > 0) {
                logger.success(`🧹 ${processedFiles.length} archivos temporales eliminados`);
            }
        } catch (err) {
            logger.warn(`⚠️ Error limpiando archivos: ${err.message}`);
        }
    }
}

module.exports = FFmpegService;
