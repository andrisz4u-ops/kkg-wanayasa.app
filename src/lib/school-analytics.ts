/**
 * Shared School AI Usage Analytics Helper
 * Used by both Admin Mode (/api/admin/analytics/schools) and Pengawas Mode (/api/pengawas/analytics/schools)
 * so both dashboards always display identical, auditable 6-module metrics.
 */

function formatSqliteUtc(ms: number): string {
  return new Date(ms).toISOString().replace('T', ' ').slice(0, 19);
}

export function getWibMonthUtcBounds(monthStr: string): [string, string] | null {
  const m = /^(\d{4})-(\d{2})$/.exec(monthStr);
  if (!m) return null;
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return null;
  const wibOffsetMs = 7 * 3600 * 1000;
  const startUtc = Date.UTC(year, monthIdx, 1, 0, 0, 0) - wibOffsetMs;
  const endUtc = Date.UTC(year, monthIdx + 1, 1, 0, 0, 0) - wibOffsetMs;
  return [formatSqliteUtc(startUtc), formatSqliteUtc(endUtc)];
}

export interface SchoolTeacherUsage {
  user_id: number | null;
  nama: string;
  total_all: number;
  total_cp: number;
  total_rpp: number;
  total_asesmen: number;
  total_program: number;
  total_slide: number;
  total_tts: number;
  total_other: number;
  last_used_at: string | null;
}

