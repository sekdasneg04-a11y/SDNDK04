import { integer, jsonb, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  username: text('username').notNull(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull(),
  passwordHash: text('password_hash'),
  nip: text('nip'),
  position: text('position'),
  roleId: integer('role_id').notNull().default(3),
  roleCode: text('role_code').notNull().default('guru'),
  roleName: text('role_name').notNull().default('Guru'),
  assignedClassIds: jsonb('assigned_class_ids').$type<number[]>().notNull().default([]),
  assignedSubjectIds: jsonb('assigned_subject_ids').$type<number[]>().notNull().default([]),
  teacherStaffId: integer('teacher_staff_id'),
  avatarPath: text('avatar_path'),
  permissions: jsonb('permissions').$type<string[]>().notNull().default([]),
  isActive: integer('is_active').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const schoolSettings = pgTable('school_settings', {
  settingKey: text('setting_key').primaryKey(),
  settingValue: text('setting_value').notNull().default(''),
  updatedAt: text('updated_at').notNull(),
});

export const academicYears = pgTable('academic_years', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  activeSemester: text('active_semester').notNull().default('Ganjil'),
  isActive: integer('is_active').notNull().default(0),
  startDate: text('start_date'),
  endDate: text('end_date'),
  updatedAt: text('updated_at').notNull(),
});

export const classes = pgTable('classes', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  gradeLevel: integer('grade_level').notNull(),
  academicYearId: integer('academic_year_id').notNull(),
  academicYearName: text('academic_year_name').notNull(),
  homeroomTeacher: text('homeroom_teacher'),
  homeroomNip: text('homeroom_nip'),
  isActive: integer('is_active').notNull().default(1),
  isArchived: integer('is_archived').notNull().default(0),
  updatedAt: text('updated_at').notNull(),
});

