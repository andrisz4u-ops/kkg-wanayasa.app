import { Errors } from '../../lib/response';
import { rateLimitMiddleware } from '../../lib/ratelimit';

export function isStrictAdminUser(user: any): boolean {
  const role = String(user?.role_extended || user?.role_label || user?.role || '').toLowerCase();
  return role === 'admin' || role === 'super_admin' || user?.role === 'admin';
}

export const requireStrictAdmin = async (c: any, next: () => Promise<void>) => {
  const currentUser: any = c.get('user');

  if (!currentUser || (currentUser.role !== 'admin' && currentUser.role !== 'super_admin')) {
    return Errors.forbidden(c, 'Aksi ini hanya dapat dilakukan oleh admin');
  }

  await next();
};

export const writeRateLimit = rateLimitMiddleware({
  windowMs: 60 * 1000,
  maxRequests: 30,
  keyPrefix: 'admin-write',
});

export const bulkRateLimit = rateLimitMiddleware({
  windowMs: 60 * 1000,
  maxRequests: 10,
  keyPrefix: 'admin-bulk',
});
