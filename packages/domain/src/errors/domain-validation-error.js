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
