// Shared helpers: load festival configs, validate against JSON schema, colour contrast.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function loadFestivals() {
  const dir = join(ROOT, 'festivals');
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(dir, d.name, 'config.json')))
    .map((d) => readJson(join(dir, d.name, 'config.json')))
    // The owner's order (config: order) on the front page and in the news; date as tie-breaker.
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.edition.start.localeCompare(b.edition.start));
}

// Minimal JSON-schema validator covering the keywords used in schemas/ (no dependencies).
export function validate(schema, value, path = '$', root = schema) {
  const errors = [];
  if (schema.$ref) {
    const ref = schema.$ref.replace('#/', '').split('/').reduce((o, k) => o[k], root);
    return validate(ref, value, path, root);
  }
  const type = schema.type;
  if (type) {
    const actual = Array.isArray(value) ? 'array' : Number.isInteger(value) ? 'integer' : typeof value;
    const ok = type === actual || (type === 'number' && actual === 'integer');
    if (!ok) return [`${path}: forventede ${type}, fik ${actual}`];
  }
  if (typeof value === 'string') {
    if (schema.minLength != null && value.length < schema.minLength) errors.push(`${path}: for kort`);
    if (schema.maxLength != null && value.length > schema.maxLength) errors.push(`${path}: for lang (max ${schema.maxLength})`);
    if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value)) errors.push(`${path}: matcher ikke ${schema.pattern}`);
  }
  if (typeof value === 'number' && schema.minimum != null && value < schema.minimum) errors.push(`${path}: under ${schema.minimum}`);
  if (type === 'object' && value) {
    for (const key of schema.required ?? []) if (!(key in value)) errors.push(`${path}.${key}: mangler`);
    for (const [key, v] of Object.entries(value)) {
      const sub = schema.properties?.[key];
      if (sub) errors.push(...validate(sub, v, `${path}.${key}`, root));
      else if (schema.additionalProperties === false) errors.push(`${path}.${key}: ukendt felt`);
    }
  }
  if (type === 'array' && schema.items) value.forEach((v, i) => errors.push(...validate(schema.items, v, `${path}[${i}]`, root)));
  return errors;
}

// WCAG 2.x relative luminance and contrast ratio.
function channel(c) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}
export function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
