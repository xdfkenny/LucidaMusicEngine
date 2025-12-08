const express = require('express');
const fs = require('fs').promises;
const path = require('path');
const config = require('../config/config');

const router = express.Router();

/**
 * Basic health check
 * GET /api/health
 */
router.get('/', async (req, res) => {
    try {
        const healthInfo = {
            status: 'ok',
            timestamp: new Date().toISOString(),
            uptime: process.uptime(),
            environment: config.NODE_ENV,
            version: process.env.npm_package_version || '2.0.0',
            memory: process.memoryUsage(),
            message: 'Combined Music App is running'
        };

        res.json(healthInfo);
    } catch (error) {
        res.status(500).json({
            status: 'error',
            timestamp: new Date().toISOString(),
            error: 'Health check failed',
            message: error.message
        });
    }
});

/**
 * Detailed health check with service status
 * GET /api/health/detailed
 */
router.get('/detailed', async (req, res) => {
    try {
        const checks = await performHealthChecks();
        
        const healthInfo = {
            status: checks.overallStatus,
            timestamp: new Date().toISOString(),
            uptime: process.uptime(),
            environment: config.NODE_ENV,
            version: process.env.npm_package_version || '2.0.0',
            memory: process.memoryUsage(),
            checks,
            services: {
                lucida: await checkLucidaService(),
                filesystem: await checkFileSystem(),
                memory: checkMemoryUsage(),
                downloads: await checkDownloadsDirectory()
            }
        };

        const statusCode = healthInfo.status === 'ok' ? 200 : 503;
        res.status(statusCode).json(healthInfo);
    } catch (error) {
        res.status(500).json({
            status: 'error',
            timestamp: new Date().toISOString(),
            error: 'Detailed health check failed',
            message: error.message
        });
    }
});

/**
 * Check if Lucida service is accessible
 */
async function checkLucidaService() {
    try {
        const response = await fetch(`${config.LUCIDA.BASE_URL}/health`, {
            method: 'GET',
            timeout: 5000,
            headers: {
                'User-Agent': config.LUCIDA.USER_AGENT
            }
        });

        return {
            status: response.ok ? 'ok' : 'error',
            responseTime: response.headers.get('x-response-time') || 'unknown',
            statusCode: response.status
        };
    } catch (error) {
        return {
            status: 'error',
            error: error.message,
            message: 'Lucida service is not accessible'
        };
    }
}

/**
 * Check file system access
 */
async function checkFileSystem() {
    try {
        const testFile = path.join(config.DOWNLOADS_DIR, '.health-check');
        await fs.writeFile(testFile, 'health check');
        await fs.unlink(testFile);
        
        return {
            status: 'ok',
            message: 'File system is accessible'
        };
    } catch (error) {
        return {
            status: 'error',
            error: error.message,
            message: 'File system access failed'
        };
    }
}

/**
 * Check memory usage
 */
function checkMemoryUsage() {
    const usage = process.memoryUsage();
    const totalMemory = usage.heapTotal;
    const usedMemory = usage.heapUsed;
    const memoryUsagePercent = (usedMemory / totalMemory) * 100;

    return {
        status: memoryUsagePercent < 90 ? 'ok' : 'warning',
        usage: {
            rss: `${Math.round(usage.rss / 1024 / 1024)}MB`,
            heapTotal: `${Math.round(totalMemory / 1024 / 1024)}MB`,
            heapUsed: `${Math.round(usedMemory / 1024 / 1024)}MB`,
            external: `${Math.round(usage.external / 1024 / 1024)}MB`,
            usagePercent: Math.round(memoryUsagePercent)
        }
    };
}

/**
 * Check downloads directory
 */
async function checkDownloadsDirectory() {
    try {
        const stats = await fs.stat(config.DOWNLOADS_DIR);
        const files = await fs.readdir(config.DOWNLOADS_DIR);
        
        return {
            status: 'ok',
            path: config.DOWNLOADS_DIR,
            exists: true,
            fileCount: files.length,
            lastModified: stats.mtime
        };
    } catch (error) {
        return {
            status: 'error',
            path: config.DOWNLOADS_DIR,
            exists: false,
            error: error.message
        };
    }
}

/**
 * Perform all health checks
 */
async function performHealthChecks() {
    const checks = {
        lucida: await checkLucidaService(),
        filesystem: await checkFileSystem(),
        memory: checkMemoryUsage(),
        downloads: await checkDownloadsDirectory()
    };

    const failedChecks = Object.values(checks).filter(check => 
        check.status === 'error' || check.status === 'warning'
    );

    return {
        ...checks,
        overallStatus: failedChecks.length === 0 ? 'ok' : 'degraded',
        failedChecks: failedChecks.length,
        totalChecks: Object.keys(checks).length
    };
}

/**
 * Service readiness check (for Kubernetes/Docker)
 * GET /api/health/ready
 */
router.get('/ready', async (req, res) => {
    try {
        const checks = await performHealthChecks();
        const isReady = checks.overallStatus === 'ok' && 
                       checks.filesystem.status === 'ok' &&
                       checks.memory.status !== 'error';

        const statusCode = isReady ? 200 : 503;
        
        res.status(statusCode).json({
            status: isReady ? 'ready' : 'not ready',
            timestamp: new Date().toISOString(),
            checks
        });
    } catch (error) {
        res.status(503).json({
            status: 'not ready',
            timestamp: new Date().toISOString(),
            error: error.message
        });
    }
});

/**
 * Liveness check (for Kubernetes/Docker)
 * GET /api/health/live
 */
router.get('/live', (req, res) => {
    res.json({
        status: 'alive',
        timestamp: new Date().toISOString(),
        uptime: process.uptime()
    });
});

module.exports = router;
