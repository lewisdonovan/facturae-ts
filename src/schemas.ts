import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FacturaeVersion } from './constants.js';
import { FACTURAE_NAMESPACES } from './constants.js';

export interface XsdValidationResult {
  valid: boolean;
  schemaVersion: FacturaeVersion;
  errors: string[];
}

function findSchemasDir(): string {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    resolve(currentDir, '../schemas'),
    resolve(currentDir, '../../schemas'),
    resolve(process.cwd(), 'schemas'),
  ];
  for (const dir of candidates) {
    if (existsSync(resolve(dir, 'Facturaev3_2_2.xsd'))) {
      return dir;
    }
  }
  throw new Error(
    `Unable to locate bundled Facturae XSD schemas directory (searched: ${candidates.join(', ')})`,
  );
}

/**
 * Returns the absolute filesystem path to the bundled official Facturae XSD file.
 */
export function getSchemaPath(version: FacturaeVersion = '3.2.2'): string {
  const schemasDir = findSchemasDir();
  const filename =
    version === '3.2.1' ? 'Facturaev3_2_1.xsd' : 'Facturaev3_2_2.xsd';
  return resolve(schemasDir, filename);
}

/**
 * Detects the Facturae schema version from an XML string's namespace or `<SchemaVersion>`.
 */
export function detectSchemaVersion(xml: string): FacturaeVersion {
  if (
    xml.includes(FACTURAE_NAMESPACES['3.2.1']) ||
    /<SchemaVersion>\s*3\.2\.1\s*<\/SchemaVersion>/.test(xml)
  ) {
    return '3.2.1';
  }
  return '3.2.2';
}

/**
 * Validates a Facturae XML string offline against the bundled official XSD using `xmllint`.
 * Requires `xmllint` (libxml2-utils) to be installed on the system PATH.
 */
export async function validateXmlAgainstXsd(
  xml: string,
  version?: FacturaeVersion,
): Promise<XsdValidationResult> {
  const schemaVersion = version ?? detectSchemaVersion(xml);
  const schemaPath = getSchemaPath(schemaVersion);

  return new Promise((resolvePromise, rejectPromise) => {
    const child = execFile(
      'xmllint',
      ['--nonet', '--noout', '--schema', schemaPath, '-'],
      { maxBuffer: 4 * 1024 * 1024 },
      (error, _stdout, stderr) => {
        if (!error) {
          resolvePromise({
            valid: true,
            schemaVersion,
            errors: [],
          });
          return;
        }

        const errno = (error as NodeJS.ErrnoException).code;
        if (errno === 'ENOENT') {
          rejectPromise(
            new Error(
              'xmllint not found in PATH. Install libxml2 (macOS: preinstalled, Ubuntu/Debian: apt-get install libxml2-utils) to run offline XSD validation.',
            ),
          );
          return;
        }

        const lines = stderr
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter((line) => line.length > 0 && !line.endsWith('fails to validate'));

        resolvePromise({
          valid: false,
          schemaVersion,
          errors: lines.length > 0 ? lines : [error.message],
        });
      },
    );

    if (child.stdin) {
      child.stdin.write(xml, 'utf8');
      child.stdin.end();
    }
  });
}
