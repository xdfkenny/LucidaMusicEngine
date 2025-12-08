const config = require('../config/config');

/**
 * Validate search query parameter
 */
function validateSearchQuery(query) {
    if (!query || typeof query !== 'string') {
        return {
            isValid: false,
            error: 'Search query is required and must be a string'
        };
    }

    const trimmedQuery = query.trim();
    
    if (trimmedQuery.length === 0) {
        return {
            isValid: false,
            error: 'Search query cannot be empty'
        };
    }

    if (trimmedQuery.length < 2) {
        return {
            isValid: false,
            error: 'Search query must be at least 2 characters long'
        };
    }

    if (trimmedQuery.length > 200) {
        return {
            isValid: false,
            error: 'Search query cannot exceed 200 characters'
        };
    }

    // Check for potentially dangerous characters
    const dangerousPatterns = /<script|javascript:|onload=|onerror=/i;
    if (dangerousPatterns.test(trimmedQuery)) {
        return {
            isValid: false,
            error: 'Search query contains invalid characters'
        };
    }

    return {
        isValid: true,
        query: trimmedQuery
    };
}

/**
 * Validate download request
 */
function validateDownloadRequest(url, options = {}) {
    if (!url || typeof url !== 'string') {
        return {
            isValid: false,
            error: 'URL is required and must be a string'
        };
    }

    const trimmedUrl = url.trim();
    
    if (trimmedUrl.length === 0) {
        return {
            isValid: false,
            error: 'URL cannot be empty'
        };
    }

    // Validate URL format
    try {
        new URL(trimmedUrl);
    } catch (error) {
        return {
            isValid: false,
            error: 'Invalid URL format'
        };
    }

    // Validate URL domain (should be a music service)
    const allowedDomains = [
        'tidal.com',
        'open.spotify.com',
        'music.apple.com',
        'lucida.to'
    ];
    
    const urlObj = new URL(trimmedUrl);
    const isAllowedDomain = allowedDomains.some(domain => 
        urlObj.hostname.includes(domain)
    );

    if (!isAllowedDomain) {
        return {
            isValid: false,
            error: `URL must be from one of the supported domains: ${allowedDomains.join(', ')}`
        };
    }

    // Validate options
    const optionsValidation = validateDownloadOptions(options);
    if (!optionsValidation.isValid) {
        return optionsValidation;
    }

    return {
        isValid: true,
        url: trimmedUrl,
        options: { ...config.DEFAULT_DOWNLOAD_OPTIONS, ...options }
    };
}

/**
 * Validate download options
 */
function validateDownloadOptions(options) {
    if (!options || typeof options !== 'object') {
        return {
            isValid: false,
            error: 'Options must be an object'
        };
    }

    const validatedOptions = {};

    // Validate country
    if (options.country !== undefined) {
        if (!config.SUPPORTED_COUNTRIES.includes(options.country)) {
            return {
                isValid: false,
                error: `Country must be one of: ${config.SUPPORTED_COUNTRIES.join(', ')}`
            };
        }
        validatedOptions.country = options.country;
    }

    // Validate metadata
    if (options.metadata !== undefined && typeof options.metadata !== 'boolean') {
        return {
            isValid: false,
            error: 'Metadata option must be a boolean'
        };
    }
    validatedOptions.metadata = options.metadata;

    // Validate private
    if (options.private !== undefined && typeof options.private !== 'boolean') {
        return {
            isValid: false,
            error: 'Private option must be a boolean'
        };
    }
    validatedOptions.private = options.private;

    // Validate forceDownload
    if (options.forceDownload !== undefined && typeof options.forceDownload !== 'boolean') {
        return {
            isValid: false,
            error: 'Force download option must be a boolean'
        };
    }
    validatedOptions.forceDownload = options.forceDownload;

    // Validate groupSingles
    if (options.groupSingles !== undefined && typeof options.groupSingles !== 'boolean') {
        return {
            isValid: false,
            error: 'Group singles option must be a boolean'
        };
    }
    validatedOptions.groupSingles = options.groupSingles;

    // Validate flattenDirectories
    if (options.flattenDirectories !== undefined && typeof options.flattenDirectories !== 'boolean') {
        return {
            isValid: false,
            error: 'Flatten directories option must be a boolean'
        };
    }
    validatedOptions.flattenDirectories = options.flattenDirectories;

    // Validate albumYear
    if (options.albumYear !== undefined) {
        if (typeof options.albumYear !== 'number' && options.albumYear !== null) {
            return {
                isValid: false,
                error: 'Album year must be a number or null'
            };
        }
        
        if (options.albumYear !== null && (options.albumYear < 1900 || options.albumYear > new Date().getFullYear() + 1)) {
            return {
                isValid: false,
                error: 'Album year must be between 1900 and next year'
            };
        }
        validatedOptions.albumYear = options.albumYear;
    }

    // Validate skipTracks
    if (options.skipTracks !== undefined && typeof options.skipTracks !== 'boolean') {
        return {
            isValid: false,
            error: 'Skip tracks option must be a boolean'
        };
    }
    validatedOptions.skipTracks = options.skipTracks;

    // Validate skipCover
    if (options.skipCover !== undefined && typeof options.skipCover !== 'boolean') {
        return {
            isValid: false,
            error: 'Skip cover option must be a boolean'
        };
    }
    validatedOptions.skipCover = options.skipCover;

    return {
        isValid: true,
        options: validatedOptions
    };
}

/**
 * Validate download ID
 */
function validateDownloadId(downloadId) {
    if (!downloadId || typeof downloadId !== 'string') {
        return {
            isValid: false,
            error: 'Download ID is required and must be a string'
        };
    }

    // Download ID should be a numeric string (timestamp)
    if (!/^\d+$/.test(downloadId)) {
        return {
            isValid: false,
            error: 'Invalid download ID format'
        };
    }

    return {
        isValid: true,
        downloadId
    };
}

/**
 * Sanitize file path to prevent directory traversal
 */
function sanitizeFilePath(filePath) {
    if (typeof filePath !== 'string') {
        return null;
    }

    // Remove any null bytes and normalize path separators
    const sanitized = filePath.replace(/\0/g, '').replace(/\\/g, '/');
    
    // Check for directory traversal attempts
    if (sanitized.includes('../') || sanitized.includes('..\\')) {
        return null;
    }

    return sanitized;
}

/**
 * Validate file type
 */
function validateFileType(filename) {
    if (!filename || typeof filename !== 'string') {
        return {
            isValid: false,
            error: 'Filename is required and must be a string'
        };
    }

    const extension = filename.toLowerCase().slice(filename.lastIndexOf('.'));
    
    if (!config.ALLOWED_FILE_TYPES.includes(extension)) {
        return {
            isValid: false,
            error: `File type ${extension} is not allowed. Allowed types: ${config.ALLOWED_FILE_TYPES.join(', ')}`
        };
    }

    return {
        isValid: true,
        filename,
        extension
    };
}

module.exports = {
    validateSearchQuery,
    validateDownloadRequest,
    validateDownloadOptions,
    validateDownloadId,
    sanitizeFilePath,
    validateFileType
};
