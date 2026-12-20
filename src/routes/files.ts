import { Hono } from 'hono';
import { getCurrentUser, getCookie, isAdminRole } from '../lib/auth';
import { successResponse, Errors, errorResponse, ErrorCodes } from '../lib/response';
import { logger } from '../lib/logger';
import {
    UPLOAD_CONFIG,
    ALL_ALLOWED_MIME_TYPES,
    formatFileSize,
} from '../lib/upload';
import {
    createObjectKey,
    getFileMetadata,
    isManagedObjectKey,
    removeFileMetadata,
    saveFileMetadata,
    validateUpload,
    type ManagedFileMetadata,
} from '../lib/file-ownership';
import { DEFAULT_TENANT_ID } from '../lib/tenant';
import {
    EXTRA_ALLOWED_ARCHIVE_MIME_TYPES,
    StorageBindings,
    validateAndNormalizeUpload,
} from '../lib/storage';
import { MULTIPART_OVERHEAD_LIMIT, parseBoundedMultipart } from '../lib/multipart';

type Bindings = {
    DB: D1Database;
    /** Operator assertion: the backing bucket has no public origin/access path. */
    PRIVATE_STORAGE_NON_PUBLIC?: string;
} & StorageBindings;

const files = new Hono<{ Bindings: Bindings }>();

