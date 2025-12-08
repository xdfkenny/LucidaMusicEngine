const config = require('../config/config');

/**
 * Global error handler middleware
 */
function errorHandler(err, req, res, next) {
    console.error('❌ Error occurred:', {
        message: err.message,
        stack: err.stack,
        url: req.url,
        method: req.method,
        timestamp: new Date().toISOString()
    });

    // Default error response
    let statusCode = 500;
    let message = 'Internal server error';
    let details = null;

    // Handle specific error types
    if (err.name === 'ValidationError') {
        statusCode = 400;
        message = 'Validation error';
        details = err.message;
    } else if (err.name === 'UnauthorizedError') {
        statusCode = 401;
        message = 'Unauthorized access';
    } else if (err.name === 'ForbiddenError') {
        statusCode = 403;
        message = 'Access forbidden';
    } else if (err.name === 'NotFoundError') {
        statusCode = 404;
        message = 'Resource not found';
    } else if (err.code === 'ENOENT') {
        statusCode = 404;
        message = 'File or directory not found';
    } else if (err.code === 'EACCES') {
        statusCode = 403;
        message = 'Permission denied';
    } else if (err.code === 'ETIMEDOUT') {
        statusCode = 504;
        message = 'Request timeout';
    }

    const errorResponse = {
        success: false,
        error: message,
        timestamp: new Date().toISOString(),
        path: req.url,
        method: req.method
    };

    // Include error details in development
    if (config.NODE_ENV === 'development') {
        errorResponse.details = details || err.message;
        errorResponse.stack = err.stack;
    }

    // Include request ID if available
    if (req.requestId) {
        errorResponse.requestId = req.requestId;
    }

    res.status(statusCode).json(errorResponse);
}

/**
 * Handle 404 errors
 */
function notFoundHandler(req, res) {
    const errorResponse = {
        success: false,
        error: 'Endpoint not found',
        message: `Cannot ${req.method} ${req.originalUrl}`,
        timestamp: new Date().toISOString(),
        path: req.url,
        method: req.method,
        availableEndpoints: [
            'GET /api/search?q=<query>',
            'POST /api/download',
            'GET /api/status/:downloadId',
            'GET /api/health',
            'GET /downloads'
        ]
    };

    res.status(404).json(errorResponse);
}

/**
 * Async error wrapper for route handlers
 */
function asyncHandler(fn) {
    return (req, res, next) => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };
}

/**
 * Handle uncaught exceptions
 */
function setupUnhandledErrors() {
    process.on('uncaughtException', (err) => {
        console.error('💥 Uncaught Exception:', {
            message: err.message,
            stack: err.stack,
            timestamp: new Date().toISOString()
        });
        
        // Graceful shutdown
        process.exit(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
        console.error('💥 Unhandled Rejection:', {
            reason: reason,
            promise: promise,
            timestamp: new Date().toISOString()
        });
        
        // Continue running but log the error
        // In production, you might want to exit
    });
}

module.exports = {
    errorHandler,
    notFoundHandler,
    asyncHandler,
    setupUnhandledErrors
};
