import { roundHalfUp } from '../rounding.js';
import type {
  FacturaeDocument,
  PartyInput,
  ResolvedInvoice,
  SpanishAddress,
} from '../types.js';
import { validateSpanishTaxId } from './tax-id.js';

export type ValidationSeverity = 'error' | 'warning';

export interface ValidationIssue {
  code: string;
  path: string;
  message: string;
  severity: ValidationSeverity;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

export interface ValidateFacturaeOptions {
  /** Maximum allowed rounding difference in currency units (default: 0.01). */
  tolerance?: number;
  /** Validate Spanish NIF/CIF/NIE checksums for Spanish-resident parties (default: true). */
  checkSpanishTaxIds?: boolean;
}

export class FacturaeValidationError extends Error {
  readonly issues: ValidationIssue[];

  constructor(issues: ValidationIssue[]) {
    const summary = issues
      .filter((i) => i.severity === 'error')
      .map((i) => `[${i.code}] ${i.path}: ${i.message}`)
      .join('\n');
    super(`Facturae validation failed:\n${summary}`);
    this.name = 'FacturaeValidationError';
    this.issues = issues;
  }
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().slice(0, 10) === value;
}

function isSpanishAddress(
  address: PartyInput['address'],
): address is SpanishAddress {
  return 'postCode' in address;
}

function differs(a: number, b: number, tolerance: number): boolean {
  return Math.abs(roundHalfUp(a - b, 6)) > tolerance;
}

function validateParty(
  party: PartyInput,
  path: string,
  checkSpanishTaxIds: boolean,
  issues: ValidationIssue[],
): void {
  const isSpanishResident =
    party.residenceType === 'R' ||
    (party.residenceType === undefined && isSpanishAddress(party.address));

  if (checkSpanishTaxIds && isSpanishResident) {
    const taxResult = validateSpanishTaxId(party.taxId);
    if (!taxResult.valid) {
      issues.push({
        code: 'INVALID_SPANISH_TAX_ID',
        path: `${path}.taxId`,
        message: taxResult.error ?? `Invalid Spanish tax ID "${party.taxId}".`,
        severity: 'error',
      });
    } else {
      const personType = party.personType ?? 'J';
      if (personType === 'J' && taxResult.kind !== 'CIF') {
        issues.push({
          code: 'TAX_ID_PERSON_TYPE_MISMATCH',
          path: `${path}.taxId`,
          message: `Party is a LegalEntity (J) but tax ID "${party.taxId}" is a ${taxResult.kind} rather than a CIF.`,
          severity: 'warning',
        });
      }
      if (personType === 'F' && taxResult.kind === 'CIF') {
        issues.push({
          code: 'TAX_ID_PERSON_TYPE_MISMATCH',
          path: `${path}.taxId`,
          message: `Party is an Individual (F) but tax ID "${party.taxId}" is a CIF.`,
          severity: 'warning',
        });
      }
    }
  }

  if (isSpanishAddress(party.address)) {
    if (!/^\d{5}$/.test(party.address.postCode)) {
      issues.push({
        code: 'INVALID_SPANISH_POSTCODE',
        path: `${path}.address.postCode`,
        message: `Spanish post code "${party.address.postCode}" must be exactly 5 digits.`,
        severity: 'error',
      });
    }
  }
}

function validateInvoice(
  invoice: ResolvedInvoice,
  index: number,
  tolerance: number,
  issues: ValidationIssue[],
): void {
  const basePath = `invoices[${index}]`;

  if (!isValidIsoDate(invoice.issueDate)) {
    issues.push({
      code: 'INVALID_DATE',
      path: `${basePath}.issueDate`,
      message: `Issue date "${invoice.issueDate}" is not a valid YYYY-MM-DD date.`,
      severity: 'error',
    });
  }

  if (
    (invoice.invoiceClass === 'OR' || invoice.invoiceClass === 'CR') &&
    !invoice.corrective
  ) {
    issues.push({
      code: 'MISSING_CORRECTIVE_DATA',
      path: `${basePath}.corrective`,
      message: `Invoice class "${invoice.invoiceClass}" requires a Corrective section.`,
      severity: 'error',
    });
  }

  if (invoice.lines.length === 0) {
    issues.push({
      code: 'EMPTY_INVOICE_LINES',
      path: `${basePath}.lines`,
      message: 'Invoice must contain at least one line item.',
      severity: 'error',
    });
  }

  // Line-level maths
  let sumLineGross = 0;
  for (let i = 0; i < invoice.lines.length; i += 1) {
    const line = invoice.lines[i]!;
    const linePath = `${basePath}.lines[${i}]`;

    const expectedTotalCost = roundHalfUp(
      line.quantity * line.unitPriceWithoutTax,
      6,
    );
    if (differs(line.totalCost, expectedTotalCost, tolerance)) {
      issues.push({
        code: 'LINE_TOTAL_COST_MISMATCH',
        path: `${linePath}.totalCost`,
        message: `Line totalCost (${line.totalCost}) does not match quantity (${line.quantity}) * unitPriceWithoutTax (${line.unitPriceWithoutTax}) = ${expectedTotalCost}.`,
        severity: 'error',
      });
    }

    const discountSum = line.discounts.reduce((acc, d) => acc + d.amount, 0);
    const chargeSum = line.charges.reduce((acc, c) => acc + c.amount, 0);
    const expectedGross = roundHalfUp(
      line.totalCost - discountSum + chargeSum,
      6,
    );
    if (differs(line.grossAmount, expectedGross, tolerance)) {
      issues.push({
        code: 'LINE_GROSS_AMOUNT_MISMATCH',
        path: `${linePath}.grossAmount`,
        message: `Line grossAmount (${line.grossAmount}) does not match totalCost - discounts + charges (${expectedGross}).`,
        severity: 'error',
      });
    }

    for (let tIdx = 0; tIdx < line.taxesOutputs.length; tIdx += 1) {
      const tax = line.taxesOutputs[tIdx]!;
      const expectedTax = roundHalfUp(tax.taxableBase * (tax.taxRate / 100), 2);
      if (differs(tax.taxAmount, expectedTax, tolerance)) {
        issues.push({
          code: 'LINE_TAX_AMOUNT_MISMATCH',
          path: `${linePath}.taxesOutputs[${tIdx}].taxAmount`,
          message: `Line taxAmount (${tax.taxAmount}) does not match taxableBase (${tax.taxableBase}) * taxRate (${tax.taxRate}%) = ${expectedTax}.`,
          severity: 'error',
        });
      }
      if (tax.equivalenceSurcharge !== undefined) {
        const expectedEq = roundHalfUp(
          tax.taxableBase * (tax.equivalenceSurcharge / 100),
          2,
        );
        if (
          differs(tax.equivalenceSurchargeAmount ?? 0, expectedEq, tolerance)
        ) {
          issues.push({
            code: 'LINE_EQUIVALENCE_SURCHARGE_MISMATCH',
            path: `${linePath}.taxesOutputs[${tIdx}].equivalenceSurchargeAmount`,
            message: `Equivalence surcharge amount (${tax.equivalenceSurchargeAmount ?? 0}) does not match taxableBase (${tax.taxableBase}) * rate (${tax.equivalenceSurcharge}%) = ${expectedEq}.`,
            severity: 'error',
          });
        }
      }
    }

    for (let wIdx = 0; wIdx < line.taxesWithheld.length; wIdx += 1) {
      const w = line.taxesWithheld[wIdx]!;
      const expectedW = roundHalfUp(w.taxableBase * (w.taxRate / 100), 2);
      if (differs(w.taxAmount, expectedW, tolerance)) {
        issues.push({
          code: 'LINE_WITHHOLDING_MISMATCH',
          path: `${linePath}.taxesWithheld[${wIdx}].taxAmount`,
          message: `Line withheld taxAmount (${w.taxAmount}) does not match taxableBase (${w.taxableBase}) * taxRate (${w.taxRate}%) = ${expectedW}.`,
          severity: 'error',
        });
      }
    }

    sumLineGross += line.grossAmount;
  }

  // Invoice totals maths
  const t = invoice.totals;
  const expectedTotalGross = roundHalfUp(sumLineGross, 2);
  if (differs(t.totalGrossAmount, expectedTotalGross, tolerance)) {
    issues.push({
      code: 'TOTAL_GROSS_AMOUNT_MISMATCH',
      path: `${basePath}.totals.totalGrossAmount`,
      message: `totalGrossAmount (${t.totalGrossAmount}) does not match sum of line grossAmounts (${expectedTotalGross}).`,
      severity: 'error',
    });
  }

  const expectedBeforeTaxes = roundHalfUp(
    t.totalGrossAmount -
      (t.totalGeneralDiscounts ?? 0) +
      (t.totalGeneralSurcharges ?? 0),
    2,
  );
  if (differs(t.totalGrossAmountBeforeTaxes, expectedBeforeTaxes, tolerance)) {
    issues.push({
      code: 'TOTAL_BEFORE_TAXES_MISMATCH',
      path: `${basePath}.totals.totalGrossAmountBeforeTaxes`,
      message: `totalGrossAmountBeforeTaxes (${t.totalGrossAmountBeforeTaxes}) does not match totalGrossAmount - generalDiscounts + generalSurcharges (${expectedBeforeTaxes}).`,
      severity: 'error',
    });
  }

  // Invoice-level taxes
  let sumTaxOutputs = 0;
  for (let i = 0; i < invoice.taxesOutputs.length; i += 1) {
    const tax = invoice.taxesOutputs[i]!;
    const expectedTax = roundHalfUp(tax.taxableBase * (tax.taxRate / 100), 2);
    if (differs(tax.taxAmount, expectedTax, tolerance)) {
      issues.push({
        code: 'INVOICE_TAX_AMOUNT_MISMATCH',
        path: `${basePath}.taxesOutputs[${i}].taxAmount`,
        message: `Invoice taxAmount (${tax.taxAmount}) does not match taxableBase (${tax.taxableBase}) * taxRate (${tax.taxRate}%) = ${expectedTax}.`,
        severity: 'error',
      });
    }
    sumTaxOutputs += tax.taxAmount + (tax.equivalenceSurchargeAmount ?? 0);
  }
  sumTaxOutputs = roundHalfUp(sumTaxOutputs, 2);
  if (differs(t.totalTaxOutputs, sumTaxOutputs, tolerance)) {
    issues.push({
      code: 'TOTAL_TAX_OUTPUTS_MISMATCH',
      path: `${basePath}.totals.totalTaxOutputs`,
      message: `totalTaxOutputs (${t.totalTaxOutputs}) does not match sum of TaxesOutputs (${sumTaxOutputs}).`,
      severity: 'error',
    });
  }

  let sumTaxesWithheld = 0;
  for (let i = 0; i < invoice.taxesWithheld.length; i += 1) {
    const w = invoice.taxesWithheld[i]!;
    const expectedW = roundHalfUp(w.taxableBase * (w.taxRate / 100), 2);
    if (differs(w.taxAmount, expectedW, tolerance)) {
      issues.push({
        code: 'INVOICE_WITHHOLDING_MISMATCH',
        path: `${basePath}.taxesWithheld[${i}].taxAmount`,
        message: `Invoice withheld taxAmount (${w.taxAmount}) does not match taxableBase (${w.taxableBase}) * taxRate (${w.taxRate}%) = ${expectedW}.`,
        severity: 'error',
      });
    }
    sumTaxesWithheld += w.taxAmount;
  }
  sumTaxesWithheld = roundHalfUp(sumTaxesWithheld, 2);
  if (differs(t.totalTaxesWithheld, sumTaxesWithheld, tolerance)) {
    issues.push({
      code: 'TOTAL_TAXES_WITHHELD_MISMATCH',
      path: `${basePath}.totals.totalTaxesWithheld`,
      message: `totalTaxesWithheld (${t.totalTaxesWithheld}) does not match sum of TaxesWithheld (${sumTaxesWithheld}).`,
      severity: 'error',
    });
  }

  const expectedInvoiceTotal = roundHalfUp(
    t.totalGrossAmountBeforeTaxes + t.totalTaxOutputs - t.totalTaxesWithheld,
    2,
  );
  if (differs(t.invoiceTotal, expectedInvoiceTotal, tolerance)) {
    issues.push({
      code: 'INVOICE_TOTAL_MISMATCH',
      path: `${basePath}.totals.invoiceTotal`,
      message: `invoiceTotal (${t.invoiceTotal}) does not match totalGrossAmountBeforeTaxes + totalTaxOutputs - totalTaxesWithheld (${expectedInvoiceTotal}).`,
      severity: 'error',
    });
  }

  const subsidiesSum = roundHalfUp(
    t.subsidies.reduce((acc, s) => acc + s.amount, 0),
    2,
  );
  const expectedOutstanding = roundHalfUp(
    t.invoiceTotal -
      subsidiesSum -
      (t.totalPaymentsOnAccount ?? 0) +
      (t.totalFinancialExpenses ?? 0),
    2,
  );
  if (differs(t.totalOutstandingAmount, expectedOutstanding, tolerance)) {
    issues.push({
      code: 'TOTAL_OUTSTANDING_MISMATCH',
      path: `${basePath}.totals.totalOutstandingAmount`,
      message: `totalOutstandingAmount (${t.totalOutstandingAmount}) does not match expected value (${expectedOutstanding}).`,
      severity: 'error',
    });
  }

  const expectedExecutable = roundHalfUp(
    t.totalOutstandingAmount - (t.amountsWithheld?.amount ?? 0),
    2,
  );
  if (differs(t.totalExecutableAmount, expectedExecutable, tolerance)) {
    issues.push({
      code: 'TOTAL_EXECUTABLE_MISMATCH',
      path: `${basePath}.totals.totalExecutableAmount`,
      message: `totalExecutableAmount (${t.totalExecutableAmount}) does not match totalOutstandingAmount - amountsWithheld (${expectedExecutable}).`,
      severity: 'error',
    });
  }

  // Payment installments check
  if (invoice.paymentDetails.length > 0) {
    let installmentsSum = 0;
    for (let i = 0; i < invoice.paymentDetails.length; i += 1) {
      const inst = invoice.paymentDetails[i]!;
      if (!isValidIsoDate(inst.dueDate)) {
        issues.push({
          code: 'INVALID_DATE',
          path: `${basePath}.paymentDetails[${i}].dueDate`,
          message: `Installment dueDate "${inst.dueDate}" is not a valid YYYY-MM-DD date.`,
          severity: 'error',
        });
      }
      installmentsSum += inst.amount;
    }
    installmentsSum = roundHalfUp(installmentsSum, 2);
    if (differs(installmentsSum, t.totalExecutableAmount, tolerance)) {
      issues.push({
        code: 'INSTALLMENTS_SUM_MISMATCH',
        path: `${basePath}.paymentDetails`,
        message: `Sum of installment amounts (${installmentsSum}) does not match totalExecutableAmount (${t.totalExecutableAmount}).`,
        severity: 'error',
      });
    }
  }
}

/**
 * Validates a resolved `FacturaeDocument` for Spanish tax ID checksums,
 * line/invoice/batch arithmetic consistency, dates, and corrective/installment rules.
 */
export function validateFacturae(
  doc: FacturaeDocument,
  options?: ValidateFacturaeOptions,
): ValidationResult {
  const tolerance = options?.tolerance ?? 0.01;
  const checkSpanishTaxIds = options?.checkSpanishTaxIds ?? true;
  const issues: ValidationIssue[] = [];

  validateParty(doc.seller, 'seller', checkSpanishTaxIds, issues);
  validateParty(doc.buyer, 'buyer', checkSpanishTaxIds, issues);

  if (doc.invoices.length > 1 && doc.modality === 'I') {
    issues.push({
      code: 'MODALITY_BATCH_MISMATCH',
      path: 'modality',
      message: `Document contains ${doc.invoices.length} invoices; Modality should be "L" (batch) instead of "I" (individual).`,
      severity: 'warning',
    });
  }

  if (doc.batch.invoicesCount !== doc.invoices.length) {
    issues.push({
      code: 'BATCH_COUNT_MISMATCH',
      path: 'batch.invoicesCount',
      message: `batch.invoicesCount (${doc.batch.invoicesCount}) does not match invoices.length (${doc.invoices.length}).`,
      severity: 'error',
    });
  }

  let sumInvoices = 0;
  let sumOutstanding = 0;
  let sumExecutable = 0;

  for (let i = 0; i < doc.invoices.length; i += 1) {
    const inv = doc.invoices[i]!;
    validateInvoice(inv, i, tolerance, issues);
    sumInvoices += inv.totals.invoiceTotal;
    sumOutstanding += inv.totals.totalOutstandingAmount;
    sumExecutable += inv.totals.totalExecutableAmount;
  }

  if (differs(doc.batch.totalInvoicesAmount, roundHalfUp(sumInvoices, 2), tolerance)) {
    issues.push({
      code: 'BATCH_TOTAL_INVOICES_MISMATCH',
      path: 'batch.totalInvoicesAmount',
      message: `batch.totalInvoicesAmount (${doc.batch.totalInvoicesAmount}) does not match sum of invoiceTotal (${roundHalfUp(sumInvoices, 2)}).`,
      severity: 'error',
    });
  }

  if (
    differs(
      doc.batch.totalOutstandingAmount,
      roundHalfUp(sumOutstanding, 2),
      tolerance,
    )
  ) {
    issues.push({
      code: 'BATCH_TOTAL_OUTSTANDING_MISMATCH',
      path: 'batch.totalOutstandingAmount',
      message: `batch.totalOutstandingAmount (${doc.batch.totalOutstandingAmount}) does not match sum of totalOutstandingAmount (${roundHalfUp(sumOutstanding, 2)}).`,
      severity: 'error',
    });
  }

  if (
    differs(
      doc.batch.totalExecutableAmount,
      roundHalfUp(sumExecutable, 2),
      tolerance,
    )
  ) {
    issues.push({
      code: 'BATCH_TOTAL_EXECUTABLE_MISMATCH',
      path: 'batch.totalExecutableAmount',
      message: `batch.totalExecutableAmount (${doc.batch.totalExecutableAmount}) does not match sum of totalExecutableAmount (${roundHalfUp(sumExecutable, 2)}).`,
      severity: 'error',
    });
  }

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');

  return {
    valid: errors.length === 0,
    issues,
    errors,
    warnings,
  };
}

/**
 * Validates a `FacturaeDocument` and throws `FacturaeValidationError` if any errors are found.
 */
export function assertValidFacturae(
  doc: FacturaeDocument,
  options?: ValidateFacturaeOptions,
): void {
  const result = validateFacturae(doc, options);
  if (!result.valid) {
    throw new FacturaeValidationError(result.issues);
  }
}
