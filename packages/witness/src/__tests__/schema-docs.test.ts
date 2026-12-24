/**
 * The results.json schema is documented in three places that must agree:
 * docs/extension-api.md (the full field table), the "results.json schema"
 * block in CLAUDE.md and the "Public contract" block in AGENTS.md (the same
 * example and reading rules for coding agents). Drift between them misleads
 * whoever reads the one that was not updated.
 */
import * as fs from 'fs';
import * as path from 'path';
import { RESULTS_SCHEMA_VERSION } from '../report/generator';

const ROOT = path.join(__dirname, '..', '..', '..', '..');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf-8');

/** From the schema section's json block to the line the section's prose ends at. */
function schemaSection(file: string, heading: string, endsAt: RegExp): string {
  const text = read(file);
  const start = text.indexOf('```json', text.indexOf(heading));
  if (start === -1) throw new Error(`${file}: no json block after "${heading}"`);
  const rest = text.slice(start);
  const end = rest.search(endsAt);
  return end === -1 ? rest : rest.slice(0, end).trimEnd();
}

describe('results.json schema documents', () => {
  const claude = schemaSection('CLAUDE.md', '## results.json schema', /^Exit-code contract/m);
  const agents = schemaSection('AGENTS.md', '## Public contract', /^Breaking changes/m);
  const extensionApi = read('docs/extension-api.md');

  it('CLAUDE.md and AGENTS.md carry the same example and reading rules', () => {
    expect(agents).toBe(claude);
  });

  // explainHeightChange names three causes for an identical DOM with
  // matching styles; a document that names fewer leans on the ones it keeps.
  it('the identical-DOM height reading names every cause the code names, none leaned on', () => {
    const howItWorks = read('docs/how-it-works.md');
    for (const doc of [claude, extensionApi, howItWorks]) {
      const reading = doc.match(/\(restyled; or, with matching styles, [^)]*\)/)?.[0];
      expect(reading).toBeDefined();
      expect(reading).toContain('a change the style check does not compare');
      expect(reading).toContain('fonts and rendering that differ between machines');
      expect(reading).toContain('a bad capture');
      expect(reading).not.toMatch(/\boften\b/i);
    }
  });

  it('every document names the current schema version', () => {
    expect(claude).toContain(`"version": "${RESULTS_SCHEMA_VERSION}"`);
    expect(extensionApi).toContain(`"version": "${RESULTS_SCHEMA_VERSION}"`);
  });

  it('the capture-provenance fields are documented in all three', () => {
    for (const doc of [claude, extensionApi]) {
      expect(doc).toContain('"environment"');
      expect(doc).toContain('"renderingDelta"');
    }
    for (const field of [
      '`environment`',
      '`snapshots[].environment`',
      '`snapshots[].environment.delta`',
      '`snapshots[].environment.renderingDelta`',
      '`snapshots[].environment.baseline` / `.candidate`',
      '`snapshots[].environment.policy`',
    ]) {
      expect(extensionApi).toContain(`| ${field} |`);
    }
  });

  it('native app captures (schema 2.9.0) are documented in all three: the capture method and the device section', () => {
    expect(claude).toMatch(/Native app captures \(schema 2\.9\.0, experimental/);
    for (const doc of [claude, extensionApi]) {
      expect(doc).toContain('screen:appium');
      expect(doc).toContain('"native-app"');
    }
    expect(extensionApi).toMatch(/\| `device\.platform`, `device\.osVersion`, `device\.model`, `device\.name`, `device\.automation`, `device\.screen`, `device\.density` \|/);
  });

  it('the capture-health fields (schema 2.7.0) are documented in all three', () => {
    for (const doc of [claude, extensionApi]) {
      expect(doc).toContain('"captureHealth"');
      expect(doc).toContain('"unhealthy"');
    }
    expect(claude).toMatch(/`captureHealth` \(schema 2\.7\.0\)/);
    expect(extensionApi).toMatch(/\| `snapshots\[\]\.captureHealth` \| object \| optional \| emitted from schema 2\.7\.0 /);
    for (const field of [
      '`snapshots[].captureHealth`',
      '`snapshots[].captureHealth.candidate` / `.baseline`',
      '`snapshots[].captureHealth.unhealthy`',
      '`snapshots[].captureHealth.reasons`',
      '`snapshots[].captureHealth.warnings`',
    ]) {
      expect(extensionApi).toContain(`| ${field} |`);
    }
  });

  it('captureHealth.sameOnBothSides (schema 2.8.0) is documented in all three, with the tolerances it keeps', () => {
    for (const doc of [claude, extensionApi]) {
      expect(doc).toContain('"sameOnBothSides"');
      expect(doc).toMatch(/`sameOnBothSides`[\s\S]*`maxDiffPercent`[\s\S]*`shiftTolerance`/);
    }
    expect(extensionApi).toMatch(/\| `snapshots\[\]\.captureHealth\.sameOnBothSides` \| `true` \| optional \| emitted from schema 2\.8\.0 /);
  });

  it('the metadata.json health block is documented for community adapters', () => {
    expect(extensionApi).toMatch(/### Capture health: `health` in metadata\.json/);
    for (const field of ['fonts.status', 'fonts.failed[]', 'stylesheets.failed', 'images.broken', 'resources.status']) {
      expect(extensionApi).toContain(`\`${field}\``);
    }
  });

  it('the thumbnail path (schema 2.6.0) is documented in all three', () => {
    for (const doc of [claude, extensionApi]) {
      expect(doc).toContain('"thumbPath"');
    }
    expect(claude).toMatch(/`thumbPath` \(schema 2\.6\.0\)/);
    expect(extensionApi).toContain('| `snapshots[].thumbPath` |');
  });

  it('the metadata.json environment block every adapter writes is documented for community adapters', () => {
    expect(extensionApi).toMatch(/### Capture provenance: `environment` in metadata\.json/);
    for (const field of ['os.platform', 'browser.name', 'adapter.captureMethod', 'render.deviceScaleFactor']) {
      expect(extensionApi).toContain(`\`${field}\``);
    }
  });
});
