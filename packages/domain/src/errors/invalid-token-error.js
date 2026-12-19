import { DomainValidationError } from './domain-validation-error.js';

/** Raised when a color, role, hue, tone, alpha, or token rule is invalid or missing. */
export class InvalidTokenError extends DomainValidationError {}
