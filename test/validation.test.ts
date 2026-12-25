import { describe, expect, it } from 'vitest';
import {
  FacturaeValidationError,
  PAYMENT_MEANS,
  assertValidFacturae,
  createFacturae,
  isValidSpanishTaxId,
  validateCif,
  validateFacturae,
  validateNie,
  validateNif,
  validateSpanishTaxId,
  type LegalEntityPartyInput,
} from '../src/index.js';

const validSeller: LegalEntityPartyInput = {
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
};

const validBuyer: LegalEntityPartyInput = {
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
};

describe('Spanish tax ID validation (NIF / NIE / CIF)', () => {
  it('validates valid NIFs including optional ES prefix and formatting', () => {
    expect(validateNif('12345678Z')).toEqual({
      valid: true,
      kind: 'NIF',
      normalized: '12345678Z',
    });
    expect(validateSpanishTaxId('ES12345678Z').valid).toBe(true);
    expect(validateSpanishTaxId('12345678-z').valid).toBe(true);
    expect(isValidSpanishTaxId('00000000T')).toBe(true);
  });

  it('rejects invalid NIFs with clear error messages', () => {
    const res = validateNif('12345678A');
    expect(res.valid).toBe(false);
    expect(res.error).toContain('expected "Z"');
    expect(validateNif('BAD').valid).toBe(false);
  });

  it('validates valid and invalid NIEs', () => {
    expect(validateNie('X1234567L')).toEqual({
      valid: true,
      kind: 'NIE',
      normalized: 'X1234567L',
    });
    expect(validateSpanishTaxId('Y1234567X').valid).toBe(true);
    expect(validateSpanishTaxId('Z1234567R').valid).toBe(true);

    const bad = validateNie('X1234567A');
    expect(bad.valid).toBe(false);
    expect(bad.error).toContain('expected "L"');
    expect(validateNie('12345678Z').valid).toBe(false);
  });

  it('validates valid and invalid CIFs across digit-only, letter-only, and either prefixes', () => {
    // Digit-only (A, B, E, H)
    expect(validateCif('B12345674').valid).toBe(true);
    expect(validateCif('A28015865').valid).toBe(true);
    expect(validateCif('B1234567D').valid).toBe(false); // B requires digit

    // Letter-only (P, Q, S, N, W)
    expect(validateCif('Q2826000H').valid).toBe(true);
    expect(validateCif('Q28260008').valid).toBe(false); // Q requires letter

    // Either digit or letter (C, D, F, G, J, R, U, V)
    expect(validateCif('G12345674').valid).toBe(true);
    expect(validateCif('G1234567D').valid).toBe(true);
    expect(validateCif('G1234567Z').valid).toBe(false);

    // Invalid prefix
    expect(validateCif('I12345674').valid).toBe(false);
    expect(validateSpanishTaxId('NOT-A-TAX-ID')).toMatchObject({
      valid: false,
      kind: 'UNKNOWN',
    });
  });
});

