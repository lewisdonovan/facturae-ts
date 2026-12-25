import { DOMParser } from '@xmldom/xmldom';
import forge from 'node-forge';
import { describe, expect, it } from 'vitest';
import { SignedXml as XmlCryptoSignedXml } from 'xml-crypto';
import {
  FACTURAE_POLICY_V3_1,
  buildTimeStampRequest,
  createFacturae,
  extractPem,
  extractPkcs12,
  extractTimeStampToken,
  generateSelfSignedTestPkcs12,
  signFacturaeXml,
  validateXmlAgainstXsd,
  verifyFacturaeSignature,
} from '../src/index.js';

function createSampleXml(version: '3.2.2' | '3.2.1' = '3.2.2'): string {
  return createFacturae(version)
    .seller({
      personType: 'J',
      residenceType: 'R',
      taxId: 'B12345674',
      corporateName: 'Acme España S.L.',
      address: {
        address: 'Calle Gran Vía 1',
        postCode: '28013',
        town: 'Madrid',
        province: 'Madrid',
      },
    })
    .buyer({
      personType: 'J',
      residenceType: 'R',
      taxId: 'A28015865',
      corporateName: 'Cliente S.A.',
      address: {
        address: 'Paseo de la Castellana 100',
        postCode: '28046',
        town: 'Madrid',
        province: 'Madrid',
      },
    })
    .addInvoice({
      number: '2026-SIGN-01',
      issueDate: '2026-08-01',
      lines: [
        {
          description: 'Servicio de firma electrónica',
          quantity: 1,
          unitPriceWithoutTax: 100,
          taxes: [{ taxRate: 21 }],
        },
      ],
    })
    .toXml();
}

function buildMockTimeStampResp(statusCode: number): Uint8Array {
  // Minimal valid DER TimeStampResp ::= SEQUENCE { PKIStatusInfo, TimeStampToken }
  const statusInfo = forge.asn1.create(
    forge.asn1.Class.UNIVERSAL,
    forge.asn1.Type.SEQUENCE,
    true,
    [
      forge.asn1.create(
        forge.asn1.Class.UNIVERSAL,
        forge.asn1.Type.INTEGER,
        false,
        String.fromCharCode(statusCode),
      ),
    ],
  );
  const dummyToken = forge.asn1.create(
    forge.asn1.Class.UNIVERSAL,
    forge.asn1.Type.SEQUENCE,
    true,
    [
      forge.asn1.create(
        forge.asn1.Class.UNIVERSAL,
        forge.asn1.Type.OID,
        false,
        forge.asn1.oidToDer('1.2.840.113549.1.7.2').getBytes(), // signedData
      ),
    ],
  );
  const resp = forge.asn1.create(
    forge.asn1.Class.UNIVERSAL,
    forge.asn1.Type.SEQUENCE,
    true,
    [statusInfo, dummyToken],
  );
  return new Uint8Array(
    Buffer.from(forge.asn1.toDer(resp).getBytes(), 'binary'),
  );
}

function verifyWithXmlCrypto(signedXml: string, certPem: string): boolean {
  const doc = new DOMParser().parseFromString(signedXml, 'application/xml');
  const sigNodes = doc.getElementsByTagNameNS(
    'http://www.w3.org/2000/09/xmldsig#',
    'Signature',
  );
  const sigNode = sigNodes.item(0);
  if (!sigNode) return false;

  const verifier = new XmlCryptoSignedXml({ publicCert: certPem });
  verifier.loadSignature(sigNode as unknown as Node);
  return verifier.checkSignature(signedXml);
}

