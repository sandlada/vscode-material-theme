import { deepEqual } from './deep-equal.js';
import { isPlainObject } from './is-plain-object.js';

/**
 * Reverse only values a write changed, preserving later edits to other keys.
 * @param {Record<string, unknown>} now
 * @param {Record<string, unknown>} before
 * @param {Record<string, unknown>} after
 * @returns {Record<string, unknown>}
 */
export function revertChanges(now, before, after) {
    const result = { ...now };
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (deepEqual(before[key], after[key])) continue;
        if (deepEqual(now[key], after[key])) {
            if (Object.hasOwn(before, key)) result[key] = before[key];
            else delete result[key];
        } else if (isPlainObject(now[key]) && isPlainObject(after[key])) {
            result[key] = revertChanges(now[key], isPlainObject(before[key]) ? before[key] : {}, after[key]);
        }
    }
    return result;
}
