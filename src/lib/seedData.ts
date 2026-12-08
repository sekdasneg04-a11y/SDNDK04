import type {
  AcademicYear,
  AuthUser,
  CustomAttendanceTemplate,
  Letterhead,
  LetterTemplate,
  SchoolClass,
  SchoolHoliday,
  SchoolSettings,
  SubjectItem,
  TeacherStaff,
  TeacherSubjectAssignment,
} from '../types';
import {
  createDefaultPrintTemplate,
  type PrintTemplateConfig,
} from '../utils/printLayoutLogic';
import {
  createDefaultSignatureConfig,
  type SignatureConfig,
} from '../utils/signatureLogic';
import {
  getJakartaDayName,
  getNowJakartaISO,
  type SubjectTeacherMeetingRecord,
} from '../utils/subjectTeacherLogic';

export const DEFAULT_SCHOOL_SETTINGS: SchoolSettings = {
  school_name: 'SD NEGERI DURI KOSAMBI 04 PAGI',
  npsn: '20202080',
  jenjang: 'SD',
  status_sekolah: 'Negeri',
  kop_line1: 'PEMERINTAH PROVINSI DAERAH KHUSUS IBUKOTA JAKARTA',
  kop_line2: 'DINAS PENDIDIKAN',
  kop_line3: 'SD NEGERI DURI KOSAMBI 04 PG',
  kop_address_line1: 'Jalan Raya Duri Kosambi No.34 Rt. 010/02 Kel. Duri Kosambi',
  kop_address_line2: 'Kec. Cengkareng Jakarta Barat 11750',
  address: 'Jalan Raya Duri Kosambi No.34 Rt. 010/02 Kel. Duri Kosambi, Kec. Cengkareng, Jakarta Barat 11750',
  phone: '(021) 38764245',
  email: 'sekdasneg04@gmail.com',
  city_name: 'Jakarta',
  logo_path: '/assets/logo-jaya-raya.jpg',
  kop_logo_path: '/assets/logo-jaya-raya.jpg',
  kop_custom_image_path: '',
  kop_mode: 'template',
  kop_show_npsn: '0',
  kop_show_school_logo_right: '0',
  signature_image_path: '',
  stamp_image_path: '',
  signer_name: 'SUKAESIH, S.Pd',
  signer_nip: '197504081998032003',
  signer_nrk: '124940',
  signer_title: 'Kepala SD Negeri Duri Kosambi 04 Pg',
  letter_number_pattern: '[NOMOR]/[KODE]/[BULAN]/[TAHUN]',
  letter_default_code: 'SDDK04',
  letter_reset_period: 'yearly',
  timezone: 'Asia/Jakarta',
  date_format: 'DD MMMM YYYY',
  google_login_enabled: '1',
  google_allowed_domains: '',
  google_allowed_emails: '',
};

export interface StudentRecord {
  id: number;
  nis: string;
  nisn: string | null;
  full_name: string;
  gender: 'L' | 'P';
  class_id: number | null;
  class_name?: string | null;
  academic_year_id: number;
  birth_place: string | null;
  birth_date: string | null;
  parent_name: string | null;
  father_name?: string | null;
  mother_name?: string | null;
  guardian_name?: string | null;
  parent_phone: string | null;
  address: string | null;
  status: string;
  updatedAt: string;
}

export interface DailyAttendanceSession {
  id: string; // `${classId}_${academicYearId}_${semester}_${sessionDate}`
  classId: number;
  academicYearId: number;
  semester: 'Ganjil' | 'Genap';
  sessionDate: string;
  isHoliday: number;
  holidayNote: string | null;
  recordsMap: Record<string, 'H' | 'S' | 'I' | 'A'>;
  updatedAt: string;
}

export interface SubjectStudentSession {
  id: string; // `${subjectId}_${classId}_${academicYearId}_${semester}_${sessionDate}_${teachingHour}`
  numericId: number;
  subjectId: number;
  classId: number;
  academicYearId: number;
  semester: 'Ganjil' | 'Genap';
  sessionDate: string;
  teachingHour: string;
  teacherId: number | null;
  topic: string | null;
  notes: string | null;
  recordsMap: Record<string, 'H' | 'S' | 'I' | 'A'>;
  updatedAt: string;
}

