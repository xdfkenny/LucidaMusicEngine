#!/usr/bin/env node

const app = require('./src/app');
const { setupUnhandledErrors } = require('./middleware/errorHandler');

// Setup error handling for uncaught exceptions
setupUnhandledErrors();

// Start the application
const server = app.start();

// Handle graceful shutdown
process.on('SIGTERM', () => {
    console.log('🔄 Received SIGTERM, shutting down gracefully...');
    app.shutdown();
});

process.on('SIGINT', () => {
    console.log('🔄 Received SIGINT, shutting down gracefully...');
    app.shutdown();
});

module.exports = server;
