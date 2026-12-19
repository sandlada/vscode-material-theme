/** Frozen tone per appearance / contrast group / tier. */
export const SEMANTIC_TONES = Object.freeze({
    light: Object.freeze({
        default: Object.freeze({ text: 30, muted: 50, wash: 90 }),
        high: Object.freeze({ text: 30, muted: 40, wash: 90 }),
        reduced: Object.freeze({ text: 30, muted: 50, wash: 90 })
    }),
    dark: Object.freeze({
        default: Object.freeze({ text: 70, muted: 60, wash: 30 }),
        high: Object.freeze({ text: 80, muted: 70, wash: 30 }),
        reduced: Object.freeze({ text: 70, muted: 60, wash: 30 })
    })
});
