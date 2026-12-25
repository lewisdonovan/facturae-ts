import {
  PAYMENT_MEANS,
  TAX_TYPE_CODES,
  UNIT_OF_MEASURE,
  assertValidFacturae,
  createFacturae,
  toFacturaeXml,
} from '../src/index.js';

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
    contactDetails: {
      electronicMail: 'facturacion@acme.example',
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
    seriesCode: 'A',
    issueDate: '2026-03-15',
    invoiceDescription: 'Desarrollo de software',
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

assertValidFacturae(doc);

const xml = toFacturaeXml(doc);
console.log(xml);
