export interface StorageBindings {
    STORAGE?: R2Bucket;
    R2_PUBLIC_URL?: string;
}

export const EXTRA_ALLOWED_ARCHIVE_MIME_TYPES = [
    'application/x-zip-compressed',
    'application/vnd.rar',
] as const;

const ZIP_ACCEPTED_MIMES = new Set([
    'application/zip',
    'application/x-zip-compressed',
    'application/octet-stream',
    '',
]);

const RAR_ACCEPTED_MIMES = new Set([
    'application/x-rar-compressed',
    'application/vnd.rar',
    'application/octet-stream',
    '',
]);

export function hasZipMagicBytes(bytes: Uint8Array): boolean {
    if (bytes.byteLength < 4) return false;
    return (
        (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) ||
        (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x05 && bytes[3] === 0x06) ||
        (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x07 && bytes[3] === 0x08)
    );
}

export function hasRarMagicBytes(bytes: Uint8Array): boolean {
    if (bytes.byteLength < 6) return false;
    const prefix =
        bytes[0] === 0x52 &&
        bytes[1] === 0x61 &&
        bytes[2] === 0x72 &&
        bytes[3] === 0x21 &&
        bytes[4] === 0x1a &&
        bytes[5] === 0x07;
    if (!prefix) return false;
    if (bytes.byteLength === 6) return true;
    // RAR4: ... 00, RAR5: ... 01 00
    return bytes[6] === 0x00 || (bytes[6] === 0x01 && (bytes.byteLength === 7 || bytes[7] === 0x00));
}

export function sanitizeStorageFilename(filename: string): string {
    const base = String(filename || 'file').split(/[\\/]/).pop() || 'file';
    let cleaned = base
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .replace(/\.{2,}/g, '.')
        .replace(/_+/g, '_')
        .replace(/^[._-]+|[._-]+$/g, '');
    while (cleaned.includes('..')) {
        cleaned = cleaned.replace(/\.{2,}/g, '.');
    }
    if (!cleaned || cleaned === '.') return 'file';
    return cleaned.slice(0, 180);
}

export function sanitizeStorageFolder(folder: string): string {
    return String(folder || '')
        .split(/[\\/]/)
        .map(seg => seg.replace(/[^a-zA-Z0-9_-]/g, '').replace(/\.+/g, ''))
        .filter(seg => seg && seg !== '.' && seg !== '..')
        .join('/');
}

export function sanitizeDisplayFilename(filename: string): string {
    const base = String(filename || 'download').split(/[\\/]/).pop() || 'download';
    let cleaned = base
        .replace(/[\r\n\x00-\x1F\x7F]/g, '_')
        .replace(/\.{2,}/g, '.')
        .trim();
    while (cleaned.includes('..')) {
        cleaned = cleaned.replace(/\.{2,}/g, '.');
    }
    if (!cleaned || cleaned === '.') return 'download';
    return cleaned.slice(0, 255);
}

export function validateAndNormalizeUpload(
    file: File,
    bytes: Uint8Array,
    baseValidate: (file: File, bytes: Uint8Array) => string | null
): { error: string | null; contentType: string; filename: string } {
    const rawMime = (file.type || '').toLowerCase().split(';')[0].trim();
    const extMatch = String(file.name || '').match(/\.[^/.]+$/);
    const ext = extMatch ? extMatch[0].toLowerCase() : '';
    const safeFilename = sanitizeDisplayFilename(file.name || 'file');

    if (ext === '.zip' && ZIP_ACCEPTED_MIMES.has(rawMime)) {
        if (!hasZipMagicBytes(bytes)) {
            return { error: 'Isi file tidak sesuai dengan tipe konten', contentType: '', filename: safeFilename };
        }
        const normalizedFile = { name: file.name, size: file.size, type: 'application/zip' } as File;
        const err = baseValidate(normalizedFile, bytes);
        return { error: err, contentType: 'application/zip', filename: safeFilename };
    }

    if (ext === '.rar' && RAR_ACCEPTED_MIMES.has(rawMime)) {
        if (!hasRarMagicBytes(bytes)) {
            return { error: 'Isi file tidak sesuai dengan tipe konten', contentType: '', filename: safeFilename };
        }
        const normalizedFile = { name: file.name, size: file.size, type: 'application/x-rar-compressed' } as File;
        const err = baseValidate(normalizedFile, bytes);
        return { error: err, contentType: 'application/x-rar-compressed', filename: safeFilename };
    }

    const err = baseValidate(file, bytes);
    return { error: err, contentType: rawMime || 'application/octet-stream', filename: safeFilename };
}

export const resolveStorageConfig = async (db: D1Database, env: any): Promise<StorageBindings> => {
    try {
        const keys = ['r2_public_url'];
        const results = await db.prepare(
            `SELECT key, value FROM settings WHERE key IN ('${keys.join("','")}')`
        ).all();

        const settings: Record<string, string> = {};
        results.results?.forEach((row: any) => {
            settings[row.key] = row.value;
        });

        return {
            STORAGE: env.STORAGE,
            R2_PUBLIC_URL: settings.r2_public_url || env.R2_PUBLIC_URL || '',
        };
    } catch (e) {
        console.error('Failed to resolve storage config from DB:', e);
        return {
            STORAGE: env.STORAGE,
            R2_PUBLIC_URL: env.R2_PUBLIC_URL || '',
        };
    }
};

export const uploadFile = async (
    env: StorageBindings,
    file: File,
    folder: string = ''
): Promise<{ path: string; url: string; error?: string }> => {
    try {
        // Cloudflare R2
        if (env.STORAGE) {
            // Sanitize filename and folder consistently so ".." never appears in stored keys
            const timestamp = Date.now();
            const cleanName = sanitizeStorageFilename(file.name);
            const cleanFolder = sanitizeStorageFolder(folder);
            const filePath = cleanFolder ? `${cleanFolder}/${timestamp}_${cleanName}` : `${timestamp}_${cleanName}`;

            // Convert File to ArrayBuffer to avoid "stream must have known length" error
            // in Cloudflare Workers R2 put()
            const arrayBuffer = await file.arrayBuffer();

            await (env.STORAGE as any).put(filePath, arrayBuffer, {
                httpMetadata: { contentType: file.type || 'application/octet-stream' },
            });

            const publicUrlBase = env.R2_PUBLIC_URL?.replace(/\/$/, '') || '/api/files';
            const url = `${publicUrlBase}/${filePath}`;

            return {
                path: filePath,
                url: url
            };
        }

        return { path: '', url: '', error: 'Storage not configured (R2 missing)' };
    } catch (e: any) {
        console.error('Storage upload exception:', e);
        return { path: '', url: '', error: e.message || 'Unknown error' };
    }
};

export const deleteFile = async (
    env: StorageBindings,
    path: string
): Promise<{ error?: string }> => {
    try {
        // Try Cloudflare R2
        if (env.STORAGE) {
            try {
                await env.STORAGE.delete(path);
                return {};
            } catch (r2Error: any) {
                console.warn('R2 delete failed (might not exist):', r2Error.message);
                return { error: r2Error.message };
            }
        }

        return { error: 'Storage not configured' };
    } catch (e: any) {
        return { error: e.message };
    }
};