describe('PKCS#12 extraction and XAdES-EPES signing', () => {
  const testCert = generateSelfSignedTestPkcs12({
    commonName: 'Facturae Unit Test',
    organization: 'Acme Test S.L.',
    passphrase: 'unit-test-secret',
  });

  it('extracts private key and certificate metadata from PKCS#12 and PEM', () => {
    const p12Mat = extractPkcs12(testCert.p12, testCert.passphrase);
    expect(p12Mat.subject).toContain('CN=Facturae Unit Test');
    expect(p12Mat.certificateBase64.length).toBeGreaterThan(100);
    expect(p12Mat.privateKeyPkcs8Der.byteLength).toBeGreaterThan(100);

    const pemMat = extractPem(testCert.certificatePem, testCert.privateKeyPem);
    expect(pemMat.certificateBase64).toBe(p12Mat.certificateBase64);
  });

  it('signs Facturae 3.2.2 with XAdES-EPES policy, validates against XSD, and passes independent verification', async () => {
    const xml = createSampleXml('3.2.2');
    const signedXml = await signFacturaeXml(xml, {
      pkcs12: testCert.p12,
      passphrase: testCert.passphrase,
      signingTime: new Date('2026-08-01T12:00:00Z'),
    });

    expect(signedXml).toContain(FACTURAE_POLICY_V3_1.identifier);
    expect(signedXml).toContain(FACTURAE_POLICY_V3_1.digestValue);
    expect(signedXml).toContain('<xades:ClaimedRole>emisor</xades:ClaimedRole>');

    // 1. Verify with library verifier (xadesjs)
    const verifyResult = await verifyFacturaeSignature(signedXml);
    expect(verifyResult.valid).toBe(true);
    expect(verifyResult.hasFacturaePolicy).toBe(true);
    expect(verifyResult.policyIdentifier).toBe(FACTURAE_POLICY_V3_1.identifier);
    expect(verifyResult.signerRole).toBe('emisor');
    expect(verifyResult.hasTimestamp).toBe(false);
    expect(verifyResult.errors).toEqual([]);

    // 2. Verify with independent XMLDSig library (xml-crypto)
    expect(verifyWithXmlCrypto(signedXml, testCert.certificatePem)).toBe(true);

    // 3. Validate signed XML against official Facturae 3.2.2 XSD
    const xsdResult = await validateXmlAgainstXsd(signedXml, '3.2.2');
    expect(xsdResult.valid).toBe(true);
    expect(xsdResult.errors).toEqual([]);
  });

  it('signs Facturae 3.2.1 from PEM credentials with custom role and validates against 3.2.1 XSD', async () => {
    const xml = createSampleXml('3.2.1');
    const signedXml = await signFacturaeXml(xml, {
      certPem: testCert.certificatePem,
      keyPem: testCert.privateKeyPem,
      role: 'tercero',
    });

    const verifyResult = await verifyFacturaeSignature(signedXml);
    expect(verifyResult.valid).toBe(true);
    expect(verifyResult.signerRole).toBe('tercero');
    expect(verifyWithXmlCrypto(signedXml, testCert.certificatePem)).toBe(true);

    const xsdResult = await validateXmlAgainstXsd(signedXml, '3.2.1');
    expect(xsdResult.valid).toBe(true);
  });

  it('detects tampering after signing in both xadesjs and xml-crypto', async () => {
    const xml = createSampleXml('3.2.2');
    const signedXml = await signFacturaeXml(xml, {
      pkcs12: testCert.p12,
      passphrase: testCert.passphrase,
    });

    const tamperedXml = signedXml.replace(
      '<InvoiceTotal>121.00</InvoiceTotal>',
      '<InvoiceTotal>999.00</InvoiceTotal>',
    );

    const verifyResult = await verifyFacturaeSignature(tamperedXml);
    expect(verifyResult.valid).toBe(false);
    expect(verifyWithXmlCrypto(tamperedXml, testCert.certificatePem)).toBe(
      false,
    );
  });

  it('attaches an RFC 3161 TSA timestamp (XAdES-T) using a mocked TSA endpoint', async () => {
    const xml = createSampleXml('3.2.2');
    let capturedContentType = '';
    let capturedAuth = '';
    let capturedBodyLen = 0;

    const mockRespBytes = buildMockTimeStampResp(0);
    const mockFetch: typeof fetch = async (_url, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      capturedContentType = headers['Content-Type'] ?? '';
      capturedAuth = headers.Authorization ?? '';
      capturedBodyLen =
        init?.body instanceof Uint8Array ? init.body.byteLength : 0;
      return new Response(Buffer.from(mockRespBytes), {
        status: 200,
        headers: { 'Content-Type': 'application/timestamp-reply' },
      });
    };

    const signedXml = await signFacturaeXml(xml, {
      pkcs12: testCert.p12,
      passphrase: testCert.passphrase,
      tsa: {
        url: 'https://tsa.example.test/rfc3161',
        username: 'user',
        password: 'secret',
        fetchImpl: mockFetch,
      },
    });

    expect(capturedContentType).toBe('application/timestamp-query');
    expect(capturedAuth).toMatch(/^Basic /);
    expect(capturedBodyLen).toBeGreaterThan(40);
    expect(signedXml).toContain('SignatureTimeStamp');
    expect(signedXml).toContain('EncapsulatedTimeStamp');

    const verifyResult = await verifyFacturaeSignature(signedXml);
    expect(verifyResult.valid).toBe(true);
    expect(verifyResult.hasTimestamp).toBe(true);

    const xsdResult = await validateXmlAgainstXsd(signedXml, '3.2.2');
    expect(xsdResult.valid).toBe(true);
  });

  it('builds valid RFC 3161 requests and rejects error TSA responses', async () => {
    const req = buildTimeStampRequest(new Uint8Array([1, 2, 3]), 'SHA-256');
    expect(req.byteLength).toBeGreaterThan(40);

    const rejectedResp = buildMockTimeStampResp(2); // rejection
    expect(() => extractTimeStampToken(rejectedResp)).toThrow(/PKIStatus 2/);

    // Invalid DER structure
    const badSeq = forge.asn1.toDer(
      forge.asn1.create(
        forge.asn1.Class.UNIVERSAL,
        forge.asn1.Type.SEQUENCE,
        true,
        [],
      ),
    );
    expect(() =>
      extractTimeStampToken(new Uint8Array(Buffer.from(badSeq.getBytes(), 'binary'))),
    ).toThrow(/Invalid RFC 3161 TimeStampResp/);

    // TSA HTTP 500 error
    await expect(
      signFacturaeXml(createSampleXml('3.2.2'), {
        pkcs12: testCert.p12,
        passphrase: testCert.passphrase,
        tsa: {
          url: 'https://tsa.example.test/fail',
          fetchImpl: async () => new Response('fail', { status: 500, statusText: 'Internal Server Error' }),
        },
      }),
    ).rejects.toThrow(/TSA HTTP error 500/);
  });

  it('rejects invalid PEM credentials', () => {
    const encryptedPem = forge.pki.encryptRsaPrivateKey(
      forge.pki.privateKeyFromPem(testCert.privateKeyPem),
      'correct-pass',
    );
    expect(() =>
      extractPem(testCert.certificatePem, encryptedPem, 'wrong-pass'),
    ).toThrow(/Unable to parse or decrypt private key PEM/);
  });

  it('returns invalid result when verifying unsigned XML', async () => {
    const unsigned = createSampleXml('3.2.2');
    const result = await verifyFacturaeSignature(unsigned);
    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain('No XMLDSig <Signature>');
  });
});