// ============================================
// Upload File
// ============================================
files.post('/upload', async (c) => {
    const sessionId = getCookie(c.req.header('Cookie'), 'session');
    const user: any = await getCurrentUser(c.env.DB, sessionId);

    if (!user) {
        return Errors.unauthorized(c);
    }

    try {
        const contentLengthHeader = c.req.header('content-length');
        const contentLength = contentLengthHeader ? Number(contentLengthHeader) : NaN;
        // Multipart framing is bounded too; the stream cap below is authoritative.
        if (Number.isFinite(contentLength) && contentLength > UPLOAD_CONFIG.maxFileSize + MULTIPART_OVERHEAD_LIMIT) {
            return errorResponse(c, ErrorCodes.VALIDATION_ERROR, `Ukuran file maksimal ${UPLOAD_CONFIG.maxFileSizeFormatted}`, 413);
        }
        let form: FormData;
        try {
            form = await parseBoundedMultipart(c.req.raw);
        } catch (parseError) {
            if (parseError instanceof RangeError) {
                return errorResponse(c, ErrorCodes.VALIDATION_ERROR, `Ukuran file maksimal ${UPLOAD_CONFIG.maxFileSizeFormatted}`, 413);
            }
            if (parseError instanceof TypeError) return Errors.validation(c, 'Format upload tidak valid');
            throw parseError;
        }

        const fileParts: File[] = [];
        let invalidPart = false;
        form.forEach((value, name) => {
            if (value instanceof File) {
                if (name !== 'file') invalidPart = true;
                fileParts.push(value);
            } else if (name !== 'visibility') {
                invalidPart = true;
            }
        });
        if (invalidPart || fileParts.length > 1) return Errors.validation(c, 'Upload hanya menerima satu file dan field visibility');
        const file = fileParts[0];

        if (!file || typeof file.arrayBuffer !== 'function') {
            return Errors.validation(c, 'Tidak ada file yang diupload');
        }

        // Check declared size and MIME before allocating the file buffer, then
        // validate the actual byte count and signature before storage.
        if (file.size > UPLOAD_CONFIG.maxFileSize) {
            return Errors.validation(c, `Ukuran file maksimal ${UPLOAD_CONFIG.maxFileSizeFormatted}`);
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        const validated = validateAndNormalizeUpload(file, bytes, validateUpload);
        if (validated.error) return Errors.validation(c, validated.error);
        if (!c.env.STORAGE) return Errors.internal(c, 'Storage tidak dikonfigurasi');

        const key = createObjectKey();
        const visibility = form.get('visibility') === 'private' ? 'private' : 'public';
        if (visibility === 'private' && c.env.PRIVATE_STORAGE_NON_PUBLIC !== 'true') {
            return Errors.validation(c, 'Upload privat dinonaktifkan: storage belum dinyatakan non-publik');
        }
        const tenantId = String(user.tenant_id || DEFAULT_TENANT_ID);
        const contentType = validated.contentType;
        const safeFilename = validated.filename;
        await c.env.STORAGE.put(key, bytes, {
            httpMetadata: {
                contentType,
                cacheControl: visibility === 'private' ? 'private, no-store' : 'public, max-age=86400',
            },
        });
        try {
            await saveFileMetadata(c.env.DB, {
                key, ownerId: Number(user.id), tenantId, visibility,
                contentType,
                size: bytes.byteLength, filename: safeFilename,
            });
        } catch (metadataError) {
            try { await c.env.STORAGE.delete(key); }
            catch (cleanupError) { logger.error('Failed to clean up orphaned upload', asError(cleanupError), { key }); }
            throw metadataError;
        }

        const urlBase = c.env.R2_PUBLIC_URL?.replace(/\/$/, '') || '/api/files';
        const url = visibility === 'public' ? `${urlBase}/${key}` : `/api/files/${key}`;

        return successResponse(c, {
            key,
            url,
            filename: safeFilename,
            size: bytes.byteLength,
            sizeFormatted: formatFileSize(bytes.byteLength),
            contentType,
            visibility,
        }, 'File berhasil diupload', 201);


    } catch (e: any) {
        logger.error('File upload error', e, { userId: user.id });
        return Errors.internal(c);
    }
});

// ============================================
// Get File
// ============================================
// Register the literal route before the catch-all file key route.
files.get('/config', async (c) => {
    return successResponse(c, {
        maxFileSize: UPLOAD_CONFIG.maxFileSize,
        maxFileSizeFormatted: UPLOAD_CONFIG.maxFileSizeFormatted,
        allowedMimeTypes: [...new Set([...ALL_ALLOWED_MIME_TYPES, ...EXTRA_ALLOWED_ARCHIVE_MIME_TYPES])],
        allowedExtensions: {
            ...UPLOAD_CONFIG.allowedExtensions
        },
        isConfigured: !!c.env.STORAGE
    });
});

files.get('/:key{.+}', async (c) => {
    try {
        const key = c.req.param('key');
        if (!key) return Errors.validation(c, 'File key tidak valid');

        // Hard fail-closed for all internal private namespaces (e.g., private/signatures/*, private/*)
        // These must ONLY be served via dedicated authorized endpoints (e.g., /api/sertifikat/signers/:roleType/asset/:kind).
        const normalizedKey = key.replace(/^\/+/, '');
        if (
            normalizedKey.startsWith('private/') ||
            normalizedKey.startsWith('assessment-assets/') ||
            normalizedKey.includes('..')
        ) {
            return Errors.notFound(c, 'File tidak ditemukan');
        }

        // Legacy materi/ objects require authenticated session (blocks anonymous scraping of teacher uploads)
        if (normalizedKey.startsWith('materi/')) {
            const sessionId = getCookie(c.req.header('Cookie'), 'session');
            const user: any = await getCurrentUser(c.env.DB, sessionId);
            if (!user) return Errors.unauthorized(c);
        }

        // A cascaded ownership row can disappear while its object remains.
        // The managed namespace must never be treated as a legacy public key.
        let metadata: ManagedFileMetadata | null;
        try { metadata = await getFileMetadata(c.env.DB, key); }
        catch (metadataError) {
            logger.error('File ownership lookup failed', asError(metadataError), { key });
            return Errors.internal(c);
        }
        if (!metadata && isManagedObjectKey(key)) return Errors.notFound(c, 'File tidak ditemukan');
        if (metadata?.visibility === 'private') {
            const sessionId = getCookie(c.req.header('Cookie'), 'session');
            const user: any = await getCurrentUser(c.env.DB, sessionId);
            if (!user) return Errors.unauthorized(c);
            const userTenant = String(user.tenant_id || DEFAULT_TENANT_ID);

            let materiRow: any = null;
            try {
                materiRow = await c.env.DB.prepare(
                    'SELECT id, tenant_id FROM materi WHERE file_key = ? LIMIT 1'
                ).bind(key).first();
            } catch {
                try {
                    materiRow = await c.env.DB.prepare(
                        'SELECT id FROM materi WHERE file_key = ? LIMIT 1'
                    ).bind(key).first();
                } catch {
                    materiRow = null;
                }
            }

            if (materiRow) {
                const materiTenant = String(materiRow.tenant_id || metadata.tenantId || DEFAULT_TENANT_ID);
                if (userTenant !== materiTenant && !isAdminRole(user)) {
                    return Errors.forbidden(c, 'Anda tidak memiliki akses ke file materi organisasi lain');
                }
            } else if (Number(user.id) !== Number(metadata.ownerId) || userTenant !== metadata.tenantId) {
                return Errors.notFound(c, 'File tidak ditemukan');
            }
        }

        // Priority 1: Cloudflare R2 (Direct Serve)
        if (c.env.STORAGE) {
            try {
                const object = await (c.env.STORAGE as R2Bucket).get(key);
                if (object) {
                    const headers = new Headers();
                    try {
                        object.writeHttpMetadata(headers);
                    } catch {
                        // In local dev proxy, passing Headers to ProxyStub throws DevalueError
                        if (object.httpMetadata?.contentType) {
                            headers.set('content-type', object.httpMetadata.contentType);
                        }
                    }
                    if (!headers.get('content-type') && object.httpMetadata?.contentType) {
                        headers.set('content-type', object.httpMetadata.contentType);
                    }
                    if (object.httpEtag) {
                        headers.set('etag', object.httpEtag);
                    }
                    const safeInlineRasterMimes = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);
                    const servedMime = (headers.get('content-type') || 'application/octet-stream').toLowerCase().split(';')[0].trim();
                    const rawBase = (metadata?.filename || normalizedKey.split('/').pop() || 'download').split(/[\\/]/).pop() || 'download';
                    const safeUtf8Name = rawBase.replace(/[\r\n\x00-\x1F\x7F]/g, '_').replace(/\.{2,}/g, '.').trim() || 'download';
                    const asciiName = safeUtf8Name.replace(/["\\;]/g, '_').replace(/[^\x20-\x7E]/g, '_').trim() || 'download';
                    const wantsInlinePdf = c.req.query('inline') === '1' && servedMime === 'application/pdf';
                    if (wantsInlinePdf) {
                        headers.set('content-disposition', `inline; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(safeUtf8Name)}`);
                        headers.set('content-security-policy', "default-src 'none'; frame-ancestors 'self'");
                    } else if (!safeInlineRasterMimes.has(servedMime)) {
                        headers.set('content-disposition', `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(safeUtf8Name)}`);
                        if (
                            servedMime === 'text/html' ||
                            servedMime === 'application/xhtml+xml' ||
                            servedMime === 'image/svg+xml' ||
                            servedMime === 'text/xml' ||
                            servedMime === 'application/xml' ||
                            servedMime === 'text/javascript' ||
                            servedMime === 'application/javascript'
                        ) {
                            headers.set('content-type', 'application/octet-stream');
                        }
                        headers.set('content-security-policy', "default-src 'none'; sandbox");
                    } else {
                        headers.set('content-security-policy', "default-src 'none'; sandbox");
                    }
                    headers.set('x-content-type-options', 'nosniff');
                    headers.set('cache-control', metadata?.visibility === 'private' ? 'private, no-store' : 'public, max-age=86400');
                    if (metadata?.visibility !== 'private') {
                        headers.set('cross-origin-resource-policy', 'cross-origin');
                        headers.set('access-control-allow-origin', '*');
                    }
                    return new Response(object.body, { headers });
                }
            } catch (r2Err: any) {
                logger.warn('R2 get file failed or threw proxy error', { key, error: r2Err?.message });
            }
        }

        // Missing private objects must never redirect to a public fallback.
        if (metadata?.visibility === 'private') return Errors.notFound(c, 'File tidak ditemukan');

        // Graceful fallback strictly for logos/ image assets (never hijack missing PDF/document files containing "logo")
        if (isLogoImageKey(normalizedKey)) {
            return c.redirect('/static/img/logo-kkg.png');
        }

        return Errors.notFound(c, 'File tidak ditemukan');

    } catch (e: any) {
        logger.error('Get file error', e);
        const key = (c.req.param('key') || '').replace(/^\/+/, '');
        if (isLogoImageKey(key)) {
            return c.redirect('/static/img/logo-kkg.png');
        }
        return Errors.internal(c);
    }
});

// ============================================
// Delete File
// ============================================
files.delete('/:key{.+}', async (c) => {
    const sessionId = getCookie(c.req.header('Cookie'), 'session');
    const user: any = await getCurrentUser(c.env.DB, sessionId);

    if (!user) return Errors.unauthorized(c);

    try {
        const key = c.req.param('key');
        if (!key) return Errors.validation(c, 'File key tidak valid');

        const metadata = await getFileMetadata(c.env.DB, key);
        if (!metadata) return Errors.notFound(c, 'File tidak ditemukan atau tidak dapat dikelola');
        if (Number(user.id) !== Number(metadata.ownerId) || String(user.tenant_id || DEFAULT_TENANT_ID) !== metadata.tenantId) {
            return Errors.notFound(c, 'File tidak ditemukan');
        }
        if (!c.env.STORAGE) return Errors.internal(c, 'Storage tidak dikonfigurasi');
        await c.env.STORAGE.delete(key);
        await removeFileMetadata(c.env.DB, key);

        logger.info('Managed file deleted', { userId: user.id, key });
        return successResponse(c, null, 'File berhasil dihapus');

    } catch (e: any) {
        logger.error('Delete file error', e, { userId: user.id });
        return Errors.internal(c);
    }
});

export default files;

function asError(value: unknown): Error {
    return value instanceof Error ? value : new Error(String(value));
}

function isLogoImageKey(normalizedKey: string): boolean {
    if (!normalizedKey.startsWith('logos/')) return false;
    return /\.(png|jpe?g|webp|gif)$/i.test(normalizedKey);
}
