export interface AccountSummary {
    userId: string;
    email: string;
    firstName?: string | null;
    lastName?: string | null;
    displayName?: string | null;
    tenantId?: string | null;
    tenantName?: string | null;
    activeClinicId?: string | null;
    activeClinicName?: string | null;
    roles: string[];
    isTenantWide: boolean;
    /** Hekim kimlik bilgileri; çıktılarda imzanın altında (`PRINTOUTS_API_CONTRACT.md` §2.1). */
    professionalTitle?: string | null;
    diplomaNumber?: string | null;
    chamberRegistrationNumber?: string | null;
}

export interface ProfessionalIdentityRequest {
    title: string | null;
    diplomaNumber: string | null;
    chamberRegistrationNumber: string | null;
}
