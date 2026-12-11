export const getPublicApiUrl = () => {
    const url = process.env.PUBLIC_API_URL;

    if (!url) {
        throw new Error('PUBLIC_API_URL is not configured');
    }

    return url.replace(/\/+$/, '');
};

export const isProduction = () => process.env.NODE_ENV === 'production';
