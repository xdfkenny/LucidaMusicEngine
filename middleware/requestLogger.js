const config = require('../config/config');

/**
 * Request logging middleware
 */
function requestLogger(req, res, next) {
    const startTime = Date.now();
    const requestId = generateRequestId();
    
    // Add request ID to request object
    req.requestId = requestId;

    // Log the incoming request
    console.log(`📥 ${req.method} ${req.originalUrl}`, {
        requestId,
        ip: req.ip || req.connection.remoteAddress,
        userAgent: req.get('User-Agent'),
        timestamp: new Date().toISOString()
    });

    // Override res.end to log the response
    const originalEnd = res.end;
    res.end = function(chunk, encoding) {
        const duration = Date.now() - startTime;
        const logLevel = getLogLevel(res.statusCode);
        
        console.log(`📤 ${req.method} ${req.originalUrl} ${res.statusCode}`, {
            requestId,
            statusCode: res.statusCode,
            duration: `${duration}ms`,
            contentLength: res.get('Content-Length') || 0,
            timestamp: new Date().toISOString()
        });

        // Call the original end function
        originalEnd.call(this, chunk, encoding);
    };

    next();
}

/**
 * Generate a unique request ID
 */
function generateRequestId() {
    return Math.random().toString(36).substr(2, 9);
}

/**
 * Get log level based on status code
 */
function getLogLevel(statusCode) {
    if (statusCode >= 500) return 'error';
    if (statusCode >= 400) return 'warn';
    if (statusCode >= 300) return 'info';
    return 'info';
}

/**
 * Custom logger for different levels
 */
const logger = {
    info: (message, meta = {}) => {
        console.log(`ℹ️  ${message}`, {
            ...meta,
            timestamp: new Date().toISOString(),
            level: 'info'
        });
    },
    
    warn: (message, meta = {}) => {
        console.warn(`⚠️  ${message}`, {
            ...meta,
            timestamp: new Date().toISOString(),
            level: 'warn'
        });
    },
    
    error: (message, meta = {}) => {
        console.error(`❌ ${message}`, {
            ...meta,
            timestamp: new Date().toISOString(),
            level: 'error'
        });
    },
    
    debug: (message, meta = {}) => {
        if (config.NODE_ENV === 'development') {
            console.log(`🐛 ${message}`, {
                ...meta,
                timestamp: new Date().toISOString(),
                level: 'debug'
            });
        }
    }
};

module.exports = {
    requestLogger,
    logger
};
