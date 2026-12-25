import { describe, expect, it } from 'vitest';
import {
  ADMIN_CENTRE_ROLES,
  FACTURAE_VERSIONS,
  PAYMENT_MEANS,
  TAX_TYPE_CODES,
  UNIT_OF_MEASURE,
  buildFacturae,
  createFacturae,
  detectSchemaVersion,
  getSchemaPath,
  toFacturaeXml,
  validateXmlAgainstXsd,
  type LegalEntityPartyInput,
} from '../src/index.js';

const spanishCompanySeller: LegalEntityPartyInput = {
  personType: 'J',
  residenceType: 'R',
  taxId: 'B12345674',
  corporateName: 'Acme España S.L.',
  tradeName: 'Acme & Co <Tech>',
  registrationData: {
    book: '1',
    registerOfCompaniesLocation: 'Madrid',
    sheet: 'M-123456',
    folio: '42',
    section: '8',
    volume: '1234',
  },
  address: {
    address: 'Calle Gran Vía 1',
    postCode: '28013',
    town: 'Madrid',
    province: 'Madrid',
    countryCode: 'ESP',
  },
  contactDetails: {
    telephone: '+34910000000',
    electronicMail: 'facturacion@acme.example',
    webAddress: 'https://acme.example',
  },
};

const spanishCompanyBuyer: LegalEntityPartyInput = {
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
};

