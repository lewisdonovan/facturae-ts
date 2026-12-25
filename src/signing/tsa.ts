import { createHash } from 'node:crypto';
import forge from 'node-forge';

export type TsaHashAlgorithm = 'SHA-256' | 'SHA-384' | 'SHA-512' | 'SHA-1';

export interface TsaOptions {
  /** RFC 3161 Time-Stamping Authority HTTP(S) endpoint URL. */
  url: string;
  /** Digest algorithm for the MessageImprint (default: 'SHA-256'). */
  hashAlgorithm?: TsaHashAlgorithm;
  /** Optional HTTP Basic Auth username. */
  username?: string;
  /** Optional HTTP Basic Auth password. */
  password?: string;
  /** Optional additional HTTP headers. */
  headers?: Record<string, string>;
  /** Optional custom fetch implementation (useful for testing without live network calls). */
  fetchImpl?: typeof fetch;
}

const HASH_OIDS: Record<TsaHashAlgorithm, string> = {
  'SHA-1': '1.3.14.3.2.26',
  'SHA-256': '2.16.840.1.101.3.4.2.1',
  'SHA-384': '2.16.840.1.101.3.4.2.2',
  'SHA-512': '2.16.840.1.101.3.4.2.3',
};

const NODE_HASH_NAMES: Record<TsaHashAlgorithm, string> = {
  'SHA-1': 'sha1',
  'SHA-256': 'sha256',
  'SHA-384': 'sha384',
  'SHA-512': 'sha512',
};

/**
 * Builds a DER-encoded RFC 3161 `TimeStampReq` for the given data bytes.
 */
export function buildTimeStampRequest(
  data: Uint8Array,
  hashAlgorithm: TsaHashAlgorithm = 'SHA-256',
): Uint8Array {
  const digest = createHash(NODE_HASH_NAMES[hashAlgorithm])
    .update(data)
    .digest();
  const oid = HASH_OIDS[hashAlgorithm];

  const reqAsn1 = forge.asn1.create(
    forge.asn1.Class.UNIVERSAL,
    forge.asn1.Type.SEQUENCE,
    true,
    [
      // version INTEGER { v1(1) }
      forge.asn1.create(
        forge.asn1.Class.UNIVERSAL,
        forge.asn1.Type.INTEGER,
        false,
        '\x01',
      ),
      // messageImprint MessageImprint
      forge.asn1.create(
        forge.asn1.Class.UNIVERSAL,
        forge.asn1.Type.SEQUENCE,
        true,
        [
          // hashAlgorithm AlgorithmIdentifier
          forge.asn1.create(
            forge.asn1.Class.UNIVERSAL,
            forge.asn1.Type.SEQUENCE,
            true,
            [
              forge.asn1.create(
                forge.asn1.Class.UNIVERSAL,
                forge.asn1.Type.OID,
                false,
                forge.asn1.oidToDer(oid).getBytes(),
              ),
              forge.asn1.create(
                forge.asn1.Class.UNIVERSAL,
                forge.asn1.Type.NULL,
                false,
                '',
              ),
            ],
          ),
          // hashedMessage OCTET STRING
          forge.asn1.create(
            forge.asn1.Class.UNIVERSAL,
            forge.asn1.Type.OCTETSTRING,
            false,
            digest.toString('binary'),
          ),
        ],
      ),
      // certReq BOOLEAN TRUE
      forge.asn1.create(
        forge.asn1.Class.UNIVERSAL,
        forge.asn1.Type.BOOLEAN,
        false,
        '\xff',
      ),
    ],
  );

  const derBytes = forge.asn1.toDer(reqAsn1).getBytes();
  return new Uint8Array(Buffer.from(derBytes, 'binary'));
}

/**
 * Extracts the DER-encoded `TimeStampToken` from an RFC 3161 `TimeStampResp`.
 */
export function extractTimeStampToken(derResponse: Uint8Array): Uint8Array {
  const asn1 = forge.asn1.fromDer(Buffer.from(derResponse).toString('binary'));
  if (
    asn1.type !== forge.asn1.Type.SEQUENCE ||
    !Array.isArray(asn1.value) ||
    asn1.value.length < 2
  ) {
    throw new Error('Invalid RFC 3161 TimeStampResp structure.');
  }

  const statusInfo = asn1.value[0];
  if (
    !statusInfo ||
    statusInfo.type !== forge.asn1.Type.SEQUENCE ||
    !Array.isArray(statusInfo.value) ||
    statusInfo.value.length === 0
  ) {
    throw new Error('Missing PKIStatusInfo in TimeStampResp.');
  }

  const statusNode = statusInfo.value[0];
  const statusVal =
    statusNode && typeof statusNode.value === 'string' && statusNode.value.length > 0
      ? statusNode.value.charCodeAt(statusNode.value.length - 1)
      : -1;

  // 0 = granted, 1 = grantedWithMods
  if (statusVal !== 0 && statusVal !== 1) {
    throw new Error(`TSA rejected timestamp request with PKIStatus ${statusVal}.`);
  }

  const tokenNode = asn1.value[1];
  if (!tokenNode) {
    throw new Error('TimeStampResp did not include a TimeStampToken.');
  }

  const tokenDer = forge.asn1.toDer(tokenNode).getBytes();
  return new Uint8Array(Buffer.from(tokenDer, 'binary'));
}

/**
 * Requests an RFC 3161 timestamp token from a Time-Stamping Authority (TSA).
 */
export async function requestTimestamp(
  data: Uint8Array,
  options: TsaOptions,
): Promise<Uint8Array> {
  const hashAlgorithm = options.hashAlgorithm ?? 'SHA-256';
  const reqDer = buildTimeStampRequest(data, hashAlgorithm);
  const fetchFn = options.fetchImpl ?? fetch;

  const headers: Record<string, string> = {
    'Content-Type': 'application/timestamp-query',
    Accept: 'application/timestamp-reply',
    ...options.headers,
  };

  if (options.username !== undefined) {
    const creds = Buffer.from(
      `${options.username}:${options.password ?? ''}`,
    ).toString('base64');
    headers.Authorization = `Basic ${creds}`;
  }

  const response = await fetchFn(options.url, {
    method: 'POST',
    headers,
    body: Buffer.from(reqDer),
  });

  if (!response.ok) {
    throw new Error(
      `TSA HTTP error ${response.status} ${response.statusText} from ${options.url}.`,
    );
  }

  const respBytes = new Uint8Array(await response.arrayBuffer());
  return extractTimeStampToken(respBytes);
}