export interface ArchiveRecord {
  id: number;
  title: string;
  category: string;
  archive_number: string | null;
  document_date: string;
  description: string | null;
  file_name: string | null;
  mime_type: string | null;
  file_size: number;
  file_data_url?: string | null;
  created_by_name: string;
  created_at: string;
  updatedAt: string;
}

export interface IncomingLetterRecord {
  id: number;
  agenda_number: string;
  letter_number: string;
  letter_date: string;
  received_date: string;
  sender_name: string;
  subject: string;
  category: string;
  disposition: string | null;
  status: string;
  notes: string | null;
  file_name: string | null;
  file_data_url?: string | null;
  created_by_name: string;
  created_at: string;
  updatedAt: string;
  history?: Array<{ timestamp: string; actor: string; note: string }>;
}

export interface OutgoingLetterRecord {
  id: number;
  letter_type: string;
  template_id: number | null;
  letterhead_id?: number | null;
  layout_style: 'centered_title' | 'official_memo';
  paper_size?: 'A4' | 'F4' | 'Legal' | 'Custom';
  kop_first_page_only?: number;
  page_config?: Record<string, unknown> | null;
  signers?: unknown[] | null;
  sp_meta?: Record<string, unknown> | null;
  letter_number: string | null;
  numbering_mode: 'auto' | 'manual';
  letter_code: string;
  nature: string | null;
  attachment_text: string | null;
  subject: string;
  letter_date: string;
  recipient_name: string | null;
  recipient_address: string | null;
  opening_salutation: string | null;
  body_html: string;
  table_data?: Record<string, unknown> | null;
  closing_text: string | null;
  signer_name: string;
  signer_title: string;
  signer_nip: string | null;
  cc_list: string | null;
  include_digital_signature: number;
  include_stamp: number;
  status: string;
  requires_approval: number;
  created_by_name: string;
  created_at: string;
  updatedAt: string;
  revisions?: Array<{ timestamp: string; actor: string; summary: string }>;
}

export interface CustomSheetRecord {
  id: number;
  template_id: number | null;
  title: string;
  activity_type: string;
  activity_date: string;
  location: string | null;
  subject_name: string | null;
  examiner_name: string | null;
  academic_year_id: number | null;
  semester: string;
  class_ids: number[];
  columns: CustomAttendanceTemplate['columns'];
  rows: Array<Record<string, string>>;
  entry_mode?: 'auto' | 'manual';
  use_letterhead?: number;
  letterhead_id?: number | null;
  paper_size?: 'F4' | 'A4';
  orientation?: 'landscape' | 'portrait';
  start_time?: string | null;
  end_time?: string | null;
  show_signature_column?: number;
  notes: string | null;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  updatedAt: string;
}

export interface LegerSheetRecord {
  id: number;
  academic_year_id: number;
  semester: 'Ganjil' | 'Genap';
  class_id: number;
  homeroom_teacher: string;
  homeroom_nip: string;
  document_year: string;
  subjects_config: Array<{ key: string; code: string; label: string }>;
  ekskul_name: string;
  status: string;
  notes: string;
  entries: Record<
    string,
    {
      scores: Record<string, number | null>;
      sick_count: number;
      permit_count: number;
      alpha_count: number;
      attendance_override: boolean;
      extracurricular_name: string;
      extracurricular_predicate: string;
      notes: string;
    }
  >;
  updatedAt: string;
}

export interface ActivityLogRecord {
  id: number;
  user_id: number | null;
  user_name: string;
  role_name: string;
  action: string;
  module: string;
  entity_type?: string | null;
  entity_id?: number | string | null;
  details?: string | null;
  created_at: string;
  updatedAt: string;
}

export interface BackupMetadataRecord {
  id: number;
  file_name: string;
  file_size: number;
  checksum_sha256: string;
  backup_type: string;
  notes: string | null;
  created_by_name: string;
  created_at: string;
  updatedAt: string;
}

