import {
  TAX_TYPE_CODES,
  assertValidFacturae,
  createFacturae,
  toFacturaeXml,
} from '../src/index.js';

// Example: Corrective invoice (factura rectificativa) adjusting the taxable base.
const doc = createFacturae('3.2.2')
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
    number: 'R-2026-0001',
    seriesCode: 'R',
    issueDate: '2026-05-05',
    corrective: {
      invoiceNumber: '2026-0001',
      invoiceSeriesCode: 'A',
      reasonCode: '16', // Base imponible
      taxPeriod: {
        startDate: '2026-03-01',
        endDate: '2026-03-31',
      },
      correctionMethod: '02', // Rectificación por diferencias
      additionalReasonDescription: 'Devolución parcial de horas no consumidas',
      invoiceIssueDate: '2026-03-15',
    },
    lines: [
      {
        description: 'Abono por ajuste de consultoría',
        quantity: 2,
        unitPriceWithoutTax: -100,
        taxes: [{ taxTypeCode: TAX_TYPE_CODES.IVA, taxRate: 21 }],
      },
    ],
  })
  .build();

assertValidFacturae(doc);
console.log(toFacturaeXml(doc));
