import type { AcademicConfig } from '../types/academic';

export interface InstitutionBranding {
  productName: string;
  subtitle: string;
  institutionName: string;
  shortCode: string;
  affiliation: string;
  programLabel: string;
  logoUrl: string;
  address: string;
  contactEmail: string;
  contactPhone: string;
  sidebarTitle: string;
  sidebarSubtitle: string;
  sidebarBadge: string;
  academicTermLabel: string;
}

/**
 * Derives normalized institutional identity with clean, college-independent fallbacks
 * from the active AcademicConfig.
 */
export function getInstitutionBranding(
  config?: Partial<AcademicConfig> | null,
  fallbackInstitutionName?: string
): InstitutionBranding {
  const institutionName =
    config?.collegeName?.trim() ||
    fallbackInstitutionName?.trim() ||
    'Institution';
  const shortCode = config?.collegeCode?.trim() || '';
  const affiliation = config?.affiliation?.trim() || '';
  const programLabel = config?.programLabel?.trim() || '';
  const logoUrl = config?.logoUrl?.trim() || '';
  const address = config?.address?.trim() || '';
  const contactEmail = config?.contactEmail?.trim() || '';
  const contactPhone = config?.contactPhone?.trim() || '';

  const academicYear = config?.academicYear?.trim() || '';
  const semesterType = config?.semesterType || '';
  const termParts = [
    programLabel,
    academicYear ? `AY ${academicYear}` : '',
    semesterType ? `${semesterType} Sem` : '',
  ].filter(Boolean);

  const sidebarSubtitle = affiliation
    ? `${shortCode ? `${shortCode} · ` : ''}${affiliation}`
    : shortCode
      ? `${shortCode} · Academic ERP`
      : 'Academic ERP';

  return {
    productName: 'Academio',
    subtitle: 'Academic ERP',
    institutionName,
    shortCode,
    affiliation,
    programLabel,
    logoUrl,
    address,
    contactEmail,
    contactPhone,
    sidebarTitle: 'Academio',
    sidebarSubtitle,
    sidebarBadge: shortCode || 'Academic ERP',
    academicTermLabel: termParts.length > 0 ? termParts.join(' · ') : 'Academic ERP',
  };
}
