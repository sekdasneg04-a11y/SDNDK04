export type SignatureDocScope = 'daily_student' | 'subject_teacher';
export type SignatureMode = 'auto' | 'manual' | 'custom';

export interface SignatureConfig {
  docScope: SignatureDocScope;
  mode: SignatureMode;
  headmasterPosition: 'left' | 'right';
  teacherPosition: 'left' | 'right';
  cityDateText: string;
  headmasterName: string;
  headmasterNip: string;
  headmasterTitle: string;
  teacherName: string;
  teacherNip: string;
  teacherTitle: string;
  showHeadmasterName: boolean;
  showHeadmasterNip: boolean;
  showHeadmasterTitle: boolean;
  showHeadmasterSignature: boolean;
  showSchoolStamp: boolean;
  showTeacherName: boolean;
  showTeacherNip: boolean;
  showTeacherTitle: boolean;
  showTeacherSignature: boolean;
  headmasterSignatureDataUrl: string;
  teacherSignatureDataUrl: string;
  stampDataUrl: string;
  signatureHeightPx: number;
  signatureSizePx: number;
  sectionGapPx: number;
  layoutStyle: 'two_column' | 'stacked';
  updatedByUid?: string;
  updatedAt?: string;
}

export function createDefaultSignatureConfig(docScope: SignatureDocScope): SignatureConfig {
  return {
    docScope,
    mode: 'auto',
    headmasterPosition: 'left',
    teacherPosition: 'right',
    cityDateText: 'Jakarta, ',
    headmasterName: 'SUKAESIH, S.Pd',
    headmasterNip: '197504081998032003',
    headmasterTitle: 'Kepala Sekolah',
    teacherName: '',
    teacherNip: '',
    teacherTitle: docScope === 'daily_student' ? 'Wali Kelas' : 'Guru Mata Pelajaran',
    showHeadmasterName: true,
    showHeadmasterNip: true,
    showHeadmasterTitle: true,
    showHeadmasterSignature: true,
    showSchoolStamp: true,
    showTeacherName: true,
    showTeacherNip: true,
    showTeacherTitle: true,
    showTeacherSignature: true,
    headmasterSignatureDataUrl: '',
    teacherSignatureDataUrl: '',
    stampDataUrl: '',
    signatureHeightPx: 48,
    signatureSizePx: 72,
    sectionGapPx: 24,
    layoutStyle: 'two_column',
  };
}

export interface ResolvedSignatureView {
  leftBlock: {
    role: 'headmaster' | 'teacher';
    topLine: string;
    title: string;
    name: string;
    nipLine: string;
    showTitle: boolean;
    showName: boolean;
    showNip: boolean;
    showSignatureImg: boolean;
    showStampImg: boolean;
    signatureUrl: string;
    stampUrl: string;
  };
  rightBlock: {
    role: 'headmaster' | 'teacher';
    topLine: string;
    title: string;
    name: string;
    nipLine: string;
    showTitle: boolean;
    showName: boolean;
    showNip: boolean;
    showSignatureImg: boolean;
    showStampImg: boolean;
    signatureUrl: string;
    stampUrl: string;
  };
  signatureHeightPx: number;
  signatureSizePx: number;
  sectionGapPx: number;
  layoutStyle: 'two_column' | 'stacked';
}

