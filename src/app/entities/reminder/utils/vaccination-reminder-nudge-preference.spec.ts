import { hideVaccinationReminderNudge, isVaccinationReminderNudgeHidden } from './vaccination-reminder-nudge-preference';

describe('vaccination-reminder-nudge-preference', () => {
    beforeEach(() => localStorage.clear());

    it('tercih kullanıcıya özeldir', () => {
        hideVaccinationReminderNudge('u1');

        expect(isVaccinationReminderNudgeHidden('u1')).toBe(true);
        expect(isVaccinationReminderNudgeHidden('u2')).toBe(false);
    });

    it('kullanıcı bilinmiyorsa saklanmaz ve uyarı gösterilir', () => {
        hideVaccinationReminderNudge(null);

        expect(isVaccinationReminderNudgeHidden(null)).toBe(false);
        expect(localStorage.length).toBe(0);
    });
});
