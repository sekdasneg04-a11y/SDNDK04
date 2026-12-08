export interface ScheduleSlotInput {
  id?: number;
  teacherId: number;
  classId: number;
  subjectId: number;
  academicYearId: number;
  semester: string;
  dayOfWeek?: string | null;
  startPeriod?: number | null;
  endPeriod?: number | null;
  startTime?: string | null;
  endTime?: string | null;
  teacherName?: string;
  className?: string;
  subjectName?: string;
}

function toMinutes(hhmm: string | null | undefined): number | null {
  if (!hhmm) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function doScheduleWindowsOverlap(a: ScheduleSlotInput, b: ScheduleSlotInput): boolean {
  if (a.academicYearId !== b.academicYearId) return false;
  if (a.semester.toLowerCase() !== b.semester.toLowerCase()) return false;
  const dayA = (a.dayOfWeek || '').trim().toLowerCase();
  const dayB = (b.dayOfWeek || '').trim().toLowerCase();
  if (!dayA || !dayB || dayA !== dayB) return false;

  const aStartM = toMinutes(a.startTime);
  const aEndM = toMinutes(a.endTime);
  const bStartM = toMinutes(b.startTime);
  const bEndM = toMinutes(b.endTime);

  if (aStartM !== null && aEndM !== null && bStartM !== null && bEndM !== null) {
    if (aStartM < bEndM && bStartM < aEndM) return true;
    return false;
  }

  if (
    typeof a.startPeriod === 'number' &&
    typeof b.startPeriod === 'number' &&
    Number.isFinite(a.startPeriod) &&
    Number.isFinite(b.startPeriod)
  ) {
    const aEndP = typeof a.endPeriod === 'number' && a.endPeriod >= a.startPeriod ? a.endPeriod : a.startPeriod;
    const bEndP = typeof b.endPeriod === 'number' && b.endPeriod >= b.startPeriod ? b.endPeriod : b.startPeriod;
    return a.startPeriod <= bEndP && b.startPeriod <= aEndP;
  }

  return false;
}

export interface ScheduleConflictItem {
  type: 'teacher_conflict' | 'class_conflict';
  existingId?: number;
  message: string;
}

export function findScheduleConflicts(
  candidate: ScheduleSlotInput,
  existingList: ScheduleSlotInput[],
): ScheduleConflictItem[] {
  const conflicts: ScheduleConflictItem[] = [];
  for (const existing of existingList) {
    if (candidate.id && existing.id && candidate.id === existing.id) continue;
    if (!doScheduleWindowsOverlap(candidate, existing)) continue;

    if (candidate.teacherId === existing.teacherId && candidate.classId !== existing.classId) {
      conflicts.push({
        type: 'teacher_conflict',
        existingId: existing.id,
        message: `Bentrok jadwal guru pada hari ${candidate.dayOfWeek} dengan kelas ${existing.className || existing.classId} (${existing.subjectName || 'Mapel lain'}).`,
      });
    } else if (candidate.classId === existing.classId && candidate.teacherId !== existing.teacherId) {
      conflicts.push({
        type: 'class_conflict',
        existingId: existing.id,
        message: `Bentrok jadwal kelas pada hari ${candidate.dayOfWeek} — jam tersebut sudah diisi oleh ${existing.teacherName || 'guru lain'} (${existing.subjectName || 'Mapel'}).`,
      });
    }
  }
  return conflicts;
}

export function resolveSessionStudentIds(params: {
  savedSnapshotIds: number[] | null | undefined;
  activeClassStudentIds: number[];
  recordedStudentIds: number[];
}): number[] {
  const ordered: number[] = [];
  const seen = new Set<number>();
  const addId = (id: number) => {
    if (Number.isFinite(id) && !seen.has(id)) {
      seen.add(id);
      ordered.push(id);
    }
  };

  if (Array.isArray(params.savedSnapshotIds) && params.savedSnapshotIds.length > 0) {
    for (const id of params.savedSnapshotIds) addId(id);
    for (const id of params.recordedStudentIds) addId(id);
    return ordered;
  }

  for (const id of params.activeClassStudentIds) addId(id);
  for (const id of params.recordedStudentIds) addId(id);
  return ordered;
}
