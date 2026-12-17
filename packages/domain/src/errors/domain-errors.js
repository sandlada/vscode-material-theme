/**
 * Explicit fail-fast domain errors for @md3-theme/domain.
 */

/** Base validation error for domain invariant violations. */
export class DomainValidationError extends Error {
    /**
     * @param {string} message
     * @param {unknown} [details]
     */
    constructor(message, details) {
        super(message);
        this.name = new.target.name;
        if (details !== undefined) {
            this.details = details;
        }
    }
}

/** Raised when a mapping, palette, or theme document drifts from the token catalog. */
export class SchemaDriftError extends DomainValidationError {}

/** Raised when a foreground/background or diff-wash contrast guard fails. */
export class ContrastViolationError extends DomainValidationError {}

/** Raised when a color, role, hue, tone, alpha, or token rule is invalid or missing. */
export class InvalidTokenError extends DomainValidationError {}