export interface AppDatabaseState {
  settings: SchoolSettings;
  academicYears: (AcademicYear & { updatedAt: string })[];
  classes: (SchoolClass & { updatedAt: string })[];
  teachers: (TeacherStaff & { updatedAt: string })[];
  subjects: (SubjectItem & { updatedAt: string })[];
  assignments: (TeacherSubjectAssignment & { updatedAt: string })[];
  students: StudentRecord[];
  dailyAttendance: DailyAttendanceSession[];
  subjectTeacherMeetings: SubjectTeacherMeetingRecord[];
  subjectStudentSessions: SubjectStudentSession[];
  customTemplates: (CustomAttendanceTemplate & { updatedAt: string })[];
  customSheets: CustomSheetRecord[];
  holidays: (SchoolHoliday & { updatedAt: string })[];
  archives: ArchiveRecord[];
  incomingLetters: IncomingLetterRecord[];
  outgoingLetters: OutgoingLetterRecord[];
  letterTemplates: (LetterTemplate & { updatedAt: string })[];
  letterheads: (Letterhead & { updatedAt: string })[];
  legerSheets: LegerSheetRecord[];
  signatureSettings: Record<'daily_student' | 'subject_teacher', SignatureConfig>;
  printTemplates: PrintTemplateConfig[];
  users: Array<AuthUser & { is_active: number; updatedAt: string }>;
  activityLogs: ActivityLogRecord[];
  backups: BackupMetadataRecord[];
  privateDraftFolders: Array<{ id: number; ownerUid: string; owner_user_id: number; parent_id: number | null; name: string; title: string; category: string; color: string; created_at: string; updatedAt: string }>;
  privateDraftFiles: Array<{ id: number; ownerUid: string; owner_user_id: number; owner_name: string; folder_id: number | null; title: string; category: string; item_type: 'file' | 'note'; file_name: string | null; mime_type: string | null; file_size: number; notes: string | null; note_content: string | null; file_data_url?: string | null; created_at: string; updatedAt: string }>;
}

export const ALL_PERMISSIONS = [
  'dashboard.view',
  'archives.view', 'archives.manage', 'archives.delete',
  'incoming.view', 'incoming.manage', 'incoming.delete',
  'outgoing.view', 'outgoing.create', 'outgoing.approve', 'outgoing.delete',
  'letterheads.manage',
  'students.view', 'students.manage', 'students.delete',
  'teachers.view', 'teachers.manage',
  'attendance.view', 'attendance.manage',
  'attendance.subject.view', 'attendance.subject.manage',
  'attendance.custom.view', 'attendance.custom.manage',
  'holidays.view', 'holidays.manage',
  'users.manage', 'backups.manage', 'logs.view',
  'settings.manage', 'settings.npsn',
  'leger.view', 'leger.manage',
  'private_drafts.manage',
];

