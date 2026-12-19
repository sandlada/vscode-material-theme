import { DomainValidationError } from './domain-validation-error.js';

/** Raised when a foreground/background or diff-wash contrast guard fails. */
export class ContrastViolationError extends DomainValidationError {}
