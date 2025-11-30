/**
 * Funciones auxiliares para el proyecto
 */

const { exec } = require('child_process');
const http = require('http');
const config = require('../config/config');

/**
 * Ejecuta un comando de forma asíncrona
 */
function execPromise(command) {
    return new Promise((resolve, reject) => {
        exec(command, (err, stdout, stderr) => {
            if (err) {
                reject(err);
            } else {
                resolve(stdout);
            }
        });
    });
}

/**
 * Obtiene el PID del proceso que está usando un puerto específico
 */
function getProcessIdByPort(port) {
    return new Promise((resolve) => {
        exec(`netstat -ano | findstr :${port}`, (err, stdout, stderr) => {
            if (err) {
                return resolve(null);
            }
            const lines = stdout.trim().split('\n');
            for (const line of lines) {
                if (line.includes("LISTENING")) {
                    const parts = line.trim().split(/\s+/);
                    const pid = parts[parts.length - 1];
                    return resolve(pid);
                }
            }
            resolve(null);
        });
    });
}

/**
 * Verifica si hay una instancia de Chrome en modo depuración
 */
function isChromeDebugging(port) {
    return new Promise((resolve) => {
        const options = {
            hostname: 'localhost',
            port: port,
            path: '/json/version',
            method: 'GET',
            timeout: 2000
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => { data += chunk; });
            res.on('end', () => {
                try {
                    JSON.parse(data);
                    resolve(true); // Respuesta válida, hay una instancia
                } catch (err) {
                    resolve(false);
                }
            });
        });

        req.on('error', () => resolve(false));
        req.on('timeout', () => {
            req.destroy();
            resolve(false);
        });
        req.end();
    });
}

/**
 * Pausa la ejecución por X milisegundos
 */
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Delay aleatorio entre min y max (para parecer humano)
 */
function randomDelay(min = config.delays.min, max = config.delays.max) {
    const delay = Math.floor(Math.random() * (max - min + 1)) + min;
    return sleep(delay);
}

/**
 * Logger simple con timestamps
 */
const logger = {
    info: (message) => {
        if (config.logging.enabled) {
            console.log(`[${new Date().toLocaleTimeString()}] ℹ️  ${message}`);
        }
    },
    success: (message) => {
        if (config.logging.enabled) {
            console.log(`[${new Date().toLocaleTimeString()}] ✅ ${message}`);
        }
    },
    error: (message) => {
        if (config.logging.enabled) {
            console.error(`[${new Date().toLocaleTimeString()}] ❌ ${message}`);
        }
    },
    warn: (message) => {
        if (config.logging.enabled) {
            console.warn(`[${new Date().toLocaleTimeString()}] ⚠️  ${message}`);
        }
    },
    debug: (message) => {
        if (config.logging.enabled && config.logging.verbose) {
            console.log(`[${new Date().toLocaleTimeString()}] 🔍 ${message}`);
        }
    }
};

module.exports = {
    execPromise,
    getProcessIdByPort,
    isChromeDebugging,
    sleep,
    randomDelay,
    logger
};
