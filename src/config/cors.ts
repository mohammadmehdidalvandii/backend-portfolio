// Parses the CORS_ORIGINS allowlist. Each entry must be an exact origin
// (scheme://host[:port]) with no path, trailing slash, or wildcard.
// Throws at import time so the app fails to start on a bad configuration.
export const parseAllowedOrigins = (raw:string | undefined , isProduction:boolean):string[] =>{
    const entries = (raw || '')
        .split(',')
        .map(origin => origin.trim())
        .filter(Boolean);

    if(entries.length === 0 && isProduction){
        throw new Error('CORS_ORIGINS must list at least one origin when NODE_ENV=production');
    }

    for(const entry of entries){
        let parsed:URL;
        try{
            parsed = new URL(entry);
        }catch{
            throw new Error(`CORS_ORIGINS entry is not a valid URL: ${entry}`);
        }

        const isWebScheme = parsed.protocol === 'http:' || parsed.protocol === 'https:';
        if(!isWebScheme || parsed.origin !== entry){
            throw new Error(`CORS_ORIGINS entry must be an exact origin like https://site.example (no path, trailing slash, or *): ${entry}`);
        }
    }

    return entries;
};

export const allowedOrigins = parseAllowedOrigins(
    process.env.CORS_ORIGINS,
    process.env.NODE_ENV === 'production'
);