export async function querySchoolAiAnalytics(db: D1Database, requestedMonthInput?: string | null) {
  const currentMonthStr = new Date(Date.now() + 7 * 3600 * 1000).toISOString().substring(0, 7);
  const requestedMonth = (requestedMonthInput || '').trim() || currentMonthStr;
  const monthBounds = requestedMonth === 'all' ? null : getWibMonthUtcBounds(requestedMonth);
  if (requestedMonth !== 'all' && !monthBounds) {
    return { invalidMonth: true as const };
  }

  const sectionDedupePredicate = `NOT (feature_type = 'PROGRAM_SEKOLAH_SECTION' AND COALESCE(mata_pelajaran, '') NOT LIKE '%_bab1')`;
  const rangePredicate = monthBounds ? 'created_at >= ? AND created_at < ? AND ' : '';
  const rangeBind = monthBounds ? [monthBounds[0], monthBounds[1]] : [];

  const buildStatsSql = (withQuality: boolean) => `
    SELECT
      TRIM(sekolah) as sekolah,
      COUNT(*) as total_all,
      SUM(CASE WHEN feature_type = 'ANALISIS_CP' THEN 1 ELSE 0 END) as total_cp,
      SUM(CASE WHEN feature_type = 'RPP' THEN 1 ELSE 0 END) as total_rpp,
      SUM(CASE WHEN feature_type = 'ASESMEN' THEN 1 ELSE 0 END) as total_asesmen,
      SUM(CASE WHEN feature_type IN ('PROGRAM_SEKOLAH', 'PROGRAM_SEKOLAH_SECTION') THEN 1 ELSE 0 END) as total_program,
      SUM(CASE WHEN feature_type = 'SLIDE' THEN 1 ELSE 0 END) as total_slide,
      SUM(CASE WHEN feature_type = 'TTS' THEN 1 ELSE 0 END) as total_tts,
      SUM(CASE WHEN feature_type NOT IN ('ANALISIS_CP', 'RPP', 'ASESMEN', 'PROGRAM_SEKOLAH', 'PROGRAM_SEKOLAH_SECTION', 'SLIDE', 'TTS') THEN 1 ELSE 0 END) as total_other,
      ${withQuality ? "SUM(CASE WHEN classification_quality = 'legacy_uncertain' THEN 1 ELSE 0 END)" : '0'} as total_legacy_uncertain
    FROM ai_generation_logs
    WHERE ${rangePredicate}${sectionDedupePredicate}
    GROUP BY LOWER(TRIM(sekolah))
  `;

  const teacherBreakdownSql = `
    SELECT
      TRIM(sekolah) as sekolah,
      COALESCE(CAST(user_id AS TEXT), LOWER(TRIM(user_nama))) as teacher_key,
      MAX(user_id) as user_id,
      MAX(user_nama) as user_nama,
      COUNT(*) as gen_count,
      SUM(CASE WHEN feature_type = 'ANALISIS_CP' THEN 1 ELSE 0 END) as total_cp,
      SUM(CASE WHEN feature_type = 'RPP' THEN 1 ELSE 0 END) as total_rpp,
      SUM(CASE WHEN feature_type = 'ASESMEN' THEN 1 ELSE 0 END) as total_asesmen,
      SUM(CASE WHEN feature_type IN ('PROGRAM_SEKOLAH', 'PROGRAM_SEKOLAH_SECTION') THEN 1 ELSE 0 END) as total_program,
      SUM(CASE WHEN feature_type = 'SLIDE' THEN 1 ELSE 0 END) as total_slide,
      SUM(CASE WHEN feature_type = 'TTS' THEN 1 ELSE 0 END) as total_tts,
      SUM(CASE WHEN feature_type NOT IN ('ANALISIS_CP', 'RPP', 'ASESMEN', 'PROGRAM_SEKOLAH', 'PROGRAM_SEKOLAH_SECTION', 'SLIDE', 'TTS') THEN 1 ELSE 0 END) as total_other,
      MAX(created_at) as last_used_at
    FROM ai_generation_logs
    WHERE ${rangePredicate}${sectionDedupePredicate}
    GROUP BY LOWER(TRIM(sekolah)), COALESCE(CAST(user_id AS TEXT), LOWER(TRIM(user_nama)))
    ORDER BY LOWER(TRIM(sekolah)), gen_count DESC, last_used_at DESC
  `;

  const registeredTeachersSql = `
    SELECT
      LOWER(TRIM(sekolah)) as school_key,
      COUNT(*) as registered_count
    FROM users
    WHERE (is_active = 1 OR is_active IS NULL)
      AND (is_approved = 1 OR is_approved IS NULL)
      AND COALESCE(TRIM(sekolah), '') != ''
    GROUP BY LOWER(TRIM(sekolah))
  `;

  const runStats = async () => {
    try {
      const stmt = db.prepare(buildStatsSql(true));
      return rangeBind.length ? await stmt.bind(...rangeBind).all() : await stmt.all();
    } catch (err: any) {
      if (String(err?.message || err).includes('classification_quality')) {
        const stmt = db.prepare(buildStatsSql(false));
        return rangeBind.length ? await stmt.bind(...rangeBind).all() : await stmt.all();
      }
      throw err;
    }
  };

  const [schoolsRes, monthsRes, statsRes, teachersRes, registeredRes] = await Promise.all([
    db.prepare('SELECT id, nama, npsn, tipe, is_sekretariat, is_sekolah_penggerak FROM sekolah ORDER BY nama ASC').all(),
    db.prepare("SELECT DISTINCT strftime('%Y-%m', created_at, '+7 hours') as month FROM ai_generation_logs ORDER BY month DESC").all(),
    runStats(),
    (rangeBind.length ? db.prepare(teacherBreakdownSql).bind(...rangeBind).all() : db.prepare(teacherBreakdownSql).all()),
    db.prepare(registeredTeachersSql).all().catch(() => ({ results: [] })),
  ]);

  const allSchools = schoolsRes.results || [];
  const availableMonths: string[] = (monthsRes.results || []).map((r: any) => r.month).filter(Boolean);
  if (!availableMonths.includes(currentMonthStr)) {
    availableMonths.unshift(currentMonthStr);
  }

  const normKey = (name: any) => String(name || '').trim().toLowerCase();

  const statsMap = new Map<string, any>();
  (statsRes.results || []).forEach((row: any) => {
    const k = normKey(row.sekolah);
    if (k) statsMap.set(k, row);
  });

  const registeredCountMap = new Map<string, number>();
  (registeredRes.results || []).forEach((row: any) => {
    const k = normKey(row.school_key);
    if (k) registeredCountMap.set(k, Number(row.registered_count) || 0);
  });

  const topTeacherMap = new Map<string, { nama: string; count: number }>();
  const teachersBySchoolMap = new Map<string, SchoolTeacherUsage[]>();
  const distinctActiveTeacherKeys = new Set<string>();

  (teachersRes.results || []).forEach((row: any) => {
    const k = normKey(row.sekolah);
    if (!k) return;
    const teacherKey = String(row.teacher_key || row.user_nama || '').trim().toLowerCase();
    if (teacherKey) distinctActiveTeacherKeys.add(teacherKey);
    const count = Number(row.gen_count) || 0;
    if (!topTeacherMap.has(k)) {
      topTeacherMap.set(k, { nama: row.user_nama, count });
    }
    const list = teachersBySchoolMap.get(k) || [];
    list.push({
      user_id: row.user_id != null ? Number(row.user_id) : null,
      nama: String(row.user_nama || 'Guru'),
      total_all: count,
      total_cp: Number(row.total_cp) || 0,
      total_rpp: Number(row.total_rpp) || 0,
      total_asesmen: Number(row.total_asesmen) || 0,
      total_program: Number(row.total_program) || 0,
      total_slide: Number(row.total_slide) || 0,
      total_tts: Number(row.total_tts) || 0,
      total_other: Number(row.total_other) || 0,
      last_used_at: row.last_used_at ? String(row.last_used_at) : null,
    });
    teachersBySchoolMap.set(k, list);
  });

  const buildSchoolEntry = (
    base: { id: number; nama: string; npsn: string; tipe: string; is_sekretariat: boolean; is_sekolah_penggerak: boolean },
    k: string,
    stats: any
  ) => {
    const teachers = teachersBySchoolMap.get(k) || [];
    const activeTeachersCount = teachers.length;
    const registeredTeachersCount = registeredCountMap.get(k) || 0;
    const denom = registeredTeachersCount > 0 ? Math.max(registeredTeachersCount, activeTeachersCount) : 0;
    const participationPct = denom > 0 ? Math.min(100, Math.round((activeTeachersCount / denom) * 100)) : null;

    return {
      ...base,
      total_all: Number(stats.total_all) || 0,
      total_cp: Number(stats.total_cp) || 0,
      total_rpp: Number(stats.total_rpp) || 0,
      total_asesmen: Number(stats.total_asesmen) || 0,
      total_program: Number(stats.total_program) || 0,
      total_slide: Number(stats.total_slide) || 0,
      total_tts: Number(stats.total_tts) || 0,
      total_other: Number(stats.total_other) || 0,
      total_legacy_uncertain: Number(stats.total_legacy_uncertain) || 0,
      active_teachers_count: activeTeachersCount,
      registered_teachers_count: registeredTeachersCount,
      participation_pct: participationPct,
      top_teacher: topTeacherMap.get(k) || null,
      teachers,
    };
  };

  const emptyStats = {
    total_all: 0, total_cp: 0, total_rpp: 0, total_asesmen: 0,
    total_program: 0, total_slide: 0, total_tts: 0, total_other: 0, total_legacy_uncertain: 0
  };

  const matchedKeys = new Set<string>();
  const schoolLeaderboard = allSchools.map((sch: any) => {
    const k = normKey(sch.nama);
    matchedKeys.add(k);
    const stats = statsMap.get(k) || emptyStats;
    return buildSchoolEntry({
      id: sch.id,
      nama: sch.nama,
      npsn: sch.npsn,
      tipe: sch.tipe,
      is_sekretariat: sch.is_sekretariat === 1,
      is_sekolah_penggerak: sch.is_sekolah_penggerak === 1,
    }, k, stats);
  });

  (statsRes.results || []).forEach((row: any) => {
    const k = normKey(row.sekolah);
    if (k && !matchedKeys.has(k)) {
      matchedKeys.add(k);
      schoolLeaderboard.push(buildSchoolEntry({
        id: 0,
        nama: row.sekolah,
        npsn: '-',
        tipe: 'negeri',
        is_sekretariat: false,
        is_sekolah_penggerak: false,
      }, k, row));
    }
  });

  schoolLeaderboard.sort((a, b) => {
    if (b.total_all !== a.total_all) return b.total_all - a.total_all;
    if (b.active_teachers_count !== a.active_teachers_count) return b.active_teachers_count - a.active_teachers_count;
    return a.nama.localeCompare(b.nama);
  });

  schoolLeaderboard.forEach((s, idx) => {
    (s as any).rank = idx + 1;
  });

  const totalGenerations = schoolLeaderboard.reduce((sum, s) => sum + s.total_all, 0);
  const totalCp = schoolLeaderboard.reduce((sum, s) => sum + s.total_cp, 0);
  const totalRpp = schoolLeaderboard.reduce((sum, s) => sum + s.total_rpp, 0);
  const totalAsesmen = schoolLeaderboard.reduce((sum, s) => sum + s.total_asesmen, 0);
  const totalProgram = schoolLeaderboard.reduce((sum, s) => sum + s.total_program, 0);
  const totalSlide = schoolLeaderboard.reduce((sum, s) => sum + s.total_slide, 0);
  const totalTts = schoolLeaderboard.reduce((sum, s) => sum + s.total_tts, 0);
  const totalOther = schoolLeaderboard.reduce((sum, s) => sum + s.total_other, 0);
  const totalLegacyUncertain = schoolLeaderboard.reduce((sum, s) => sum + s.total_legacy_uncertain, 0);
  const activeSchoolsCount = schoolLeaderboard.filter(s => s.total_all > 0).length;
  const totalRegisteredTeachers = schoolLeaderboard.reduce((sum, s) => sum + s.registered_teachers_count, 0);

  return {
    invalidMonth: false as const,
    data: {
      selected_month: requestedMonth,
      available_months: availableMonths,
      summary: {
        total_generations: totalGenerations,
        total_cp: totalCp,
        total_rpp: totalRpp,
        total_asesmen: totalAsesmen,
        total_program: totalProgram,
        total_slide: totalSlide,
        total_tts: totalTts,
        total_other: totalOther,
        total_legacy_uncertain: totalLegacyUncertain,
        active_schools_count: activeSchoolsCount,
        total_schools_count: schoolLeaderboard.length,
        active_teachers_count: distinctActiveTeacherKeys.size,
        total_registered_teachers_count: totalRegisteredTeachers,
        top_school: schoolLeaderboard[0] || null
      },
      leaderboard: schoolLeaderboard
    }
  };
}
