import { DOMParser } from '@xmldom/xmldom';
import * as xadesjs from 'xadesjs';
import {
  FACTURAE_POLICY_V3_1,
  XADES_NAMESPACE,
  ensureCryptoEngine,
} from './xades.js';

export interface SignatureVerificationResult {
  valid: boolean;
  hasFacturaePolicy: boolean;
  policyIdentifier?: string;
  signerRole?: string;
  signingTime?: string;
  hasTimestamp: boolean;
  errors: string[];
}

function getFirstTextByNS(
  root: Element,
  namespace: string,
  localName: string,
): string | undefined {
  const list = root.getElementsByTagNameNS(namespace, localName);
  const el = list.item(0);
  const text = el?.textContent?.trim();
  return text && text.length > 0 ? text : undefined;
}

/**
 * Verifies an enveloped XAdES-EPES signature on a signed Facturae XML string
 * and inspects its Facturae policy, signer role, signing time, and optional timestamp.
 */
export async function verifyFacturaeSignature(
  signedXml: string,
): Promise<SignatureVerificationResult> {
  ensureCryptoEngine();

  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(signedXml, 'application/xml');
  const sigElements = xmlDoc.getElementsByTagNameNS(
    'http://www.w3.org/2000/09/xmldsig#',
    'Signature',
  );
  const sigEl = sigElements.item(0);

  if (!sigEl) {
    return {
      valid: false,
      hasFacturaePolicy: false,
      hasTimestamp: false,
      errors: ['No XMLDSig <Signature> element found in document.'],
    };
  }

  const policyIdentifier = getFirstTextByNS(
    sigEl as unknown as Element,
    XADES_NAMESPACE,
    'Identifier',
  );
  const signerRole = getFirstTextByNS(
    sigEl as unknown as Element,
    XADES_NAMESPACE,
    'ClaimedRole',
  );
  const signingTime = getFirstTextByNS(
    sigEl as unknown as Element,
    XADES_NAMESPACE,
    'SigningTime',
  );
  const hasTimestamp =
    sigEl.getElementsByTagNameNS(XADES_NAMESPACE, 'EncapsulatedTimeStamp')
      .length > 0;

  const hasFacturaePolicy =
    policyIdentifier === FACTURAE_POLICY_V3_1.identifier;

  const errors: string[] = [];
  let valid = false;

  try {
    const signedXmlObj = new xadesjs.SignedXml(xmlDoc as unknown as Document);
    signedXmlObj.LoadXml(sigEl as unknown as Element);
    valid = await signedXmlObj.Verify();
    if (!valid) {
      errors.push('Cryptographic signature or digest verification failed.');
    }
  } catch (err) {
    valid = false;
    errors.push(err instanceof Error ? err.message : String(err));
  }

  return {
    valid,
    hasFacturaePolicy,
    policyIdentifier,
    signerRole,
    signingTime,
    hasTimestamp,
    errors,
  };
}