export function createInitialSeedState(): AppDatabaseState {
  const now = getNowJakartaISO();

  const academicYears: (AcademicYear & { updatedAt: string })[] = [
    {
      id: 1,
      name: '2026/2027',
      active_semester: 'Ganjil',
      is_active: 1,
      start_date: '2026-07-13',
      end_date: '2027-06-18',
      updatedAt: now,
    },
    {
      id: 2,
      name: '2025/2026',
      active_semester: 'Genap',
      is_active: 0,
      start_date: '2025-07-14',
      end_date: '2026-06-19',
      updatedAt: now,
    },
  ];

  const classes: (SchoolClass & { updatedAt: string })[] = [];
  const sections = ['A', 'B', 'C', 'D'];
  let clsId = 1;
  for (let grade = 1; grade <= 6; grade++) {
    for (const sec of sections) {
      const name = `${grade}${sec}`;
      classes.push({
        id: clsId++,
        name,
        grade_level: grade,
        academic_year_id: 1,
        academic_year_name: '2026/2027',
        homeroom_teacher:
          name === '6D'
            ? 'Rina Kurniawati, S.Pd'
            : name === '1A'
              ? 'Dewi Sartika, S.Pd'
              : `Wali Kelas ${name}`,
        homeroom_nip: name === '6D' ? '198403122014082002' : '',
        is_active: 1,
        is_archived: 0,
        updatedAt: now,
      });
    }
  }

  const subjects: (SubjectItem & { updatedAt: string })[] = [
    { id: 1, code: 'PAI', name: 'Pendidikan Agama Islam', category: 'Wajib', is_active: 1, updatedAt: now },
    { id: 2, code: 'PJOK', name: 'Pendidikan Jasmani, Olahraga, dan Kesehatan', category: 'Wajib', is_active: 1, updatedAt: now },
    { id: 3, code: 'BIND', name: 'Bahasa Indonesia', category: 'Wajib', is_active: 1, updatedAt: now },
    { id: 4, code: 'MTK', name: 'Matematika', category: 'Wajib', is_active: 1, updatedAt: now },
    { id: 5, code: 'IPAS', name: 'Ilmu Pengetahuan Alam dan Sosial', category: 'Wajib', is_active: 1, updatedAt: now },
    { id: 6, code: 'PPKN', name: 'Pendidikan Pancasila', category: 'Wajib', is_active: 1, updatedAt: now },
    { id: 7, code: 'SBDP', name: 'Seni dan Budaya', category: 'Wajib', is_active: 1, updatedAt: now },
    { id: 8, code: 'BING', name: 'Bahasa Inggris', category: 'Pilihan / Muatan', is_active: 1, updatedAt: now },
  ];

  const allClassIds = classes.map((c) => c.id);

  const teachers: (TeacherStaff & { updatedAt: string })[] = [
    {
      id: 1,
      full_name: 'SUKAESIH, S.Pd',
      nip: '197504081998032003',
      nuptk: '1740753655300012',
      nrk: '124940',
      category: 'kepala_sekolah',
      position: 'Kepala Sekolah',
      employment_status: 'PNS',
      subject_ids: [],
      assigned_class_ids: [],
      notes: 'Kepala SD Negeri Duri Kosambi 04 Pagi',
      email: 'kepsek.sddk04@gmail.com',
      phone: '081210000001',
      user_id: null,
      is_active: 1,
      created_at: now,
      updatedAt: now,
    },
    {
      id: 2,
      full_name: 'Ahmad Fauzi, S.Pd.I',
      nip: '198705122019031004',
      nuptk: '4844765666130102',
      nrk: '204112',
      category: 'guru_mapel',
      position: 'Guru Mata Pelajaran PAI',
      employment_status: 'PNS',
      subject_ids: [1],
      assigned_class_ids: allClassIds.slice(0, 12),
      notes: 'Mengampu PAI kelas 1 sampai 3',
      email: 'ahmad.fauzi@sddk04.sch.id',
      phone: '081210000002',
      user_id: null,
      is_active: 1,
      created_at: now,
      updatedAt: now,
    },
    {
      id: 3,
      full_name: 'Budi Santoso, S.Pd',
      nip: '198908172022211005',
      nuptk: '6149767668130213',
      nrk: null,
      category: 'guru_mapel',
      position: 'Guru Mata Pelajaran PJOK',
      employment_status: 'PPPK',
      subject_ids: [2],
      assigned_class_ids: allClassIds,
      notes: 'Mengampu PJOK seluruh rombongan belajar kelas 1-6',
      email: 'budi.santoso@sddk04.sch.id',
      phone: '081210000003',
      user_id: null,
      is_active: 1,
      created_at: now,
      updatedAt: now,
    },
    {
      id: 4,
      full_name: 'Rina Kurniawati, S.Pd',
      nip: '198403122014082002',
      nuptk: '5644762663300088',
      nrk: '185021',
      category: 'guru_kelas',
      position: 'Wali Kelas 6D',
      employment_status: 'PNS',
      subject_ids: [3, 4, 5, 6],
      assigned_class_ids: [24],
      notes: 'Wali Kelas VI D',
      email: 'rina.k@sddk04.sch.id',
      phone: '081210000004',
      user_id: null,
      is_active: 1,
      created_at: now,
      updatedAt: now,
    },
    {
      id: 5,
      full_name: 'Dewi Sartika, S.Pd',
      nip: '199102142020122007',
      nuptk: '7546769670230091',
      nrk: null,
      category: 'guru_kelas',
      position: 'Wali Kelas 1A',
      employment_status: 'PNS',
      subject_ids: [3, 4, 6, 7],
      assigned_class_ids: [1],
      notes: 'Wali Kelas 1A',
      email: 'dewi.s@sddk04.sch.id',
      phone: '081210000005',
      user_id: null,
      is_active: 1,
      created_at: now,
      updatedAt: now,
    },
  ];

  const sampleStudents: StudentRecord[] = [
    { id: 1, nis: '4601', nisn: '0145123401', full_name: 'ABID AQILA PRANAJA', gender: 'L', class_id: 24, class_name: '6D', academic_year_id: 1, birth_place: 'Jakarta', birth_date: '2014-05-12', parent_name: 'Hendro Pranaja', parent_phone: '081234560001', address: 'Jl. Duri Kosambi No. 12', status: 'aktif', updatedAt: now },
    { id: 2, nis: '4604', nisn: '0145123402', full_name: 'ADELIA ANDINI', gender: 'P', class_id: 24, class_name: '6D', academic_year_id: 1, birth_place: 'Jakarta', birth_date: '2014-08-21', parent_name: 'Suryadi', parent_phone: '081234560002', address: 'Jl. Raya Kosambi RT 04/02', status: 'aktif', updatedAt: now },
    { id: 3, nis: '4609', nisn: '0145123403', full_name: 'AKHMAD NAUFAL ALHAFIZ', gender: 'L', class_id: 24, class_name: '6D', academic_year_id: 1, birth_place: 'Jakarta', birth_date: '2014-03-10', parent_name: 'Rahmat Hidayat', parent_phone: '081234560003', address: 'Jl. Kampung Baru No. 8', status: 'aktif', updatedAt: now },
    { id: 4, nis: '4610', nisn: '0145123404', full_name: 'AKIFA DIANDRA NAILA', gender: 'P', class_id: 24, class_name: '6D', academic_year_id: 1, birth_place: 'Jakarta', birth_date: '2014-09-14', parent_name: 'Bambang Sutrisno', parent_phone: '081234560004', address: 'Jl. Taman Semanan No. 5', status: 'aktif', updatedAt: now },
    { id: 5, nis: '4612', nisn: '0145123405', full_name: 'AKMAL NADIF ALFATHIR', gender: 'L', class_id: 24, class_name: '6D', academic_year_id: 1, birth_place: 'Jakarta', birth_date: '2014-11-02', parent_name: 'Dedi Kurniawan', parent_phone: '081234560005', address: 'Jl. Bojong Indah No. 20', status: 'aktif', updatedAt: now },
    { id: 6, nis: '5001', nisn: '0195123401', full_name: 'AISYAH PUTRI RAMADHANI', gender: 'P', class_id: 1, class_name: '1A', academic_year_id: 1, birth_place: 'Jakarta', birth_date: '2019-07-19', parent_name: 'Agus Salim', parent_phone: '081234560006', address: 'Jl. Duri Kosambi RT 03', status: 'aktif', updatedAt: now },
    { id: 7, nis: '5002', nisn: '0195123402', full_name: 'BAGAS PRATAMA WIJAYA', gender: 'L', class_id: 1, class_name: '1A', academic_year_id: 1, birth_place: 'Jakarta', birth_date: '2019-06-05', parent_name: 'Wijaya Kusuma', parent_phone: '081234560007', address: 'Jl. Raya Cengkareng No. 41', status: 'aktif', updatedAt: now },
    { id: 8, nis: '5003', nisn: '0195123403', full_name: 'CITRA KIRANA LESTARI', gender: 'P', class_id: 2, class_name: '1B', academic_year_id: 1, birth_place: 'Jakarta', birth_date: '2019-04-12', parent_name: 'Slamet Riyadi', parent_phone: '081234560008', address: 'Jl. Pondok Randu No. 11', status: 'aktif', updatedAt: now },
  ];

  const subjectTeacherMeetings: SubjectTeacherMeetingRecord[] = [
    {
      id: 1,
      teacherId: 2,
      teacherName: 'Ahmad Fauzi, S.Pd.I',
      teacherNip: '198705122019031004',
      subjectId: 1,
      subjectName: 'Pendidikan Agama Islam',
      classId: 1,
      className: '1A',
      academicYearId: 1,
      semester: 'Ganjil',
      sessionDate: '2026-12-02',
      month: 12,
      year: 2026,
      dayName: getJakartaDayName('2026-12-02'),
      teachingHour: '1',
      jpCount: 2,
      startTime: '07:00',
      endTime: '08:10',
      status: 'Hadir',
      isPlannedOnly: 0,
      notes: 'Materi rukun iman dan hafalan doa sehari-hari',
      editHistory: [
        { editedAt: now, editedByName: 'Operator Sekolah', action: 'Dibuat', summary: 'Pencatatan awal pertemuan kelas 1A' },
      ],
      createdByUid: 'seed',
      createdByName: 'Operator Sekolah',
      updatedByUid: 'seed',
      updatedByName: 'Operator Sekolah',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 2,
      teacherId: 2,
      teacherName: 'Ahmad Fauzi, S.Pd.I',
      teacherNip: '198705122019031004',
      subjectId: 1,
      subjectName: 'Pendidikan Agama Islam',
      classId: 2,
      className: '1B',
      academicYearId: 1,
      semester: 'Ganjil',
      sessionDate: '2026-12-02',
      month: 12,
      year: 2026,
      dayName: getJakartaDayName('2026-12-02'),
      teachingHour: '2',
      jpCount: 2,
      startTime: '08:10',
      endTime: '09:20',
      status: 'Hadir',
      isPlannedOnly: 0,
      notes: 'Materi pengenalan huruf hijaiyah',
      editHistory: [
        { editedAt: now, editedByName: 'Operator Sekolah', action: 'Dibuat', summary: 'Pencatatan awal pertemuan kelas 1B' },
      ],
      createdByUid: 'seed',
      createdByName: 'Operator Sekolah',
      updatedByUid: 'seed',
      updatedByName: 'Operator Sekolah',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 3,
      teacherId: 2,
      teacherName: 'Ahmad Fauzi, S.Pd.I',
      teacherNip: '198705122019031004',
      subjectId: 1,
      subjectName: 'Pendidikan Agama Islam',
      classId: 5,
      className: '2A',
      academicYearId: 1,
      semester: 'Ganjil',
      sessionDate: '2026-12-03',
      month: 12,
      year: 2026,
      dayName: getJakartaDayName('2026-12-03'),
      teachingHour: '3',
      jpCount: 2,
      startTime: '09:35',
      endTime: '10:45',
      status: 'Hadir',
      isPlannedOnly: 0,
      notes: 'Praktik wudhu dan bacaan niat',
      editHistory: [
        { editedAt: now, editedByName: 'Operator Sekolah', action: 'Dibuat', summary: 'Pencatatan awal pertemuan kelas 2A' },
      ],
      createdByUid: 'seed',
      createdByName: 'Operator Sekolah',
      updatedByUid: 'seed',
      updatedByName: 'Operator Sekolah',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 4,
      teacherId: 3,
      teacherName: 'Budi Santoso, S.Pd',
      teacherNip: '198908172022211005',
      subjectId: 2,
      subjectName: 'Pendidikan Jasmani, Olahraga, dan Kesehatan',
      classId: 24,
      className: '6D',
      academicYearId: 1,
      semester: 'Ganjil',
      sessionDate: '2026-12-04',
      month: 12,
      year: 2026,
      dayName: getJakartaDayName('2026-12-04'),
      teachingHour: '1',
      jpCount: 3,
      startTime: '07:00',
      endTime: '08:45',
      status: 'Hadir',
      isPlannedOnly: 0,
      notes: 'Latihan kebugaran jasmani dan lari estafet',
      editHistory: [
        { editedAt: now, editedByName: 'Operator Sekolah', action: 'Dibuat', summary: 'Pencatatan awal pertemuan kelas 6D' },
      ],
      createdByUid: 'seed',
      createdByName: 'Operator Sekolah',
      updatedByUid: 'seed',
      updatedByName: 'Operator Sekolah',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const customTemplates: (CustomAttendanceTemplate & { updatedAt: string })[] = [
    {
      id: 1,
      code: 'CUST_UJIAN',
      name: 'Daftar Hadir Ujian / Asesmen',
      activity_type: 'Ujian',
      description: 'Daftar hadir peserta ujian tertulis dengan kolom No Peserta, Nama, Kelas, Status, dan Tanda Tangan.',
      default_row_height: 24,
      is_active: 1,
      columns: [
        { key: 'no_peserta', label: 'No. Peserta / NIS', widthPercent: 16, align: 'center', required: true, sourceField: 'nis' },
        { key: 'nama', label: 'Nama Lengkap Siswa', widthPercent: 34, align: 'left', required: true, sourceField: 'full_name' },
        { key: 'kelas', label: 'Kelas', widthPercent: 10, align: 'center', required: false, sourceField: 'class_name' },
        { key: 'hadir', label: 'Status (H/S/I/A)', widthPercent: 14, align: 'center', required: false, sourceField: 'status' },
        { key: 'ttd', label: 'Tanda Tangan', widthPercent: 26, align: 'center', required: false, sourceField: 'signature' },
      ],
      updatedAt: now,
    },
    {
      id: 2,
      code: 'CUST_RAPAT',
      name: 'Daftar Hadir Rapat Guru / Orang Tua',
      activity_type: 'Rapat',
      description: 'Daftar hadir rapat dinas guru, rapat wali murid, atau panitia sekolah.',
      default_row_height: 26,
      is_active: 1,
      columns: [
        { key: 'nama', label: 'Nama Peserta Rapat', widthPercent: 34, align: 'left', required: true, sourceField: 'full_name' },
        { key: 'unsur', label: 'Jabatan / Unsur', widthPercent: 26, align: 'left', required: false, sourceField: 'custom' },
        { key: 'kontak', label: 'Keterangan', widthPercent: 16, align: 'center', required: false, sourceField: 'notes' },
        { key: 'ttd', label: 'Tanda Tangan', widthPercent: 24, align: 'center', required: false, sourceField: 'signature' },
      ],
      updatedAt: now,
    },
  ];

  const letterheads: (Letterhead & { updatedAt: string })[] = [
    {
      id: 1,
      code: 'KOP_1',
      name: 'Kop Surat Resmi Dinas (Default)',
      is_default: 1,
      mode: 'template',
      line1: 'PEMERINTAH PROVINSI DAERAH KHUSUS IBUKOTA JAKARTA',
      line2: 'DINAS PENDIDIKAN',
      line3: 'SD NEGERI DURI KOSAMBI 04 PG',
      address_line1: 'Jalan Raya Duri Kosambi No.34 Rt. 010/02 Kel. Duri Kosambi',
      address_line2: 'Kec. Cengkareng Jakarta Barat 11750 · Telp. (021) 38764245',
      postal_code: '11750',
      phone: '(021) 38764245',
      email: 'sekdasneg04@gmail.com',
      show_npsn: 0,
      show_postal_right: 0,
      left_logo_path: '/assets/logo-jaya-raya.jpg',
      right_logo_path: null,
      show_right_logo: 0,
      custom_image_path: null,
      rule_style: 'double',
      font_family: 'times',
      config: {
        leftLogoWidthPx: 68,
        fontSizeLine1Pt: 12,
        fontSizeLine2Pt: 12,
        fontSizeLine3Pt: 15,
        fontSizeAddressPt: 10,
        lineSpacing: 1.15,
        alignment: 'center',
      },
      is_active: 1,
      updatedAt: now,
    },
  ];

  const letterTemplates: (LetterTemplate & { updatedAt: string })[] = [
    {
      id: 1,
      code: 'SURAT_KETERANGAN_AKTIF',
      name: 'Surat Keterangan Aktif Belajar',
      description: 'Surat resmi keterangan siswa aktif bersekolah di SDN Duri Kosambi 04 Pagi.',
      category: 'standard',
      layout_style: 'centered_title',
      default_paper_size: 'A4',
      default_nature: 'Biasa',
      default_opening: 'Yang bertanda tangan di bawah ini Kepala SD Negeri Duri Kosambi 04 Pagi menerangkan dengan sebenarnya bahwa:',
      default_body_html: '<p>Nama Siswa : <strong>..................................</strong></p><p>NIS / NISN : ..................................</p><p>Kelas : ..................................</p><p>Adalah benar peserta didik aktif pada Tahun Pelajaran 2026/2027.</p>',
      default_closing: 'Demikian surat keterangan ini dibuat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.',
      requires_headmaster_approval: 1,
      updatedAt: now,
    },
  ];

  const printTemplates: PrintTemplateConfig[] = [
    { ...createDefaultPrintTemplate('daily_student'), updatedAt: now },
    { ...createDefaultPrintTemplate('homeroom'), updatedAt: now },
    { ...createDefaultPrintTemplate('subject_teacher'), updatedAt: now },
    { ...createDefaultPrintTemplate('subject_recap'), paperSize: 'F4', orientation: 'landscape', updatedAt: now },
    { ...createDefaultPrintTemplate('custom_attendance'), paperSize: 'A4', orientation: 'portrait', updatedAt: now },
  ];

  const signatureSettings: Record<'daily_student' | 'subject_teacher', SignatureConfig> = {
    daily_student: { ...createDefaultSignatureConfig('daily_student'), updatedAt: now },
    subject_teacher: { ...createDefaultSignatureConfig('subject_teacher'), updatedAt: now },
  };

  return {
    settings: { ...DEFAULT_SCHOOL_SETTINGS },
    academicYears,
    classes,
    teachers,
    subjects,
    assignments: [
      {
        id: 1,
        teacher_id: 2,
        teacher_name: 'Ahmad Fauzi, S.Pd.I',
        teacher_nip: '198705122019031004',
        subject_id: 1,
        subject_code: 'PAI',
        subject_name: 'Pendidikan Agama Islam',
        class_id: 1,
        class_name: '1A',
        academic_year_id: 1,
        academic_year_name: '2026/2027',
        semester: 'Ganjil',
        day_of_week: 'Rabu',
        time_slot: 'JP 1-2 (07:00-08:10)',
        start_period: 1,
        end_period: 2,
        start_time: '07:00',
        end_time: '08:10',
        notes: 'Pengampu PAI Kelas 1A',
        is_active: 1,
        updatedAt: now,
      },
    ],
    students: sampleStudents,
    dailyAttendance: [],
    subjectTeacherMeetings,
    subjectStudentSessions: [],
    customTemplates,
    customSheets: [],
    holidays: [
      {
        id: 1,
        title: 'Hari Raya Natal 2026',
        start_date: '2026-12-25',
        end_date: '2026-12-25',
        holiday_type: 'Libur Nasional',
        scope: 'all',
        class_ids: [],
        description: 'Libur Nasional Hari Raya Natal',
        updatedAt: now,
      },
    ],
    archives: [],
    incomingLetters: [],
    outgoingLetters: [],
    letterTemplates,
    letterheads,
    legerSheets: [],
    signatureSettings,
    printTemplates,
    users: [
      {
        id: 1,
        username: 'admin',
        fullName: 'Administrator Sekolah',
        email: 'chansphotograper162@gmail.com',
        nip: null,
        position: 'Operator / Admin Sistem',
        roleId: 1,
        roleCode: 'admin',
        roleName: 'Administrator',
        assignedClassIds: [],
        assignedSubjectIds: [],
        teacherStaffId: null,
        avatarPath: null,
        permissions: [...ALL_PERMISSIONS],
        is_active: 1,
        updatedAt: now,
      },
    ],
    activityLogs: [
      {
        id: 1,
        user_id: 1,
        user_name: 'Administrator Sekolah',
        role_name: 'Administrator',
        action: 'Inisialisasi sistem administrasi SD Negeri Duri Kosambi 04 Pagi',
        module: 'Sistem',
        details: 'Basis data awal siap digunakan',
        created_at: now,
        updatedAt: now,
      },
    ],
    backups: [],
    privateDraftFolders: [],
    privateDraftFiles: [],
  };
}
