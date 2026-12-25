import { webcrypto } from 'node:crypto';
import {
  DOMImplementation,
  DOMParser,
  XMLSerializer,
  type Node as XmlDomNode,
} from '@xmldom/xmldom';
import * as xadesjs from 'xadesjs';
import * as xmlCore from 'xml-core';
import * as xmldsigjs from 'xmldsigjs';
import {
  extractPem,
  extractPkcs12,
  type ExtractedCertificateMaterial,
} from './pkcs12.js';
import { requestTimestamp, type TsaOptions } from './tsa.js';

export const XADES_NAMESPACE = 'http://uri.etsi.org/01903/v1.3.2#';

export const FACTURAE_POLICY_V3_1 = {
  identifier:
    'http://www.facturae.es/politica_de_firma_formato_facturae/politica_de_firma_formato_facturae_v3_1.pdf',
  description: 'Política de Firma FacturaE v3.1',
  hash: 'SHA-1' as const,
  digestValue: 'Ohixl6upD6av8N7pEvDABhEL6hM=',
};

export type FacturaeSignerRole = 'emisor' | 'receptor' | 'tercero';

export interface FacturaePolicyOptions {
  identifier: string;
  description?: string;
  hash: 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512';
  digestValue: string;
}

export interface Pkcs12Credentials {
  pkcs12: Uint8Array | Buffer;
  passphrase: string;
}

export interface PemCredentials {
  certPem: string;
  keyPem: string;
  passphrase?: string;
}

export type SignerCredentials = Pkcs12Credentials | PemCredentials;

export type SignFacturaeOptions = SignerCredentials & {
  /** Signer role claimed in XAdES-EPES (default: 'emisor'). */
  role?: FacturaeSignerRole;
  /** Signing timestamp (default: current UTC time). */
  signingTime?: Date;
  /** Signature and reference digest algorithm (default: 'SHA-256'). */
  hashAlgorithm?: 'SHA-256' | 'SHA-384' | 'SHA-512';
  /** Facturae signature policy (defaults to official Facturae v3.1 policy). */
  policy?: FacturaePolicyOptions;
  /** Optional RFC 3161 TSA configuration for adding a XAdES-T SignatureTimeStamp. */
  tsa?: TsaOptions;
};

let cryptoInitialized = false;

export function ensureCryptoEngine(): void {
  if (cryptoInitialized) return;
  xmlCore.setNodeDependencies({
    DOMParser: DOMParser as unknown as typeof window.DOMParser,
    XMLSerializer: XMLSerializer as unknown as typeof window.XMLSerializer,
    DOMImplementation:
      DOMImplementation as unknown as typeof window.DOMImplementation,
  });
  const subtleCrypto = webcrypto as unknown as Crypto;
  xadesjs.Application.setEngine('NodeJS', subtleCrypto);
  xmldsigjs.Application.setEngine('NodeJS', subtleCrypto);
  cryptoInitialized = true;
}

function isPkcs12Credentials(
  creds: SignerCredentials,
): creds is Pkcs12Credentials {
  return 'pkcs12' in creds;
}

function resolveMaterial(
  creds: SignerCredentials,
): ExtractedCertificateMaterial {
  if (isPkcs12Credentials(creds)) {
    return extractPkcs12(creds.pkcs12, creds.passphrase);
  }
  return extractPem(creds.certPem, creds.keyPem, creds.passphrase);
}

/**
 * Signs a Facturae 3.2.2 or 3.2.1 XML document with an enveloped XAdES-EPES signature
 * using the official Facturae v3.1 signature policy, and optionally attaches an
 * RFC 3161 TSA timestamp (XAdES-T).
 */