describe('Facturae document maths & structure validation', () => {
  it('passes validation for a well-formed document', () => {
    const doc = createFacturae('3.2.2')
      .seller(validSeller)
      .buyer(validBuyer)
      .addInvoice({
        number: '2026-01',
        issueDate: '2026-03-15',
        lines: [
          {
            description: 'Servicio',
            quantity: 2,
            unitPriceWithoutTax: 150,
            taxes: [{ taxRate: 21 }],
          },
        ],
        paymentDetails: [
          {
            dueDate: '2026-04-15',
            paymentMeans: PAYMENT_MEANS.CREDIT_TRANSFER,
          },
        ],
      })
      .build();

    const result = validateFacturae(doc);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(() => assertValidFacturae(doc)).not.toThrow();
  });

  it('reports invalid tax IDs, post codes, dates, and person-type mismatches', () => {
    const doc = createFacturae('3.2.2')
      .seller({
        ...validSeller,
        taxId: 'B12345679', // bad checksum
        address: {
          ...validSeller.address,
          postCode: '2801', // only 4 digits
        },
      })
      .buyer({
        ...validBuyer,
        taxId: '12345678Z', // valid NIF on a LegalEntity -> warning
      })
      .addInvoice({
        number: '2026-02',
        issueDate: '2026-02-30', // invalid calendar date
        invoiceClass: 'OR', // missing corrective
        lines: [
          {
            description: 'Item',
            quantity: 1,
            unitPriceWithoutTax: 100,
            taxes: [{ taxRate: 21 }],
          },
        ],
        paymentDetails: [
          {
            dueDate: '2026-99-01',
            amount: 50, // does not match 121
            paymentMeans: PAYMENT_MEANS.IN_CASH,
          },
        ],
      })
      .build();

    const result = validateFacturae(doc);
    expect(result.valid).toBe(false);
    const codes = result.issues.map((i) => i.code);
    expect(codes).toContain('INVALID_SPANISH_TAX_ID');
    expect(codes).toContain('INVALID_SPANISH_POSTCODE');
    expect(codes).toContain('TAX_ID_PERSON_TYPE_MISMATCH');
    expect(codes).toContain('INVALID_DATE');
    expect(codes).toContain('MISSING_CORRECTIVE_DATA');
    expect(codes).toContain('INSTALLMENTS_SUM_MISMATCH');

    expect(() => assertValidFacturae(doc)).toThrow(FacturaeValidationError);
  });

  it('detects tampered line, invoice, tax, and batch totals', () => {
    const doc = createFacturae('3.2.2')
      .seller(validSeller)
      .buyer(validBuyer)
      .addInvoice({
        number: '2026-03',
        issueDate: '2026-03-15',
        lines: [
          {
            description: 'Item',
            quantity: 2,
            unitPriceWithoutTax: 100,
            taxes: [{ taxRate: 21, equivalenceSurcharge: 5.2 }],
            taxesWithheld: [{ taxRate: 15 }],
          },
        ],
      })
      .build();

    // Tamper with computed fields
    doc.invoices[0]!.lines[0]!.totalCost = 999;
    doc.invoices[0]!.lines[0]!.grossAmount = 888;
    doc.invoices[0]!.lines[0]!.taxesOutputs[0]!.taxAmount = 1;
    doc.invoices[0]!.lines[0]!.taxesOutputs[0]!.equivalenceSurchargeAmount = 1;
    doc.invoices[0]!.lines[0]!.taxesWithheld[0]!.taxAmount = 1;
    doc.invoices[0]!.totals.totalGrossAmount = 777;
    doc.invoices[0]!.totals.totalGrossAmountBeforeTaxes = 666;
    doc.invoices[0]!.totals.totalTaxOutputs = 555;
    doc.invoices[0]!.totals.totalTaxesWithheld = 444;
    doc.invoices[0]!.totals.invoiceTotal = 333;
    doc.invoices[0]!.totals.totalOutstandingAmount = 222;
    doc.invoices[0]!.totals.totalExecutableAmount = 111;
    doc.batch.invoicesCount = 9;
    doc.batch.totalInvoicesAmount = 1;
    doc.batch.totalOutstandingAmount = 1;
    doc.batch.totalExecutableAmount = 1;

    const result = validateFacturae(doc);
    expect(result.valid).toBe(false);
    const codes = new Set(result.errors.map((e) => e.code));
    expect(codes.has('LINE_TOTAL_COST_MISMATCH')).toBe(true);
    expect(codes.has('LINE_GROSS_AMOUNT_MISMATCH')).toBe(true);
    expect(codes.has('LINE_TAX_AMOUNT_MISMATCH')).toBe(true);
    expect(codes.has('LINE_EQUIVALENCE_SURCHARGE_MISMATCH')).toBe(true);
    expect(codes.has('LINE_WITHHOLDING_MISMATCH')).toBe(true);
    expect(codes.has('TOTAL_GROSS_AMOUNT_MISMATCH')).toBe(true);
    expect(codes.has('TOTAL_BEFORE_TAXES_MISMATCH')).toBe(true);
    expect(codes.has('TOTAL_TAX_OUTPUTS_MISMATCH')).toBe(true);
    expect(codes.has('TOTAL_TAXES_WITHHELD_MISMATCH')).toBe(true);
    expect(codes.has('INVOICE_TOTAL_MISMATCH')).toBe(true);
    expect(codes.has('TOTAL_OUTSTANDING_MISMATCH')).toBe(true);
    expect(codes.has('TOTAL_EXECUTABLE_MISMATCH')).toBe(true);
    expect(codes.has('BATCH_COUNT_MISMATCH')).toBe(true);
    expect(codes.has('BATCH_TOTAL_INVOICES_MISMATCH')).toBe(true);
    expect(codes.has('BATCH_TOTAL_OUTSTANDING_MISMATCH')).toBe(true);
    expect(codes.has('BATCH_TOTAL_EXECUTABLE_MISMATCH')).toBe(true);
  });
});
