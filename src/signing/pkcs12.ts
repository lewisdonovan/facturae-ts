import forge from 'node-forge';

export interface ExtractedCertificateMaterial {
  privateKeyPem: string;
  privateKeyPkcs8Der: Uint8Array;
  certificatePem: string;
  certificateBase64: string;
  certificateChainBase64: string[];
  publicKeyPem: string;
  subject: string;
  issuer: string;
  serialNumber: string;
  notBefore: Date;
  notAfter: Date;
}

function formatAttributes(
  attributes: forge.pki.CertificateField[],
): string {
  return attributes
    .map((attr) => `${attr.shortName ?? attr.name}=${String(attr.value ?? '')}`)
    .join(', ');
}

function certToBase64Der(cert: forge.pki.Certificate): string {
  const asn1 = forge.pki.certificateToAsn1(cert);
  const derBytes = forge.asn1.toDer(asn1).getBytes();
  return Buffer.from(derBytes, 'binary').toString('base64');
}

function privateKeyToPkcs8Der(privateKey: forge.pki.PrivateKey): Uint8Array {
  const rsaAsn1 = forge.pki.privateKeyToAsn1(privateKey);
  const pkcs8Asn1 = forge.pki.wrapRsaPrivateKey(rsaAsn1);
  const derBytes = forge.asn1.toDer(pkcs8Asn1).getBytes();
  return new Uint8Array(Buffer.from(derBytes, 'binary'));
}

function buildMaterial(
  privateKey: forge.pki.rsa.PrivateKey,
  leafCert: forge.pki.Certificate,
  allCerts: forge.pki.Certificate[],
): ExtractedCertificateMaterial {
  const leafBase64 = certToBase64Der(leafCert);
  const chainBase64 = [
    leafBase64,
    ...allCerts
      .filter((c) => c !== leafCert)
      .map((c) => certToBase64Der(c)),
  ];

  return {
    privateKeyPem: forge.pki.privateKeyToPem(privateKey),
    privateKeyPkcs8Der: privateKeyToPkcs8Der(privateKey),
    certificatePem: forge.pki.certificateToPem(leafCert),
    certificateBase64: leafBase64,
    certificateChainBase64: chainBase64,
    publicKeyPem: forge.pki.publicKeyToPem(leafCert.publicKey),
    subject: formatAttributes(leafCert.subject.attributes),
    issuer: formatAttributes(leafCert.issuer.attributes),
    serialNumber: leafCert.serialNumber,
    notBefore: leafCert.validity.notBefore,
    notAfter: leafCert.validity.notAfter,
  };
}

/**
 * Extracts private key and X.509 certificate material from a PKCS#12 (.p12 / .pfx) buffer.
 */
export function extractPkcs12(
  p12Data: Uint8Array | Buffer,
  passphrase: string,
): ExtractedCertificateMaterial {
  const binaryStr = Buffer.from(p12Data).toString('binary');
  const p12Asn1 = forge.asn1.fromDer(binaryStr);
  const p12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1, passphrase);

  const shroudedOid = forge.pki.oids.pkcs8ShroudedKeyBag as string;
  const keyBagOid = forge.pki.oids.keyBag as string;
  const certBagOid = forge.pki.oids.certBag as string;

  const shroudedBags =
    p12.getBags({ bagType: shroudedOid })[shroudedOid] ?? [];
  const plainKeyBags =
    p12.getBags({ bagType: keyBagOid })[keyBagOid] ?? [];
  const keyBag = shroudedBags[0] ?? plainKeyBags[0];

  if (!keyBag?.key) {
    throw new Error('No private key found in PKCS#12 container.');
  }

  const certBags =
    p12.getBags({ bagType: certBagOid })[certBagOid] ?? [];
  const certs = certBags
    .map((bag) => bag.cert)
    .filter((cert): cert is forge.pki.Certificate => cert !== undefined);

  if (certs.length === 0) {
    throw new Error('No X.509 certificate found in PKCS#12 container.');
  }

  const privateKey = keyBag.key as forge.pki.rsa.PrivateKey;
  // Match leaf certificate to private key modulus when multiple certs are present
  const privateModulus = privateKey.n?.toString(16);
  const matchedCert =
    certs.find((cert) => {
      const pub = cert.publicKey as forge.pki.rsa.PublicKey;
      return pub.n && privateModulus && pub.n.toString(16) === privateModulus;
    }) ?? certs[0]!;

  return buildMaterial(privateKey, matchedCert, certs);
}

/**
 * Extracts private key and X.509 certificate material from PEM strings.
 */
export function extractPem(
  certPem: string,
  keyPem: string,
  passphrase?: string,
): ExtractedCertificateMaterial {
  const cert = forge.pki.certificateFromPem(certPem);
  const privateKey = (
    passphrase
      ? forge.pki.decryptRsaPrivateKey(keyPem, passphrase)
      : forge.pki.privateKeyFromPem(keyPem)
  ) as forge.pki.rsa.PrivateKey | null;

  if (!privateKey) {
    throw new Error(
      'Unable to parse or decrypt private key PEM. Verify the key and passphrase.',
    );
  }

  return buildMaterial(privateKey, cert, [cert]);
}

export interface SelfSignedCertOptions {
  commonName?: string;
  organization?: string;
  countryName?: string;
  passphrase?: string;
  validityDays?: number;
  keySize?: number;
}

export interface GeneratedTestCertificate {
  p12: Buffer;
  passphrase: string;
  certificatePem: string;
  privateKeyPem: string;
}

/**
 * Generates a self-signed RSA certificate and PKCS#12 bundle for local development and tests.
 * Never use self-signed certificates for legally binding production invoices.
 */
export function generateSelfSignedTestPkcs12(
  options?: SelfSignedCertOptions,
): GeneratedTestCertificate {
  const keySize = options?.keySize ?? 2048;
  const passphrase = options?.passphrase ?? 'test-passphrase';
  const validityDays = options?.validityDays ?? 365;
  const commonName = options?.commonName ?? 'Facturae Test Signer';
  const organization = options?.organization ?? 'Acme Test S.L.';
  const countryName = options?.countryName ?? 'ES';

  const keys = forge.pki.rsa.generateKeyPair(keySize);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = '01';
  cert.validity.notBefore = new Date(Date.now() - 60_000);
  cert.validity.notAfter = new Date(
    Date.now() + validityDays * 24 * 60 * 60 * 1000,
  );

  const attrs = [
    { name: 'commonName', value: commonName },
    { name: 'organizationName', value: organization },
    { name: 'countryName', value: countryName },
  ];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.setExtensions([
    { name: 'basicConstraints', cA: false },
    {
      name: 'keyUsage',
      digitalSignature: true,
      nonRepudiation: true,
    },
  ]);
  cert.sign(keys.privateKey, forge.md.sha256.create());

  const p12Asn1 = forge.pkcs12.toPkcs12Asn1(
    keys.privateKey,
    [cert],
    passphrase,
    { algorithm: '3des' },
  );
  const p12Der = forge.asn1.toDer(p12Asn1).getBytes();

  return {
    p12: Buffer.from(p12Der, 'binary'),
    passphrase,
    certificatePem: forge.pki.certificateToPem(cert),
    privateKeyPem: forge.pki.privateKeyToPem(keys.privateKey),
  };
}