describe('Facturae builder and XML generation', () => {
  it('exports supported versions and resolves bundled XSD paths', () => {
    expect(FACTURAE_VERSIONS).toEqual(['3.2.1', '3.2.2']);
    expect(getSchemaPath('3.2.2')).toMatch(/Facturaev3_2_2\.xsd$/);
    expect(getSchemaPath('3.2.1')).toMatch(/Facturaev3_2_1\.xsd$/);
  });

  it('builds a simple 3.2.2 invoice and validates against official XSD', async () => {
    const doc = createFacturae('3.2.2')
      .seller(spanishCompanySeller)
      .buyer(spanishCompanyBuyer)
      .addInvoice({
        number: '2026-0001',
        seriesCode: 'A',
        issueDate: '2026-03-15',
        invoiceDescription: 'Servicios de desarrollo software',
        lines: [
          {
            description: 'Consultoría TypeScript',
            quantity: 10,
            unitOfMeasure: UNIT_OF_MEASURE.HOURS,
            unitPriceWithoutTax: 100,
            taxes: [{ taxTypeCode: TAX_TYPE_CODES.IVA, taxRate: 21 }],
          },
        ],
        paymentDetails: [
          {
            dueDate: '2026-04-15',
            paymentMeans: PAYMENT_MEANS.CREDIT_TRANSFER,
            accountToBeCredited: {
              iban: 'ES9121000418450200051332',
              bic: 'CAIXESBBXXX',
            },
          },
        ],
      })
      .build();

    expect(doc.schemaVersion).toBe('3.2.2');
    expect(doc.modality).toBe('I');
    expect(doc.batch.invoicesCount).toBe(1);
    expect(doc.batch.totalInvoicesAmount).toBe(1210);
    expect(doc.invoices[0]?.paymentDetails[0]?.amount).toBe(1210);

    const xml = toFacturaeXml(doc);
    expect(xml).toContain('Acme &amp; Co &lt;Tech&gt;');
    expect(detectSchemaVersion(xml)).toBe('3.2.2');

    const validation = await validateXmlAgainstXsd(xml);
    expect(validation).toEqual({
      valid: true,
      schemaVersion: '3.2.2',
      errors: [],
    });
  });

  it('builds a Facturae 3.2.1 invoice omitting 3.2.2-only elements and validates against 3.2.1 XSD', async () => {
    const xml = createFacturae('3.2.1')
      .seller(spanishCompanySeller)
      .buyer(spanishCompanyBuyer)
      .addInvoice({
        number: '2026-0002',
        issueDate: '2026-03-16',
        invoiceDescription: 'Should be omitted in 3.2.1',
        receiverContractReference: 'CTR-999',
        lines: [
          {
            description: 'Licencia anual',
            quantity: 1,
            unitPriceWithoutTax: 500,
            taxes: [{ taxRate: 21 }],
          },
        ],
      })
      .toXml({ pretty: false });

    expect(xml).not.toContain('<InvoiceDescription>');
    expect(xml).not.toContain('<ReceiverContractReference>');
    expect(detectSchemaVersion(xml)).toBe('3.2.1');

    const validation = await validateXmlAgainstXsd(xml, '3.2.1');
    expect(validation.valid).toBe(true);
    expect(validation.errors).toEqual([]);
  });

  it('supports individual parties (autónomos), IRPF withholding, IGIC, and recargo de equivalencia', async () => {
    const doc = buildFacturae({
      seller: {
        personType: 'F',
        residenceType: 'R',
        taxId: '12345678Z',
        name: 'María',
        firstSurname: 'García',
        secondSurname: 'López',
        address: {
          address: 'Calle Triana 12',
          postCode: '35002',
          town: 'Las Palmas de Gran Canaria',
          province: 'Las Palmas',
        },
      },
      buyer: spanishCompanyBuyer,
      invoices: [
        {
          number: '101',
          issueDate: '2026-04-01',
          lines: [
            {
              description: 'Diseño gráfico (con IRPF 15%)',
              quantity: 1,
              unitPriceWithoutTax: 1000,
              taxes: [{ taxTypeCode: TAX_TYPE_CODES.IGIC, taxRate: 7 }],
              taxesWithheld: [{ taxTypeCode: TAX_TYPE_CODES.IRPF, taxRate: 15 }],
            },
            {
              description: 'Material con recargo de equivalencia',
              quantity: 2,
              unitPriceWithoutTax: 50,
              taxes: [
                {
                  taxTypeCode: TAX_TYPE_CODES.IVA,
                  taxRate: 21,
                  equivalenceSurcharge: 5.2,
                },
              ],
            },
          ],
        },
      ],
    });

    const inv = doc.invoices[0]!;
    expect(inv.totals.totalGrossAmount).toBe(1100);
    // IGIC 7% on 1000 = 70; IVA 21% on 100 = 21 + Recargo 5.2% on 100 = 5.2 => 96.2
    expect(inv.totals.totalTaxOutputs).toBe(96.2);
    // IRPF 15% on 1000 = 150
    expect(inv.totals.totalTaxesWithheld).toBe(150);
    // 1100 + 96.2 - 150 = 1046.2
    expect(inv.totals.invoiceTotal).toBe(1046.2);

    const xml = toFacturaeXml(doc);
    const validation = await validateXmlAgainstXsd(xml);
    expect(validation.valid).toBe(true);
  });

  it('supports overseas parties and FACe DIR3 administrative centres', async () => {
    const xml = createFacturae('3.2.2')
      .seller(spanishCompanySeller)
      .buyer({
        personType: 'J',
        residenceType: 'U',
        taxId: 'FR12345678901',
        corporateName: 'Société Exemple SAS',
        address: {
          address: '10 Rue de Rivoli',
          postCodeAndTown: '75001 Paris',
          province: 'Île-de-France',
          countryCode: 'FRA',
        },
        administrativeCentres: [
          {
            centreCode: 'L01280796',
            roleTypeCode: ADMIN_CENTRE_ROLES.FISCAL_OFFICE,
            name: 'Oficina Contable',
            address: {
              address: 'Plaza Mayor 1',
              postCode: '28012',
              town: 'Madrid',
              province: 'Madrid',
            },
          },
          {
            centreCode: 'LA0000001',
            roleTypeCode: ADMIN_CENTRE_ROLES.MANAGING_BODY,
            name: 'Órgano Gestor',
            address: {
              address: 'Plaza Mayor 1',
              postCode: '28012',
              town: 'Madrid',
              province: 'Madrid',
            },
          },
        ],
      })
      .addInvoice({
        number: 'EU-001',
        issueDate: '2026-05-01',
        language: 'en',
        lines: [
          {
            description: 'Intra-community SaaS subscription',
            quantity: 1,
            unitPriceWithoutTax: 250,
            taxes: [{ taxTypeCode: TAX_TYPE_CODES.IVA, taxRate: 0 }],
          },
        ],
        legalLiterals: ['Operación exenta por inversión del sujeto pasivo.'],
      })
      .toXml();

    const validation = await validateXmlAgainstXsd(xml);
    expect(validation.valid).toBe(true);
  });

  it('supports line and general discounts, charges, subsidies, payments on account, and attachments', async () => {
    const doc = createFacturae('3.2.2')
      .seller(spanishCompanySeller)
      .buyer(spanishCompanyBuyer)
      .addInvoice({
        number: 'DISC-01',
        issueDate: '2026-06-10',
        lines: [
          {
            description: 'Servidor dedicado',
            quantity: 2,
            unitPriceWithoutTax: 500,
            discounts: [{ reason: 'Descuento volumen', rate: 10 }], // -100
            charges: [{ reason: 'Instalación', amount: 50 }], // +50 => gross 950
            taxes: [{ taxTypeCode: TAX_TYPE_CODES.IVA, taxRate: 21 }],
            deliveryNotes: [
              { deliveryNoteNumber: 'ALB-01', deliveryNoteDate: '2026-06-09' },
            ],
            articleCode: 'SRV-001',
          },
        ],
        generalDiscounts: [{ reason: 'Pronto pago', rate: 5 }], // -47.50
        generalSurcharges: [{ reason: 'Seguro envío', amount: 17.5 }], // +17.50 => before taxes 920.00
        subsidies: [{ description: 'Kit Digital', amount: 100 }],
        paymentsOnAccount: [{ date: '2026-06-01', amount: 200 }],
        amountsWithheld: { reason: 'Garantía obra', rate: 5, amount: 46 },
        totalFinancialExpenses: 10,
        additionalData: {
          relatedInvoice: 'PREV-001',
          invoiceAdditionalInformation: 'Pedido #42',
          attachments: [
            {
              data: new TextEncoder().encode('%PDF-1.4 fake test pdf'),
              format: 'pdf',
              description: 'Albarán firmado',
            },
          ],
        },
      })
      .build();

    const totals = doc.invoices[0]!.totals;
    expect(totals.totalGrossAmount).toBe(950);
    expect(totals.totalGeneralDiscounts).toBe(47.5);
    expect(totals.totalGeneralSurcharges).toBe(17.5);
    expect(totals.totalGrossAmountBeforeTaxes).toBe(920);
    expect(totals.totalTaxOutputs).toBe(193.2); // 21% of 920
    expect(totals.invoiceTotal).toBe(1113.2);
    // 1113.2 - 100 (subsidy) - 200 (on account) + 10 (financial) = 823.2
    expect(totals.totalOutstandingAmount).toBe(823.2);
    // 823.2 - 46 (withheld) = 777.2
    expect(totals.totalExecutableAmount).toBe(777.2);

    const xml = toFacturaeXml(doc);
    const validation = await validateXmlAgainstXsd(xml);
    expect(validation.valid).toBe(true);
  });

  it('supports corrective invoices (rectificativas) in both 3.2.2 and 3.2.1', async () => {
    const correctiveInvoice = {
      number: 'R-2026-0001',
      seriesCode: 'R',
      issueDate: '2026-07-01',
      corrective: {
        invoiceNumber: '2026-0001',
        invoiceSeriesCode: 'A',
        reasonCode: '16' as const,
        taxPeriod: {
          startDate: '2026-03-01',
          endDate: '2026-03-31',
        },
        correctionMethod: '02' as const,
        additionalReasonDescription: 'Ajuste de base imponible por devolución',
        invoiceIssueDate: '2026-03-15',
      },
      lines: [
        {
          description: 'Devolución parcial',
          quantity: 1,
          unitPriceWithoutTax: -200,
          taxes: [{ taxRate: 21 }],
        },
      ],
    };

    const xml322 = createFacturae('3.2.2')
      .seller(spanishCompanySeller)
      .buyer(spanishCompanyBuyer)
      .addInvoice(correctiveInvoice)
      .toXml();
    expect(xml322).toContain('<InvoiceClass>OR</InvoiceClass>');
    expect(xml322).toContain('<InvoiceIssueDate>2026-03-15</InvoiceIssueDate>');
    expect((await validateXmlAgainstXsd(xml322, '3.2.2')).valid).toBe(true);

    const xml321 = createFacturae('3.2.1')
      .seller(spanishCompanySeller)
      .buyer(spanishCompanyBuyer)
      .addInvoice(correctiveInvoice)
      .toXml();
    expect(xml321).not.toContain('<InvoiceIssueDate>');
    expect((await validateXmlAgainstXsd(xml321, '3.2.1')).valid).toBe(true);
  });

  it('supports multi-invoice batches (Modality L) and sums batch totals', async () => {
    const doc = createFacturae('3.2.2')
      .batchIdentifier('BATCH-2026-Q1')
      .seller(spanishCompanySeller)
      .buyer(spanishCompanyBuyer)
      .addInvoices([
        {
          number: '001',
          issueDate: '2026-01-31',
          lines: [
            {
              description: 'Enero',
              quantity: 1,
              unitPriceWithoutTax: 100,
              taxes: [{ taxRate: 21 }],
            },
          ],
        },
        {
          number: '002',
          issueDate: '2026-02-28',
          lines: [
            {
              description: 'Febrero',
              quantity: 1,
              unitPriceWithoutTax: 200,
              taxes: [{ taxRate: 21 }],
            },
          ],
        },
      ])
      .build();

    expect(doc.modality).toBe('L');
    expect(doc.batch.batchIdentifier).toBe('BATCH-2026-Q1');
    expect(doc.batch.invoicesCount).toBe(2);
    expect(doc.batch.totalInvoicesAmount).toBe(363);
    expect(doc.batch.totalExecutableAmount).toBe(363);

    const xml = toFacturaeXml(doc);
    expect((await validateXmlAgainstXsd(xml)).valid).toBe(true);
  });

  it('detects invalid XML via validateXmlAgainstXsd', async () => {
    const result = await validateXmlAgainstXsd(
      '<fe:Facturae xmlns:fe="http://www.facturae.gob.es/formato/Versiones/Facturaev3_2_2.xml"/>',
    );
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('throws clear errors when required builder fields are missing', () => {
    expect(() => createFacturae().build()).toThrow(/Seller party is required/);
    expect(() =>
      createFacturae().seller(spanishCompanySeller).build(),
    ).toThrow(/Buyer party is required/);
    expect(() =>
      createFacturae()
        .seller(spanishCompanySeller)
        .buyer(spanishCompanyBuyer)
        .build(),
    ).toThrow(/at least one invoice/);
    expect(() =>
      createFacturae()
        .seller(spanishCompanySeller)
        .buyer(spanishCompanyBuyer)
        .addInvoice({
          number: 'EMPTY',
          issueDate: '2026-01-01',
          lines: [],
        })
        .build(),
    ).toThrow(/at least one invoice line/);
  });
});
