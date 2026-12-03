/** Aşı kaydı sonrası "sahibine haber gitmeyecek" uyarısı: kullanıcı "Bir daha gösterme" dediyse bu tarayıcıda gösterilmez. */
const STORAGE_KEY_PREFIX = 'vetinity.vaccinationReminderNudgeHidden';

const key = (userId: string): string => `${STORAGE_KEY_PREFIX}.${userId}`;

/** Kayıt yoksa ya da depo erişilemezse uyarı gösterilir. */
export function isVaccinationReminderNudgeHidden(userId: string | null): boolean {
    if (!userId) {
        return false;
    }

    try {
        return localStorage.getItem(key(userId)) === '1';
    } catch {
        return false;
    }
}

export function hideVaccinationReminderNudge(userId: string | null): void {
    if (!userId) {
        return;
    }

    try {
        localStorage.setItem(key(userId), '1');
    } catch {
        // Tercih yalnız bu oturumda geçerli kalır (bileşen kendi durumunda da gizler).
    }
}
