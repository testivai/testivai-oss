/**
 * AUTO-GENERATED — DO NOT EDIT.
 *
 * Canonical element-map collector, emitted from
 *   packages/witness/src/capture/element-map.ts
 * by
 *   scripts/generate-element-map-asset.js
 *
 * Every TestivAI adapter injects this exact function so that element maps
 * are identical across languages sharing one baseline directory. Edit the
 * TypeScript source and re-run the generator; CI fails if this file is
 * stale.
 *
 * Default element cap: 3000
 *
 * Call form (each adapter wraps it the same way):
 *   return (<this function>)(document, window, <maxElements>, <ignoreSelectors>);
 */
function collectElementMap(doc, win, maxElements, ignoreSelectors = [], idAttributes = []) {
    var STYLE_PROPS = [
        'color', 'background-color', 'background-image',
        'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
        'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
        'border-top-style', 'border-bottom-style', 'border-radius',
        'font-family', 'font-size', 'font-weight', 'font-style', 'line-height',
        'text-align', 'text-transform', 'letter-spacing',
        'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
        'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
        'display', 'opacity', 'visibility', 'box-shadow',
    ];
    function fnv1a(str) {
        var h = 0x811c9dc5;
        for (var i = 0; i < str.length; i++) {
            h ^= str.charCodeAt(i);
            h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
        }
        return ('0000000' + h.toString(16)).slice(-8);
    }
    function segment(el) {
        var tag = el.tagName.toLowerCase();
        var cls = '';
        if (el.classList && el.classList.length > 0) {
            cls = '.' + el.classList[0];
        }
        var parent = el.parentElement;
        if (!parent)
            return tag + cls;
        var sameTag = 0;
        var index = 0;
        for (var i = 0; i < parent.children.length; i++) {
            var sib = parent.children[i];
            if (sib.tagName === el.tagName) {
                sameTag++;
                if (sib === el)
                    index = sameTag;
            }
        }
        return sameTag > 1 ? tag + cls + ':nth-of-type(' + index + ')' : tag + cls;
    }
    // Anchors (opt-in). Plain attribute names only: anything else could not
    // be written into a selector unescaped.
    function plainAttributeNames(names) {
        var picked = [];
        if (!names)
            return picked;
        for (var a = 0; a < names.length; a++) {
            var attrName = names[a];
            if (typeof attrName === 'string' && /^[A-Za-z_][A-Za-z0-9_-]*$/.test(attrName) && picked.indexOf(attrName) < 0) {
                picked.push(attrName);
            }
        }
        return picked;
    }
    var anchorAttrs = plainAttributeNames(idAttributes);
    var anchorCounts = Object.create(null);
    function anchorValue(el, name) {
        if (typeof el.getAttribute !== 'function')
            return null;
        var v = el.getAttribute(name);
        // Empty identifies nothing; NUL cannot be matched by any selector.
        return typeof v === 'string' && v !== '' && v.indexOf('\u0000') < 0 ? v : null;
    }
    function cssString(v) {
        var out = '';
        for (var i = 0; i < v.length; i++) {
            var ch = v.charAt(i);
            var code = v.charCodeAt(i);
            if (code < 0x20 || code === 0x7f)
                out += '\\' + code.toString(16) + ' ';
            else if (ch === '\\' || ch === '"' || ch === '>')
                out += '\\' + ch;
            else
                out += ch;
        }
        return out;
    }
    function anchorOf(el) {
        for (var i = 0; i < anchorAttrs.length; i++) {
            var v = anchorValue(el, anchorAttrs[i]);
            if (v !== null && anchorCounts[anchorAttrs[i] + '=' + v] === 1) {
                return el.tagName.toLowerCase() + '[' + anchorAttrs[i] + '="' + cssString(v) + '"]';
            }
        }
        return null;
    }
    function pathOf(el, stopAt) {
        var parts = [];
        var node = el;
        while (node && node !== stopAt.parentElement) {
            if (anchorAttrs.length > 0) {
                var anchor = anchorOf(node);
                if (anchor !== null) {
                    parts.unshift(anchor);
                    break;
                }
            }
            parts.unshift(segment(node));
            node = node.parentElement;
        }
        return parts.join(' > ');
    }
    // Count every value over the whole document (skipped and ignored
    // elements included), so whether a value is unique never depends on
    // which elements the walk below keeps.
    function countAnchorValues(root) {
        var all = [root];
        while (all.length > 0) {
            var counted = all.pop();
            for (var n = 0; n < anchorAttrs.length; n++) {
                var idValue = anchorValue(counted, anchorAttrs[n]);
                if (idValue !== null) {
                    var key = anchorAttrs[n] + '=' + idValue;
                    anchorCounts[key] = (anchorCounts[key] || 0) + 1;
                }
            }
            for (var k = 0; k < counted.children.length; k++)
                all.push(counted.children[k]);
        }
    }
    // The consistency rule: elements covered by ignoreSelectors are
    // excluded from pixels and the DOM snapshot — they must be excluded
    // from the element map too (subtree included), or their dynamic
    // styles would trip the style fingerprint they were meant to escape.
    function isIgnored(el) {
        if (ignoreSelectors.length === 0 || typeof el.matches !== 'function')
            return false;
        for (var g = 0; g < ignoreSelectors.length; g++) {
            try {
                if (el.matches(ignoreSelectors[g]))
                    return true;
            }
            catch (e) {
                // invalid selector — never breaks the walk
            }
        }
        return false;
    }
    function styleOf(el) {
        var styleParts = [];
        var hidden = false;
        try {
            var cs = win.getComputedStyle(el);
            for (var p = 0; p < STYLE_PROPS.length; p++) {
                var value = cs.getPropertyValue(STYLE_PROPS[p]);
                if (STYLE_PROPS[p] === 'visibility' && value === 'hidden')
                    hidden = true;
                styleParts.push(STYLE_PROPS[p] + ':' + value);
            }
        }
        catch (e) {
            // styleHash stays a digest of the empty string — still deterministic
        }
        return { hash: fnv1a(styleParts.join(';')), hidden: hidden, parts: styleParts };
    }
    // An auto margin's computed value is the keyword `auto`, but
    // getComputedStyle returns its USED value: the free space it absorbs. In a
    // flex row that is whatever the siblings leave, so text drawn 3 px wider on
    // another machine moves it by 3 px while no CSS changed. CSS Typed OM's
    // computedStyleMap() keeps the keyword. In a browser without it nothing is
    // added, and styleHash alone is compared, as before.
    var MARGIN_SIDES = ['margin-top', 'margin-right', 'margin-bottom', 'margin-left'];
    // The used auto margin is the space the element's box leaves, so a change to
    // its own size used to show through it (`max-width: 600px` → 594px on a
    // column centred with `margin: 0 auto`). With the margin recorded as `auto`,
    // these are compared instead, as Typed OM computes them: percentages and
    // keywords as written, lengths in px (checked in Chromium), not where
    // layout put the box, so drifted text moves none of them.
    var SIZING_PROPS = [
        'width', 'min-width', 'max-width', 'height', 'min-height', 'max-height',
        'box-sizing', 'flex-basis', 'flex-grow', 'flex-shrink',
    ];
    // The auto sides and the sizing values, or null when no margin is auto or
    // Typed OM is missing or throws.
    function autoMarginReading(el) {
        if (typeof el.computedStyleMap !== 'function')
            return null;
        try {
            var computed = el.computedStyleMap();
            var sides = [];
            for (var m = 0; m < MARGIN_SIDES.length; m++) {
                if (String(computed.get(MARGIN_SIDES[m])) === 'auto')
                    sides.push(MARGIN_SIDES[m]);
            }
            if (sides.length === 0)
                return null;
            var sizing = [];
            for (var s = 0; s < SIZING_PROPS.length; s++) {
                sizing.push(SIZING_PROPS[s] + ':' + String(computed.get(SIZING_PROPS[s])));
            }
            return { sides: sides, sizing: sizing };
        }
        catch (e) {
            return null;
        }
    }
    // The style digest with each auto side recorded as `auto` and the sizing
    // values added; null when no margin is auto, or when the computed styles
    // could not all be read. styleHash stays the used-value digest, so maps
    // captured before still compare with it.
    function autoMarginDigest(el, parts) {
        if (parts.length !== STYLE_PROPS.length)
            return null;
        var reading = autoMarginReading(el);
        if (reading === null)
            return null;
        var autoParts = [];
        for (var i = 0; i < STYLE_PROPS.length; i++) {
            autoParts.push(reading.sides.indexOf(STYLE_PROPS[i]) >= 0 ? STYLE_PROPS[i] + ':auto' : parts[i]);
        }
        return fnv1a(autoParts.concat(reading.sizing).join(';'));
    }
    function visit(el) {
        var rect = el.getBoundingClientRect();
        if (!(rect.width >= 4 && rect.height >= 4))
            return;
        var style = styleOf(el);
        // visibility:hidden elements paint no pixels, so their style changes
        // can never explain a pixel diff — keep them out of the map. Their
        // CHILDREN may override visibility, so the subtree still walks.
        if (style.hidden)
            return;
        var entry = {
            path: pathOf(el, body),
            x: Math.round((rect.x + scrollX) * dpr),
            y: Math.round((rect.y + scrollY) * dpr),
            width: Math.round(rect.width * dpr),
            height: Math.round(rect.height * dpr),
            styleHash: style.hash,
        };
        var autoHash = autoMarginDigest(el, style.parts);
        if (autoHash !== null)
            entry.autoMarginStyleHash = autoHash;
        out.push(entry);
    }
    function walk(root) {
        var stack = [root];
        while (stack.length > 0 && out.length < maxElements) {
            var el = stack.pop();
            if (isIgnored(el))
                continue; // skip element AND subtree
            visit(el);
            // Push children in reverse so the walk stays document-ordered
            for (var c = el.children.length - 1; c >= 0; c--)
                stack.push(el.children[c]);
        }
    }
    var dpr = win.devicePixelRatio || 1;
    var scrollX = win.scrollX || 0;
    var scrollY = win.scrollY || 0;
    var out = [];
    var body = doc.body;
    if (!body)
        return out;
    if (anchorAttrs.length > 0)
        countAnchorValues(body);
    walk(body);
    return out;
}
