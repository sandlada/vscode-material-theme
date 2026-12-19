import { DomainValidationError } from './domain-validation-error.js';

/** Raised when a mapping, palette, or theme document drifts from the token catalog. */
export class SchemaDriftError extends DomainValidationError {}
