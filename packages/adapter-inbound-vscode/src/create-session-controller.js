import { ACTIVE_SESSION_STATE_KEY } from './active-session-state-key.js';

const PENDING_SESSION_KEY = 'md3Theme.pendingSessionChange';

/**
 * Create a serialized session state controller with two-phase persistence.
 * @param {{
 *   state?: import('vscode').Memento,
 *   resetCustomTheme: ReturnType<typeof import('@md3-theme/application').createResetCustomThemeUseCase>
 * }} deps
 */
export function createSessionController({ state, resetCustomTheme }) {
    /** @type {import('./register-commands.js').PendingSessionChange | undefined} */
    let pending = state?.get(PENDING_SESSION_KEY);
    /** @type {import('./register-commands.js').ThemeSession | undefined} */
    let memorySession = pending ? undefined : state?.get(ACTIVE_SESSION_STATE_KEY);
    let sessionEpoch = 0;
    let queue = Promise.resolve();

    /**
     * Replay interrupted resets before reading any old session. The sink may still
     * need its last document to establish ownership of legacy settings.
     * @returns {Promise<Awaited<ReturnType<typeof resetCustomTheme.execute>> | undefined>}
     */
    async function finishPendingChange() {
        if (!pending) return undefined;
        const target = pending.action === 'save' ? pending.session : undefined;
        const result = pending.action === 'reset' ? await resetCustomTheme.execute() : undefined;
        await state?.update(ACTIVE_SESSION_STATE_KEY, target);
        await state?.update(PENDING_SESSION_KEY, undefined);
        memorySession = target;
        pending = undefined;
        return result;
    }

    /** @param {import('./register-commands.js').PendingSessionChange} change */
    async function changeSession(change) {
        await state?.update(PENDING_SESSION_KEY, change);
        pending = change;
        memorySession = undefined;
        return finishPendingChange();
    }

    /** @param {import('./register-commands.js').ThemeSession} session @returns {Promise<void>} */
    async function saveSession(session) {
        if (session.kind === 'imported' && session.css && Object.hasOwn(session.css, 'acknowledged')) {
            const { appearances, singleAppearance } = session.css;
            session = { ...session, css: { appearances, singleAppearance } };
        }
        await changeSession({ action: 'save', session });
    }

    /**
     * @template T
     * @param {(isCurrent: () => boolean) => Promise<T>} operation
     * @param {number} [epoch]
     * @param {boolean} [reset] A new reset supersedes a pending session save.
     * @returns {Promise<T | undefined>}
     */
    function enqueue(operation, epoch = sessionEpoch, reset = false) {
        const isCurrent = () => epoch === sessionEpoch;
        const result = queue.then(async () => {
            if (!isCurrent()) return undefined;
            try {
                if (pending && !reset) await finishPendingChange();
                if (isCurrent()) return await operation(isCurrent);
            } catch (error) {
                if (isCurrent() || error instanceof AggregateError) throw error;
                return undefined;
            }
        });
        queue = result.then(() => undefined, () => undefined);
        return result;
    }

    return {
        get pending() { return pending; },
        get session() { return memorySession; },
        get epoch() { return sessionEpoch; },
        bumpEpoch: () => { sessionEpoch += 1; return sessionEpoch; },
        waitForIdle: () => queue,
        changeSession,
        saveSession,
        enqueue
    };
}