export async function signFacturaeXml(
  xml: string,
  options: SignFacturaeOptions,
): Promise<string> {
  ensureCryptoEngine();

  const material = resolveMaterial(options);
  const hashAlgorithm = options.hashAlgorithm ?? 'SHA-256';
  const role = options.role ?? 'emisor';
  const signingTime = options.signingTime ?? new Date();
  const policy = options.policy ?? FACTURAE_POLICY_V3_1;

  const signingAlgorithm: RsaHashedImportParams = {
    name: 'RSASSA-PKCS1-v1_5',
    hash: { name: hashAlgorithm },
  };

  const cryptoKey = await webcrypto.subtle.importKey(
    'pkcs8',
    material.privateKeyPkcs8Der,
    signingAlgorithm,
    false,
    ['sign'],
  );

  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xml, 'application/xml');
  if (!xmlDoc.documentElement) {
    throw new Error('Failed to parse Facturae XML document for signing.');
  }

  const signedXml = new xadesjs.SignedXml();
  await signedXml.Sign(
    signingAlgorithm,
    cryptoKey as unknown as CryptoKey,
    xmlDoc as unknown as Document,
    {
      keyValue: undefined,
      references: [
        {
          hash: hashAlgorithm,
          transforms: ['enveloped'],
        },
      ],
      x509: material.certificateChainBase64,
      signingCertificate: {
        certificate: material.certificateBase64,
        digestAlgorithm: hashAlgorithm,
      },
      signingTime: {
        value: signingTime,
      },
      signerRole: {
        claimed: [role],
      },
      policy: {
        identifier: {
          value: policy.identifier,
          description: policy.description,
        },
        hash: policy.hash,
        digestValue: policy.digestValue,
      },
    },
  );

  const signatureEl = signedXml.GetXml();
  if (!signatureEl) {
    throw new Error('Failed to generate XAdES-EPES signature XML element.');
  }

  // Optional RFC 3161 TSA timestamp (XAdES-T)
  if (options.tsa) {
    const sigValElements = signatureEl.getElementsByTagNameNS(
      'http://www.w3.org/2000/09/xmldsig#',
      'SignatureValue',
    );
    const sigValEl = sigValElements.item(0);
    if (!sigValEl) {
      throw new Error('Unable to locate SignatureValue element for timestamping.');
    }

    const serializer = new XMLSerializer();
    const sigValBytes = new TextEncoder().encode(
      serializer.serializeToString(sigValEl as unknown as XmlDomNode),
    );
    const tokenDer = await requestTimestamp(sigValBytes, options.tsa);
    const tokenBase64 = Buffer.from(tokenDer).toString('base64');

    const qpElements = signatureEl.getElementsByTagNameNS(
      XADES_NAMESPACE,
      'QualifyingProperties',
    );
    const qpEl = qpElements.item(0);
    if (qpEl && qpEl.ownerDocument) {
      const ownerDoc = qpEl.ownerDocument;
      const unsignedProps = ownerDoc.createElementNS(
        XADES_NAMESPACE,
        'xades:UnsignedProperties',
      );
      const unsignedSigProps = ownerDoc.createElementNS(
        XADES_NAMESPACE,
        'xades:UnsignedSignatureProperties',
      );
      const sigTimeStamp = ownerDoc.createElementNS(
        XADES_NAMESPACE,
        'xades:SignatureTimeStamp',
      );
      const c14nMethod = ownerDoc.createElementNS(
        'http://www.w3.org/2000/09/xmldsig#',
        'ds:CanonicalizationMethod',
      );
      c14nMethod.setAttribute(
        'Algorithm',
        'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
      );
      const encapsulated = ownerDoc.createElementNS(
        XADES_NAMESPACE,
        'xades:EncapsulatedTimeStamp',
      );
      encapsulated.textContent = tokenBase64;

      sigTimeStamp.appendChild(c14nMethod);
      sigTimeStamp.appendChild(encapsulated);
      unsignedSigProps.appendChild(sigTimeStamp);
      unsignedProps.appendChild(unsignedSigProps);
      qpEl.appendChild(unsignedProps);
    }
  }

  const importedSig = xmlDoc.importNode(
    signatureEl as unknown as XmlDomNode,
    true,
  );
  xmlDoc.documentElement.appendChild(importedSig);

  const serializer = new XMLSerializer();
  return serializer.serializeToString(xmlDoc);
}
