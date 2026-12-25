import {
  TAX_TYPE_CODES,
  createFacturae,
  generateSelfSignedTestPkcs12,
  signFacturaeXml,
  verifyFacturaeSignature,
} from '../src/index.js';

async function main(): Promise<void> {
  const xml = createFacturae('3.2.2')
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
      corporateName: 'Cliente Corporativo S.A.',
      address: {
        address: 'Paseo de la Castellana 100',
        postCode: '28046',
        town: 'Madrid',
        province: 'Madrid',
      },
    })
    .addInvoice({
      number: '2026-0001',
      issueDate: '2026-03-15',
      lines: [
        {
          description: 'Licencia anual Facturae',
          quantity: 1,
          unitPriceWithoutTax: 100,
          taxes: [{ taxTypeCode: TAX_TYPE_CODES.IVA, taxRate: 21 }],
        },
      ],
    })
    .toXml();

  // In production, read your qualified FNMT / CAMERFIRMA .p12/.pfx file from disk:
  // const p12 = await readFile('/path/to/certificate.p12');
  const testCert = generateSelfSignedTestPkcs12({
    commonName: 'Demo Test Signer',
    organization: 'Acme España S.L.',
    passphrase: 'demo-test-password',
  });

  const signedXml = await signFacturaeXml(xml, {
    pkcs12: testCert.p12,
    passphrase: testCert.passphrase,
    role: 'emisor',
  });

  const verification = await verifyFacturaeSignature(signedXml);
  console.log('Signature verified:', verification);
  console.log('Signed XML length:', signedXml.length);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
