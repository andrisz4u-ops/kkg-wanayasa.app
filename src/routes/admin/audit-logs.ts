import { Hono } from 'hono';
import { successResponse, Errors } from '../../lib/response';
import {
  createAuditLog,
  getAuditLogs,
  getAuditActionTypes,
  getAuditEntityTypes,
  getAuditStats,
  cleanOldAuditLogs,
  formatAuditAction,
} from '../../lib/audit';
import { validate, auditLogsQuerySchema, cleanupLogsSchema } from '../../lib/validation';
import { logger } from '../../lib/logger';
import { requireStrictAdmin, bulkRateLimit } from './shared';
import type { AppBindings, AppVariables } from '../../types/env';

const auditLogs = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>();

// Get audit logs with filtering and Zod validation
auditLogs.get('/logs', requireStrictAdmin, async (c) => {
  try {
    const queryParams = {
      user_id: c.req.query('user_id') || undefined,
      action: c.req.query('action') || undefined,
      entity_type: c.req.query('entity_type') || undefined,
      start_date: c.req.query('start_date') || undefined,
      end_date: c.req.query('end_date') || undefined,
      search: c.req.query('search') || undefined,
      page: c.req.query('page') || '1',
      limit: c.req.query('limit') || '50',
    };

    const validation = validate(auditLogsQuerySchema, queryParams);
    if (!validation.success) {
      return c.json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Parameter query tidak valid',
          details: validation.errors,
        },
      }, 400);
    }

    const { user_id, action, entity_type, start_date, end_date, search, page, limit } = validation.data;
    const offset = (page - 1) * limit;

    const { logs, total } = await getAuditLogs(c.env.DB, {
      userId: user_id,
      action,
      entityType: entity_type,
      startDate: start_date,
      endDate: end_date,
      search,
      limit,
      offset,
    });

    return successResponse(c, {
      logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page < Math.ceil(total / limit),
        hasPrevPage: page > 1,
      },
    });
  } catch (e: any) {
    logger.error('Get audit logs error', e instanceof Error ? e : new Error(String(e)), { requestId: c.get('requestId') });
    return Errors.internal(c);
  }
});

// Get audit log statistics
auditLogs.get('/logs/stats', requireStrictAdmin, async (c) => {
  try {
    const stats = await getAuditStats(c.env.DB);
    return successResponse(c, stats);
  } catch (e: any) {
    logger.error('Get audit stats error', e instanceof Error ? e : new Error(String(e)), { requestId: c.get('requestId') });
    return Errors.internal(c);
  }
});

// Get available action types for filtering
auditLogs.get('/logs/actions', requireStrictAdmin, async (c) => {
  try {
    const actions = await getAuditActionTypes(c.env.DB);
    return successResponse(c, actions.map(action => ({
      value: action,
      label: formatAuditAction(action),
    })));
  } catch (e: any) {
    logger.error('Get audit actions error', e instanceof Error ? e : new Error(String(e)), { requestId: c.get('requestId') });
    return Errors.internal(c);
  }
});

// Get available entity types for filtering
auditLogs.get('/logs/entities', requireStrictAdmin, async (c) => {
  try {
    const entities = await getAuditEntityTypes(c.env.DB);
    return successResponse(c, entities);
  } catch (e: any) {
    logger.error('Get audit entities error', e instanceof Error ? e : new Error(String(e)), { requestId: c.get('requestId') });
    return Errors.internal(c);
  }
});

// Clean old audit logs (retention) with Zod validation
auditLogs.post('/logs/cleanup', requireStrictAdmin, bulkRateLimit, async (c) => {
  try {
    const body = await c.req.json();

    const validation = validate(cleanupLogsSchema, body);
    if (!validation.success) {
      return c.json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Parameter cleanup tidak valid',
          details: validation.errors,
        },
      }, 400);
    }

    const { days_to_keep } = validation.data;
    const deleted = await cleanOldAuditLogs(c.env.DB, days_to_keep);

    const currentUser: any = c.get('user');
    await createAuditLog(c.env.DB, {
      user_id: currentUser.id,
      action: 'LOGS_CLEANUP',
      entity_type: 'audit_logs',
      details: { action: 'cleanup_audit_logs', days_to_keep, deleted_count: deleted },
      ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
      user_agent: c.req.header('User-Agent'),
    });

    return successResponse(c, { deleted }, `${deleted} log lama berhasil dihapus`);
  } catch (e: any) {
    logger.error('Cleanup audit logs error', e instanceof Error ? e : new Error(String(e)), { requestId: c.get('requestId') });
    return Errors.internal(c);
  }
});

export default auditLogs;