export function resolveSignatureBlocks(
  cfg: SignatureConfig,
  masterContext: {
    schoolHeadmasterName?: string;
    schoolHeadmasterNip?: string;
    schoolHeadmasterTitle?: string;
    schoolSignatureUrl?: string;
    schoolStampUrl?: string;
    cityName?: string;
    teacherName?: string;
    teacherNip?: string;
    teacherRoleLabel?: string;
    dateLabel?: string;
  },
): ResolvedSignatureView {
  const isManual = cfg.mode === 'manual';
  const isCustom = cfg.mode === 'custom';

  const city = masterContext.cityName || 'Jakarta';
  const defaultDateText = masterContext.dateLabel
    ? `${city}, ${masterContext.dateLabel}`
    : `${city}, ....................................`;

  const hmName =
    isManual || (isCustom && cfg.headmasterName.trim())
      ? cfg.headmasterName.trim()
      : masterContext.schoolHeadmasterName?.trim() || 'SUKAESIH, S.Pd';
  const hmNip =
    isManual || (isCustom && cfg.headmasterNip.trim())
      ? cfg.headmasterNip.trim()
      : masterContext.schoolHeadmasterNip?.trim() || '197504081998032003';
  const hmTitle =
    isManual || (isCustom && cfg.headmasterTitle.trim())
      ? cfg.headmasterTitle.trim()
      : masterContext.schoolHeadmasterTitle?.trim() || 'Kepala Sekolah';

  const tNameRaw =
    isManual || (isCustom && cfg.teacherName.trim())
      ? cfg.teacherName.trim()
      : masterContext.teacherName?.trim() || '';
  const tNipRaw =
    isManual || (isCustom && cfg.teacherNip.trim())
      ? cfg.teacherNip.trim()
      : masterContext.teacherNip?.trim() || '';
  const tTitle =
    isManual || (isCustom && cfg.teacherTitle.trim())
      ? cfg.teacherTitle.trim()
      : masterContext.teacherRoleLabel?.trim() ||
        (cfg.docScope === 'daily_student' ? 'Wali Kelas' : 'Guru Mata Pelajaran');

  const dateLine =
    (isManual || isCustom) && cfg.cityDateText.trim() && cfg.cityDateText.trim() !== 'Jakarta,'
      ? cfg.cityDateText.trim()
      : defaultDateText;

  const headmasterBlock = {
    role: 'headmaster' as const,
    topLine: 'Mengetahui,',
    title: hmTitle,
    name: hmName || '........................................',
    nipLine: hmNip ? `NIP. ${hmNip}` : 'NIP. ............................',
    showTitle: isCustom ? cfg.showHeadmasterTitle : true,
    showName: isCustom ? cfg.showHeadmasterName : true,
    showNip: isCustom ? cfg.showHeadmasterNip : true,
    showSignatureImg: isCustom ? cfg.showHeadmasterSignature : true,
    showStampImg: isCustom ? cfg.showSchoolStamp : true,
    signatureUrl: cfg.headmasterSignatureDataUrl || masterContext.schoolSignatureUrl || '',
    stampUrl: cfg.stampDataUrl || masterContext.schoolStampUrl || '',
  };

  const teacherBlock = {
    role: 'teacher' as const,
    topLine: dateLine,
    title: tTitle,
    name: tNameRaw || '........................................',
    nipLine: tNipRaw ? `NIP. ${tNipRaw}` : 'NIP. ............................',
    showTitle: isCustom ? cfg.showTeacherTitle : true,
    showName: isCustom ? cfg.showTeacherName : true,
    showNip: isCustom ? cfg.showTeacherNip : true,
    showSignatureImg: isCustom ? cfg.showTeacherSignature : true,
    showStampImg: false,
    signatureUrl: cfg.teacherSignatureDataUrl || '',
    stampUrl: '',
  };

  const headmasterOnRight = cfg.headmasterPosition === 'right';
  return {
    leftBlock: headmasterOnRight ? teacherBlock : headmasterBlock,
    rightBlock: headmasterOnRight ? headmasterBlock : teacherBlock,
    signatureHeightPx: Math.max(24, Math.min(140, Number(cfg.signatureHeightPx) || 48)),
    signatureSizePx: Math.max(36, Math.min(160, Number(cfg.signatureSizePx) || 72)),
    sectionGapPx: Math.max(8, Math.min(80, Number(cfg.sectionGapPx) || 24)),
    layoutStyle: cfg.layoutStyle === 'stacked' ? 'stacked' : 'two_column',
  };
}
