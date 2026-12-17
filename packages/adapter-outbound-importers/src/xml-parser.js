import { DomainValidationError } from '@md3-theme/domain';

const TAG_NAME_RE = /^[A-Za-z_][A-Za-z0-9_.:-]*$/;
const ATTR_NAME_RE = /^[A-Za-z_][A-Za-z0-9_.:-]*$/;

/**
 * @typedef {{
 *   tag: string,
 *   attrs: Record<string, string>,
 *   children: XmlElement[],
 *   text: string
 * }} XmlElement
 */

/**
 * Decode standard XML character entities.
 * @param {string} value
 * @returns {string}
 */
function decodeXmlEntities(value) {
    return value
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, '&');
}

/**
 * Parse attributes inside an opening or self-closing tag.
 * @param {string} attrSource
 * @param {string} tagName
 * @returns {Record<string, string>}
 */
function parseAttributes(attrSource, tagName) {
    /** @type {Record<string, string>} */
    const attrs = {};
    let i = 0;
    const len = attrSource.length;

    while (i < len) {
        while (i < len && /\s/.test(attrSource[i])) i += 1;
        if (i >= len) break;

        const nameStart = i;
        while (i < len && !/[\s=]/.test(attrSource[i])) i += 1;
        const name = attrSource.slice(nameStart, i);
        if (!ATTR_NAME_RE.test(name)) {
            throw new DomainValidationError(`Malformed XML attribute name '${name}' in <${tagName}>`);
        }

        while (i < len && /\s/.test(attrSource[i])) i += 1;
        if (attrSource[i] !== '=') {
            throw new DomainValidationError(`Expected '=' after attribute '${name}' in <${tagName}>`);
        }
        i += 1;

        while (i < len && /\s/.test(attrSource[i])) i += 1;
        const quote = attrSource[i];
        if (quote !== '"' && quote !== "'") {
            throw new DomainValidationError(`Expected quoted value for attribute '${name}' in <${tagName}>`);
        }
        i += 1;

        const valStart = i;
        const closeIdx = attrSource.indexOf(quote, valStart);
        if (closeIdx === -1) {
            throw new DomainValidationError(`Unterminated attribute '${name}' in <${tagName}>`);
        }
        if (name in attrs) {
            throw new DomainValidationError(`Duplicate attribute '${name}' in <${tagName}>`);
        }
        attrs[name] = decodeXmlEntities(attrSource.slice(valStart, closeIdx));
        i = closeIdx + 1;
    }

    return attrs;
}

/**
 * Find the closing `>` of a tag while respecting quoted attribute values.
 * @param {string} xml
 * @param {number} startIndex Index right after `<`
 * @returns {number}
 */
function findTagEnd(xml, startIndex) {
    let quote = null;
    for (let i = startIndex; i < xml.length; i += 1) {
        const ch = xml[i];
        if (quote) {
            if (ch === quote) quote = null;
        } else if (ch === '"' || ch === "'") {
            quote = ch;
        } else if (ch === '<') {
            throw new DomainValidationError('Unexpected "<" inside XML tag');
        } else if (ch === '>') {
            return i;
        }
    }
    throw new DomainValidationError('Unterminated XML tag (missing ">")');
}

/**
 * Strict zero-dependency XML parser for simple color/theme XML documents.
 * @param {string} input
 * @returns {XmlElement}
 */
export function parseXmlDocument(input) {
    if (typeof input !== 'string' || input.trim().length === 0) {
        throw new DomainValidationError('XML input must be a non-empty string');
    }

    let pos = 0;
    const len = input.length;
    /** @type {XmlElement[]} */
    const stack = [];
    /** @type {XmlElement | null} */
    let root = null;

    while (pos < len) {
        const lt = input.indexOf('<', pos);
        if (lt === -1) {
            const trailing = input.slice(pos).trim();
            if (trailing.length > 0) {
                throw new DomainValidationError('Unexpected trailing text outside XML root element');
            }
            break;
        }

        const textChunk = input.slice(pos, lt);
        if (stack.length > 0) {
            stack[stack.length - 1].text += decodeXmlEntities(textChunk);
        } else if (textChunk.trim().length > 0) {
            throw new DomainValidationError('Unexpected text outside XML root element');
        }

        if (input.startsWith('<!--', lt)) {
            const endComment = input.indexOf('-->', lt + 4);
            if (endComment === -1) {
                throw new DomainValidationError('Unterminated XML comment');
            }
            pos = endComment + 3;
            continue;
        }

        if (input.startsWith('<?', lt)) {
            const endPi = input.indexOf('?>', lt + 2);
            if (endPi === -1) {
                throw new DomainValidationError('Unterminated XML processing instruction');
            }
            pos = endPi + 2;
            continue;
        }

        const gt = findTagEnd(input, lt + 1);
        const rawInside = input.slice(lt + 1, gt).trim();
        if (rawInside.length === 0) {
            throw new DomainValidationError('Empty XML tag "<>"');
        }

        if (rawInside.startsWith('/')) {
            const closeName = rawInside.slice(1).trim();
            if (!TAG_NAME_RE.test(closeName)) {
                throw new DomainValidationError(`Malformed closing XML tag '</${closeName}>'`);
            }
            const top = stack.pop();
            if (!top || top.tag !== closeName) {
                const expected = top ? top.tag : 'none';
                throw new DomainValidationError(
                    `Mismatched XML closing tag '</${closeName}>' (expected '</${expected}>')`
                );
            }
            pos = gt + 1;
            continue;
        }

        const selfClosing = rawInside.endsWith('/');
        const tagBody = (selfClosing ? rawInside.slice(0, -1) : rawInside).trim();
        const spaceMatch = /\s/.exec(tagBody);
        const tagName = spaceMatch ? tagBody.slice(0, spaceMatch.index) : tagBody;
        const attrSource = spaceMatch ? tagBody.slice(spaceMatch.index + 1) : '';

        if (!TAG_NAME_RE.test(tagName)) {
            throw new DomainValidationError(`Malformed XML tag name '${tagName}'`);
        }

        const attrs = parseAttributes(attrSource, tagName);
        /** @type {XmlElement} */
        const element = { tag: tagName, attrs, children: [], text: '' };

        if (stack.length > 0) {
            stack[stack.length - 1].children.push(element);
        } else {
            if (root !== null) {
                throw new DomainValidationError('XML document must have a single root element');
            }
            root = element;
        }

        if (!selfClosing) {
            stack.push(element);
        }
        pos = gt + 1;
    }

    if (stack.length > 0) {
        throw new DomainValidationError(`Unclosed XML tag '<${stack[stack.length - 1].tag}>'`);
    }
    if (!root) {
        throw new DomainValidationError('XML document has no root element');
    }
    return root;
}
