import {
  PAYMENT_MEANS,
  TAX_TYPE_CODES,
  assertValidFacturae,
  createFacturae,
  toFacturaeXml,
} from '../src/index.js';

// Example: Spanish freelancer (autónomo) invoicing a company with 21% IVA and 15% IRPF withholding.
const doc = createFacturae('3.2.2')
  .seller({
    personType: 'F',
    residenceType: 'R',
    taxId: '12345678Z',
    name: 'María',
    firstSurname: 'García',
    secondSurname: 'López',
    address: {
      address: 'Calle Alcalá 50',
      postCode: '28014',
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
    number: '2026-042',
    issueDate: '2026-04-01',
    lines: [
      {
        description: 'Diseño de producto y auditoría UX',
        quantity: 1,
        unitPriceWithoutTax: 2000,
        taxes: [{ taxTypeCode: TAX_TYPE_CODES.IVA, taxRate: 21 }],
        taxesWithheld: [{ taxTypeCode: TAX_TYPE_CODES.IRPF, taxRate: 15 }],
      },
    ],
    paymentDetails: [
      {
        dueDate: '2026-04-30',
        paymentMeans: PAYMENT_MEANS.CREDIT_TRANSFER,
        accountToBeCredited: {
          iban: 'ES9121000418450200051332',
        },
      },
    ],
  })
  .build();

assertValidFacturae(doc);

// Base: 2000.00, IVA (+21%): +420.00, IRPF (-15%): -300.00 => Total: 2120.00
console.log('Invoice total:', doc.invoices[0]?.totals.invoiceTotal);
console.log(toFacturaeXml(doc));
