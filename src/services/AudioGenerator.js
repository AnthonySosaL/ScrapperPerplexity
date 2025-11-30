/**
 * ============================================
 * Archivo: AudioGenerator.js
 * Ubicación: /src/services/AudioGenerator.js
 * Propósito: Generar audio TTS usando edge-tts (Python)
 * Descripción: Wrapper de Node.js para tts.py con voces en inglés alternadas
 * ============================================
 */

const { exec } = require('child_process');
const util = require('util');
const fs = require('fs');
const path = require('path');
const execPromise = util.promisify(exec);
const config = require('../config/config');
const { logger } = require('../utils/helpers');

class AudioGenerator {
    constructor() {
        this.ttsScript = path.join(__dirname, '../../tts.py');
        this.outputDir = config.PATHS.TEMP_AUDIO || './output/temp/audio';

        // Voces en INGLÉS (alternas mujer/hombre)
        this.voices = {
            female: [
                'en-US-JennyNeural',     // Mujer americana clara
                'en-US-AriaNeural',      // Mujer americana expresiva
                'en-GB-SoniaNeural'      // Mujer británica
            ],
            male: [
                'en-US-GuyNeural',       // Hombre americano claro
                'en-US-EricNeural',      // Hombre americano profesional
                'en-GB-RyanNeural'       // Hombre británico
            ]
        };

        this.currentVoiceIndex = 0; // Índice para alternar
    }

    /**
     * Obtiene la siguiente voz (alterna mujer/hombre)
     */
    getNextVoice() {
        const isFemale = this.currentVoiceIndex % 2 === 0;
        const voiceList = isFemale ? this.voices.female : this.voices.male;
        const voiceIndex = Math.floor(this.currentVoiceIndex / 2) % voiceList.length;
        const voice = voiceList[voiceIndex];

        this.currentVoiceIndex++;

        const gender = isFemale ? '👩 Mujer' : '👨 Hombre';
        logger.info(`🎙️ Voz seleccionada: ${voice} (${gender})`);

        return voice;
    }

    /**
     * Genera audio desde un texto usando edge-tts
     */
    async generateAudio(text, outputFilename = null, voice = null) {
        try {
            // Crear directorio si no existe
            if (!fs.existsSync(this.outputDir)) {
                fs.mkdirSync(this.outputDir, { recursive: true });
                logger.info(`📁 Creado directorio: ${this.outputDir}`);
            }

            // Si no se especifica voz, usar la siguiente en rotación
            if (!voice) {
                voice = this.getNextVoice();
            }

            // Nombre del archivo
            const filename = outputFilename || `audio-${Date.now()}.mp3`;
            const outputPath = path.join(this.outputDir, filename);

            logger.info(`🎙️ Generando audio: "${text.substring(0, 50)}..."`);

            // Escapar comillas para el comando
            const escapedText = text.replace(/"/g, '""');

            // Comando Python
            const command = `python "${this.ttsScript}" "${escapedText}" "${outputPath}" "${voice}"`;

            try {
                const { stdout, stderr } = await execPromise(command, {
                    timeout: 60000,
                    windowsHide: true
                });

                if (stdout) logger.info(`📤 stdout: ${stdout}`);
                if (stderr) logger.warn(`⚠️ stderr: ${stderr}`);

            } catch (execError) {
                logger.error(`❌ Error ejecutando Python:`);
                logger.error(`Código: ${execError.code}`);
                logger.error(`stdout: ${execError.stdout}`);
                logger.error(`stderr: ${execError.stderr}`);
                throw execError;
            }

            // Verificar que el archivo existe
            if (!fs.existsSync(outputPath)) {
                throw new Error(`El archivo de audio no se generó: ${outputPath}`);
            }

            const stats = fs.statSync(outputPath);
            logger.success(`✅ Audio generado: ${filename} (${(stats.size / 1024).toFixed(2)} KB)`);

            // Leer timestamps si existen
            const timestampsPath = outputPath.replace('.mp3', '_timestamps.json');
            let timestamps = null;

            if (fs.existsSync(timestampsPath)) {
                const timestampsContent = fs.readFileSync(timestampsPath, 'utf-8');
                timestamps = JSON.parse(timestampsContent);
                logger.success(`✅ Timestamps cargados: ${timestamps.word_count} palabras, ${timestamps.duration.toFixed(2)}s`);
            }

            return {
                audioPath: outputPath,
                timestamps: timestamps
            };

        } catch (err) {
            logger.error(`❌ Error generando audio: ${err.message}`);
            throw err;
        }
    }

    /**
     * Obtiene la duración real de un archivo MP3 usando mutagen (Python)
     */
    async getAudioDuration(audioPath) {
        try {
            const pythonCmd = `python -c "from mutagen.mp3 import MP3; audio = MP3('${audioPath.replace(/\\/g, '\\\\')}'); print(audio.info.length)"`;

            const { stdout } = await execPromise(pythonCmd, { timeout: 5000, windowsHide: true });
            const duration = parseFloat(stdout.trim());

            logger.info(`⏱️ Duración real del audio: ${duration.toFixed(2)}s`);
            return duration;

        } catch (err) {
            logger.warn(`⚠️ No se pudo obtener duración real: ${err.message}`);
            return null;
        }
    }

    /**
     * Genera audio del script completo (todas las secciones)
     */
    async generateFromScript(scriptJSON) {
        try {
            logger.info("🎬 Generando audio del script completo...");

            // Construir el texto completo
            const textos = [];

            // Hook
            if (scriptJSON.hook?.texto) {
                textos.push(scriptJSON.hook.texto);
            }

            // Secciones
            if (scriptJSON.secciones && scriptJSON.secciones.length > 0) {
                scriptJSON.secciones.forEach(seccion => {
                    textos.push(seccion.texto);
                });
            }

            // CTA
            if (scriptJSON.cta?.texto) {
                textos.push(scriptJSON.cta.texto);
            }

            const textoCompleto = textos.join('. ');
            logger.info(`📝 Texto completo: ${textoCompleto.length} caracteres`);

            // Generar el audio (VOZ ALTERNA automáticamente)
            const result = await this.generateAudio(textoCompleto, 'narration-full.mp3');

            // Obtener duración real
            const realDuration = await this.getAudioDuration(result.audioPath);

            if (realDuration && result.timestamps) {
                result.timestamps.realDuration = realDuration;

                if (Math.abs(realDuration - result.timestamps.duration) > 2) {
                    logger.warn(`⚠️ Diferencia de duración detectada:`);
                    logger.warn(`   Estimada: ${result.timestamps.duration.toFixed(2)}s`);
                    logger.warn(`   Real: ${realDuration.toFixed(2)}s`);
                }
            }

            return result;

        } catch (err) {
            logger.error(`❌ Error generando audio del script: ${err.message}`);
            throw err;
        }
    }

    /**
     * Limpia archivos temporales de audio
     */
    cleanTempAudio() {
        try {
            if (fs.existsSync(this.outputDir)) {
                const files = fs.readdirSync(this.outputDir);
                files.forEach(file => {
                    fs.unlinkSync(path.join(this.outputDir, file));
                });
                logger.success(`🧹 ${files.length} archivos de audio eliminados`);
            }
        } catch (err) {
            logger.warn(`⚠️ Error limpiando audio temp: ${err.message}`);
        }
    }
}

module.exports = AudioGenerator;