export const subjects = pgTable('subjects', {
  id: serial('id').primaryKey(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  category: text('category').notNull().default('Wajib'),
  isActive: integer('is_active').notNull().default(1),
  updatedAt: text('updated_at').notNull(),
});

export const teachersStaff = pgTable('teachers_staff', {
  id: serial('id').primaryKey(),
  fullName: text('full_name').notNull(),
  nip: text('nip'),
  nuptk: text('nuptk'),
  nrk: text('nrk'),
  category: text('category').notNull(),
  position: text('position'),
  employmentStatus: text('employment_status'),
  subjectIds: jsonb('subject_ids').$type<number[]>().notNull().default([]),
  assignedClassIds: jsonb('assigned_class_ids').$type<number[]>().notNull().default([]),
  notes: text('notes'),
  email: text('email'),
  phone: text('phone'),
  userId: integer('user_id'),
  isActive: integer('is_active').notNull().default(1),
  createdAt: text('created_at'),
  updatedAt: text('updated_at').notNull(),
});

export const teacherSubjectAssignments = pgTable('teacher_subject_assignments', {
  id: serial('id').primaryKey(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const students = pgTable('students', {
  id: serial('id').primaryKey(),
  nis: text('nis').notNull(),
  nisn: text('nisn'),
  fullName: text('full_name').notNull(),
  gender: text('gender').notNull().default('L'),
  classId: integer('class_id'),
  className: text('class_name'),
  academicYearId: integer('academic_year_id').notNull(),
  birthPlace: text('birth_place'),
  birthDate: text('birth_date'),
  parentName: text('parent_name'),
  fatherName: text('father_name'),
  motherName: text('mother_name'),
  guardianName: text('guardian_name'),
  parentPhone: text('parent_phone'),
  address: text('address'),
  status: text('status').notNull().default('aktif'),
  updatedAt: text('updated_at').notNull(),
});

export const dailyAttendanceSessions = pgTable('daily_attendance_sessions', {
  id: text('id').primaryKey(),
  classId: integer('class_id').notNull(),
  academicYearId: integer('academic_year_id').notNull(),
  semester: text('semester').notNull(),
  sessionDate: text('session_date').notNull(),
  isHoliday: integer('is_holiday').notNull().default(0),
  holidayNote: text('holiday_note'),
  recordsMap: jsonb('records_map').$type<Record<string, 'H' | 'S' | 'I' | 'A'>>().notNull().default({}),
  updatedAt: text('updated_at').notNull(),
});

export interface SubjectAttendanceDateColumn {
  id: string;
  date: string;
  label: string;
  topic?: string;
}

export interface SubjectAttendancePaperConfig {
  paperSize: 'A4' | 'F4' | 'Custom';
  customWidthMm: number;
  customHeightMm: number;
  orientation: 'portrait' | 'landscape' | 'auto';
  marginTopMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  scalePercent: number;
  fontFamily: 'times' | 'sans';
}

export const subjectAttendanceDocs = pgTable('subject_attendance_docs', {
  id: serial('id').primaryKey(),
  ownerUid: text('owner_uid').notNull(),
  teacherId: integer('teacher_id'),
  teacherName: text('teacher_name').notNull(),
  teacherNip: text('teacher_nip'),
  subjectId: integer('subject_id'),
  subjectCode: text('subject_code'),
  subjectName: text('subject_name').notNull(),
  classId: integer('class_id').notNull(),
  className: text('class_name').notNull(),
  academicYearId: integer('academic_year_id').notNull(),
  academicYearName: text('academic_year_name').notNull(),
  semester: text('semester').notNull().default('Ganjil'),
  month: integer('month').notNull(),
  year: integer('year').notNull(),
  title: text('title').notNull(),
  dateMode: text('date_mode').notNull().default('auto'),
  datesConfig: jsonb('dates_config').$type<SubjectAttendanceDateColumn[]>().notNull().default([]),
  attendanceRecords: jsonb('attendance_records')
    .$type<Record<string, Record<string, 'H' | 'S' | 'I' | 'A'>>>()
    .notNull()
    .default({}),
  paperConfig: jsonb('paper_config').$type<SubjectAttendancePaperConfig>().notNull().default({
    paperSize: 'F4',
    customWidthMm: 215,
    customHeightMm: 330,
    orientation: 'auto',
    marginTopMm: 10,
    marginBottomMm: 10,
    marginLeftMm: 10,
    marginRightMm: 10,
    scalePercent: 100,
    fontFamily: 'times',
  }),
  notes: text('notes'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const subjectTeacherMeetings = pgTable('subject_teacher_meetings', {
  id: serial('id').primaryKey(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const subjectStudentSessions = pgTable('subject_student_sessions', {
  id: text('id').primaryKey(),
  numericId: integer('numeric_id').notNull(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const customTemplates = pgTable('custom_templates', {
  id: serial('id').primaryKey(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const customSheets = pgTable('custom_sheets', {
  id: serial('id').primaryKey(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const holidays = pgTable('holidays', {
  id: serial('id').primaryKey(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const archives = pgTable('archives', {
  id: serial('id').primaryKey(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const incomingLetters = pgTable('incoming_letters', {
  id: serial('id').primaryKey(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const outgoingLetters = pgTable('outgoing_letters', {
  id: serial('id').primaryKey(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const letterTemplates = pgTable('letter_templates', {
  id: serial('id').primaryKey(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const letterheads = pgTable('letterheads', {
  id: serial('id').primaryKey(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const legerSheets = pgTable('leger_sheets', {
  id: serial('id').primaryKey(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const signatureSettings = pgTable('signature_settings', {
  docScope: text('doc_scope').primaryKey(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const printTemplates = pgTable('print_templates', {
  id: text('id').primaryKey(),
  scopeKey: text('scope_key').notNull(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const rolesPermissions = pgTable('roles_permissions', {
  roleId: serial('role_id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  permissionCodes: jsonb('permission_codes').$type<string[]>().notNull().default([]),
  updatedAt: text('updated_at').notNull(),
});

export const activityLogs = pgTable('activity_logs', {
  id: serial('id').primaryKey(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const backups = pgTable('backups', {
  id: serial('id').primaryKey(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const privateDraftFolders = pgTable('private_draft_folders', {
  id: serial('id').primaryKey(),
  ownerUid: text('owner_uid').notNull(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const privateDraftFiles = pgTable('private_draft_files', {
  id: serial('id').primaryKey(),
  ownerUid: text('owner_uid').notNull(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  shares: jsonb('shares').$type<Array<Record<string, unknown>>>().notNull().default([]),
  updatedAt: text('updated_at').notNull(),
});
