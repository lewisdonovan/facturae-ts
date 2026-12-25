import {
  CORRECTION_METHOD_DESCRIPTIONS,
  CORRECTIVE_REASON_DESCRIPTIONS,
  TAX_TYPE_CODES,
  type FacturaeVersion,
} from './constants.js';
import { roundHalfUp } from './rounding.js';
import type {
  AdditionalDataInput,
  ChargeInput,
  CorrectiveInput,
  DiscountInput,
  FacturaeDocument,
  FacturaeInput,
  InstallmentInput,
  InvoiceInput,
  InvoiceIssuerType,
  InvoiceLineInput,
  Modality,
  PartyInput,
  ResolvedAdditionalData,
  ResolvedAttachment,
  ResolvedCharge,
  ResolvedCorrective,
  ResolvedDiscount,
  ResolvedInstallment,
  ResolvedInvoice,
  ResolvedInvoiceLine,
  ResolvedTaxOutput,
  ResolvedTaxWithheld,
} from './types.js';
import { toFacturaeXml, type XmlSerializeOptions } from './xml.js';

function resolveDiscounts(
  base: number,
  discounts: DiscountInput[] | undefined,
  decimals: number,
): ResolvedDiscount[] {
  if (!discounts || discounts.length === 0) return [];
  return discounts.map((d) => {
    const amount =
      d.amount !== undefined
        ? roundHalfUp(d.amount, decimals)
        : d.rate !== undefined
          ? roundHalfUp(base * (d.rate / 100), decimals)
          : 0;
    return {
      reason: d.reason,
      ...(d.rate !== undefined ? { rate: d.rate } : {}),
      amount,
    };
  });
}

function resolveCharges(
  base: number,
  charges: ChargeInput[] | undefined,
  decimals: number,
): ResolvedCharge[] {
  if (!charges || charges.length === 0) return [];
  return charges.map((c) => {
    const amount =
      c.amount !== undefined
        ? roundHalfUp(c.amount, decimals)
        : c.rate !== undefined
          ? roundHalfUp(base * (c.rate / 100), decimals)
          : 0;
    return {
      reason: c.reason,
      ...(c.rate !== undefined ? { rate: c.rate } : {}),
      amount,
    };
  });
}

function resolveLine(line: InvoiceLineInput): ResolvedInvoiceLine {
  const totalCost =
    line.totalCost !== undefined
      ? roundHalfUp(line.totalCost, 6)
      : roundHalfUp(line.quantity * line.unitPriceWithoutTax, 6);

  const discounts = resolveDiscounts(totalCost, line.discounts, 6);
  const charges = resolveCharges(totalCost, line.charges, 6);

  const discountSum = discounts.reduce((acc, d) => acc + d.amount, 0);
  const chargeSum = charges.reduce((acc, c) => acc + c.amount, 0);

  const grossAmount =
    line.grossAmount !== undefined
      ? roundHalfUp(line.grossAmount, 6)
      : roundHalfUp(totalCost - discountSum + chargeSum, 6);

  const taxesOutputs: ResolvedTaxOutput[] = line.taxes.map((t) => {
    const taxTypeCode = t.taxTypeCode ?? TAX_TYPE_CODES.IVA;
    const taxableBase =
      t.taxableBase !== undefined
        ? roundHalfUp(t.taxableBase, 2)
        : roundHalfUp(grossAmount, 2);
    const taxAmount =
      t.taxAmount !== undefined
        ? roundHalfUp(t.taxAmount, 2)
        : roundHalfUp(taxableBase * (t.taxRate / 100), 2);
    const resolved: ResolvedTaxOutput = {
      taxTypeCode,
      taxRate: t.taxRate,
      taxableBase,
      taxAmount,
    };
    if (t.equivalenceSurcharge !== undefined) {
      resolved.equivalenceSurcharge = t.equivalenceSurcharge;
      resolved.equivalenceSurchargeAmount =
        t.equivalenceSurchargeAmount !== undefined
          ? roundHalfUp(t.equivalenceSurchargeAmount, 2)
          : roundHalfUp(taxableBase * (t.equivalenceSurcharge / 100), 2);
    }
    return resolved;
  });

  const taxesWithheld: ResolvedTaxWithheld[] = (line.taxesWithheld ?? []).map(
    (w) => {
      const taxTypeCode = w.taxTypeCode ?? TAX_TYPE_CODES.IRPF;
      const taxableBase =
        w.taxableBase !== undefined
          ? roundHalfUp(w.taxableBase, 2)
          : roundHalfUp(grossAmount, 2);
      const taxAmount =
        w.taxAmount !== undefined
          ? roundHalfUp(w.taxAmount, 2)
          : roundHalfUp(taxableBase * (w.taxRate / 100), 2);
      return {
        taxTypeCode,
        taxRate: w.taxRate,
        taxableBase,
        taxAmount,
      };
    },
  );

  return {
    description: line.description,
    quantity: line.quantity,
    unitPriceWithoutTax: line.unitPriceWithoutTax,
    unitOfMeasure: line.unitOfMeasure,
    totalCost,
    discounts,
    charges,
    grossAmount,
    taxesOutputs,
    taxesWithheld,
    issuerContractReference: line.issuerContractReference,
    issuerContractDate: line.issuerContractDate,
    issuerTransactionReference: line.issuerTransactionReference,
    issuerTransactionDate: line.issuerTransactionDate,
    receiverContractReference: line.receiverContractReference,
    receiverContractDate: line.receiverContractDate,
    receiverTransactionReference: line.receiverTransactionReference,
    receiverTransactionDate: line.receiverTransactionDate,
    fileReference: line.fileReference,
    fileDate: line.fileDate,
    sequenceNumber: line.sequenceNumber,
    deliveryNotes: line.deliveryNotes,
    lineItemPeriod: line.lineItemPeriod,
    transactionDate: line.transactionDate,
    additionalInfo: line.additionalInfo,
    articleCode: line.articleCode,
  };
}

function resolveCorrective(
  corrective: CorrectiveInput | undefined,
): ResolvedCorrective | undefined {
  if (!corrective) return undefined;
  return {
    invoiceNumber: corrective.invoiceNumber,
    invoiceSeriesCode: corrective.invoiceSeriesCode,
    reasonCode: corrective.reasonCode,
    reasonDescription:
      corrective.reasonDescription ??
      CORRECTIVE_REASON_DESCRIPTIONS[corrective.reasonCode],
    taxPeriod: corrective.taxPeriod,
    correctionMethod: corrective.correctionMethod,
    correctionMethodDescription:
      corrective.correctionMethodDescription ??
      CORRECTION_METHOD_DESCRIPTIONS[corrective.correctionMethod],
    additionalReasonDescription: corrective.additionalReasonDescription,
    invoiceIssueDate: corrective.invoiceIssueDate,
  };
}

function resolveAdditionalData(
  additionalData: AdditionalDataInput | undefined,
): ResolvedAdditionalData | undefined {
  if (!additionalData) return undefined;
  const attachments: ResolvedAttachment[] = (
    additionalData.attachments ?? []
  ).map((att) => {
    const data =
      typeof att.data === 'string'
        ? att.data
        : Buffer.from(att.data).toString('base64');
    return {
      data,
      format: att.format,
      encoding: att.encoding ?? 'BASE64',
      compressionAlgorithm: att.compressionAlgorithm ?? 'NONE',
      description: att.description,
    };
  });
  return {
    relatedInvoice: additionalData.relatedInvoice,
    attachments,
    invoiceAdditionalInformation: additionalData.invoiceAdditionalInformation,
  };
}

function resolveInstallments(
  paymentDetails: InstallmentInput[] | undefined,
  totalExecutableAmount: number,
): ResolvedInstallment[] {
  if (!paymentDetails || paymentDetails.length === 0) return [];
  return paymentDetails.map((inst) => {
    const amount =
      inst.amount !== undefined
        ? roundHalfUp(inst.amount, 2)
        : paymentDetails.length === 1
          ? totalExecutableAmount
          : 0;
    return {
      dueDate: inst.dueDate,
      amount,
      paymentMeans: inst.paymentMeans,
      accountToBeCredited: inst.accountToBeCredited,
      paymentReconciliationReference: inst.paymentReconciliationReference,
      accountToBeDebited: inst.accountToBeDebited,
      collectionAdditionalInformation: inst.collectionAdditionalInformation,
      debitReconciliationReference: inst.debitReconciliationReference,
    };
  });
}

function resolveInvoice(
  input: InvoiceInput,
  defaultCurrency: string,
): ResolvedInvoice {
  if (!input.lines || input.lines.length === 0) {
    throw new Error(
      `Invoice "${input.number}" must contain at least one invoice line.`,
    );
  }

  const lines = input.lines.map(resolveLine);
  const totalGrossAmount = roundHalfUp(
    lines.reduce((acc, line) => acc + line.grossAmount, 0),
    2,
  );

  const generalDiscounts = resolveDiscounts(
    totalGrossAmount,
    input.generalDiscounts,
    2,
  );
  const generalSurcharges = resolveCharges(
    totalGrossAmount,
    input.generalSurcharges,
    2,
  );

  const totalGeneralDiscounts =
    generalDiscounts.length > 0
      ? roundHalfUp(
          generalDiscounts.reduce((acc, d) => acc + d.amount, 0),
          2,
        )
      : undefined;

  const totalGeneralSurcharges =
    generalSurcharges.length > 0
      ? roundHalfUp(
          generalSurcharges.reduce((acc, c) => acc + c.amount, 0),
          2,
        )
      : undefined;

  const totalGrossAmountBeforeTaxes = roundHalfUp(
    totalGrossAmount -
      (totalGeneralDiscounts ?? 0) +
      (totalGeneralSurcharges ?? 0),
    2,
  );

  const hasGeneralAdjustments =
    (totalGeneralDiscounts ?? 0) !== 0 || (totalGeneralSurcharges ?? 0) !== 0;
  const adjustmentFactor =
    hasGeneralAdjustments && totalGrossAmount !== 0
      ? totalGrossAmountBeforeTaxes / totalGrossAmount
      : 1;

  // Aggregate output taxes by (taxTypeCode, taxRate, equivalenceSurcharge)
  const outputTaxMap = new Map<string, ResolvedTaxOutput>();
  for (const line of lines) {
    for (const tax of line.taxesOutputs) {
      const key = `${tax.taxTypeCode}|${tax.taxRate}|${tax.equivalenceSurcharge ?? ''}`;
      const existing = outputTaxMap.get(key);
      if (existing) {
        existing.taxableBase = roundHalfUp(
          existing.taxableBase + tax.taxableBase,
          2,
        );
      } else {
        outputTaxMap.set(key, {
          taxTypeCode: tax.taxTypeCode,
          taxRate: tax.taxRate,
          taxableBase: tax.taxableBase,
          taxAmount: 0,
          ...(tax.equivalenceSurcharge !== undefined
            ? {
                equivalenceSurcharge: tax.equivalenceSurcharge,
                equivalenceSurchargeAmount: 0,
              }
            : {}),
        });
      }
    }
  }

  const taxesOutputs: ResolvedTaxOutput[] = [];
  for (const entry of outputTaxMap.values()) {
    const adjustedBase =
      adjustmentFactor === 1
        ? entry.taxableBase
        : roundHalfUp(entry.taxableBase * adjustmentFactor, 2);
    const taxAmount = roundHalfUp(adjustedBase * (entry.taxRate / 100), 2);
    const resolved: ResolvedTaxOutput = {
      taxTypeCode: entry.taxTypeCode,
      taxRate: entry.taxRate,
      taxableBase: adjustedBase,
      taxAmount,
    };
    if (entry.equivalenceSurcharge !== undefined) {
      resolved.equivalenceSurcharge = entry.equivalenceSurcharge;
      resolved.equivalenceSurchargeAmount = roundHalfUp(
        adjustedBase * (entry.equivalenceSurcharge / 100),
        2,
      );
    }
    taxesOutputs.push(resolved);
  }

  // Aggregate withheld taxes by (taxTypeCode, taxRate)
  const withheldTaxMap = new Map<string, ResolvedTaxWithheld>();
  for (const line of lines) {
    for (const w of line.taxesWithheld) {
      const key = `${w.taxTypeCode}|${w.taxRate}`;
      const existing = withheldTaxMap.get(key);
      if (existing) {
        existing.taxableBase = roundHalfUp(
          existing.taxableBase + w.taxableBase,
          2,
        );
      } else {
        withheldTaxMap.set(key, {
          taxTypeCode: w.taxTypeCode,
          taxRate: w.taxRate,
          taxableBase: w.taxableBase,
          taxAmount: 0,
        });
      }
    }
  }

  const taxesWithheld: ResolvedTaxWithheld[] = [];
  for (const entry of withheldTaxMap.values()) {
    const adjustedBase =
      adjustmentFactor === 1
        ? entry.taxableBase
        : roundHalfUp(entry.taxableBase * adjustmentFactor, 2);
    const taxAmount = roundHalfUp(adjustedBase * (entry.taxRate / 100), 2);
    taxesWithheld.push({
      taxTypeCode: entry.taxTypeCode,
      taxRate: entry.taxRate,
      taxableBase: adjustedBase,
      taxAmount,
    });
  }

  const totalTaxOutputs = roundHalfUp(
    taxesOutputs.reduce(
      (acc, t) => acc + t.taxAmount + (t.equivalenceSurchargeAmount ?? 0),
      0,
    ),
    2,
  );
  const totalTaxesWithheld = roundHalfUp(
    taxesWithheld.reduce((acc, w) => acc + w.taxAmount, 0),
    2,
  );

  const invoiceTotal = roundHalfUp(
    totalGrossAmountBeforeTaxes + totalTaxOutputs - totalTaxesWithheld,
    2,
  );

  const subsidies = input.subsidies ?? [];
  const totalSubsidies = roundHalfUp(
    subsidies.reduce((acc, s) => acc + s.amount, 0),
    2,
  );

  const paymentsOnAccount = input.paymentsOnAccount ?? [];
  const totalPaymentsOnAccount =
    paymentsOnAccount.length > 0
      ? roundHalfUp(
          paymentsOnAccount.reduce((acc, p) => acc + p.amount, 0),
          2,
        )
      : undefined;

  const totalFinancialExpenses =
    input.totalFinancialExpenses !== undefined
      ? roundHalfUp(input.totalFinancialExpenses, 2)
      : undefined;

  const totalOutstandingAmount = roundHalfUp(
    invoiceTotal -
      totalSubsidies -
      (totalPaymentsOnAccount ?? 0) +
      (totalFinancialExpenses ?? 0),
    2,
  );

  const totalExecutableAmount = roundHalfUp(
    totalOutstandingAmount - (input.amountsWithheld?.amount ?? 0),
    2,
  );

  const currency = input.currency ?? defaultCurrency;
  const taxCurrency = input.taxCurrency ?? currency;
  const corrective = resolveCorrective(input.corrective);

  return {
    number: input.number,
    seriesCode: input.seriesCode,
    documentType: input.documentType ?? 'FC',
    invoiceClass: input.invoiceClass ?? (corrective ? 'OR' : 'OO'),
    corrective,
    issueDate: input.issueDate,
    operationDate: input.operationDate,
    placeOfIssue: input.placeOfIssue,
    invoicingPeriod: input.invoicingPeriod,
    currency,
    taxCurrency,
    language: input.language ?? 'es',
    invoiceDescription: input.invoiceDescription,
    receiverTransactionReference: input.receiverTransactionReference,
    fileReference: input.fileReference,
    receiverContractReference: input.receiverContractReference,
    taxesOutputs,
    taxesWithheld,
    totals: {
      totalGrossAmount,
      generalDiscounts,
      generalSurcharges,
      totalGeneralDiscounts,
      totalGeneralSurcharges,
      totalGrossAmountBeforeTaxes,
      totalTaxOutputs,
      totalTaxesWithheld,
      invoiceTotal,
      subsidies,
      paymentsOnAccount,
      totalFinancialExpenses,
      totalOutstandingAmount,
      totalPaymentsOnAccount,
      amountsWithheld: input.amountsWithheld,
      totalExecutableAmount,
    },
    lines,
    paymentDetails: resolveInstallments(
      input.paymentDetails,
      totalExecutableAmount,
    ),
    legalLiterals: input.legalLiterals ?? [],
    additionalData: resolveAdditionalData(input.additionalData),
  };
}

/**
 * Resolves a plain `FacturaeInput` object into a fully calculated `FacturaeDocument`.
 */
export function buildFacturae(input: FacturaeInput): FacturaeDocument {
  if (!input.invoices || input.invoices.length === 0) {
    throw new Error('Facturae document must contain at least one invoice.');
  }

  const schemaVersion: FacturaeVersion = input.schemaVersion ?? '3.2.2';
  const currency = input.currency ?? 'EUR';
  const invoices = input.invoices.map((inv) => resolveInvoice(inv, currency));
  const modality: Modality =
    input.modality ?? (invoices.length > 1 ? 'L' : 'I');
  const issuerType: InvoiceIssuerType = input.issuerType ?? 'EM';

  const firstInvoice = invoices[0]!;
  const batchIdentifier =
    input.batchIdentifier ??
    `${input.seller.taxId}${firstInvoice.seriesCode ?? ''}${firstInvoice.number}`;

  const totalInvoicesAmount = roundHalfUp(
    invoices.reduce((acc, inv) => acc + inv.totals.invoiceTotal, 0),
    2,
  );
  const totalOutstandingAmount = roundHalfUp(
    invoices.reduce((acc, inv) => acc + inv.totals.totalOutstandingAmount, 0),
    2,
  );
  const totalExecutableAmount = roundHalfUp(
    invoices.reduce((acc, inv) => acc + inv.totals.totalExecutableAmount, 0),
    2,
  );

  return {
    schemaVersion,
    modality,
    issuerType,
    batch: {
      batchIdentifier,
      invoicesCount: invoices.length,
      totalInvoicesAmount,
      totalOutstandingAmount,
      totalExecutableAmount,
      invoiceCurrencyCode: currency,
    },
    seller: input.seller,
    buyer: input.buyer,
    invoices,
  };
}

/**
 * Fluent builder for constructing Facturae 3.2.2 and 3.2.1 documents.
 */
export class FacturaeBuilder {
  private schemaVersionValue: FacturaeVersion = '3.2.2';
  private modalityValue?: Modality;
  private issuerTypeValue: InvoiceIssuerType = 'EM';
  private batchIdentifierValue?: string;
  private currencyValue = 'EUR';
  private sellerValue?: PartyInput;
  private buyerValue?: PartyInput;
  private readonly invoicesList: InvoiceInput[] = [];

  schemaVersion(version: FacturaeVersion): this {
    this.schemaVersionValue = version;
    return this;
  }

  modality(modality: Modality): this {
    this.modalityValue = modality;
    return this;
  }

  issuerType(issuerType: InvoiceIssuerType): this {
    this.issuerTypeValue = issuerType;
    return this;
  }

  batchIdentifier(id: string): this {
    this.batchIdentifierValue = id;
    return this;
  }

  currency(currency: string): this {
    this.currencyValue = currency;
    return this;
  }

  seller(party: PartyInput): this {
    this.sellerValue = party;
    return this;
  }

  buyer(party: PartyInput): this {
    this.buyerValue = party;
    return this;
  }

  addInvoice(invoice: InvoiceInput): this {
    this.invoicesList.push(invoice);
    return this;
  }

  addInvoices(invoices: InvoiceInput[]): this {
    this.invoicesList.push(...invoices);
    return this;
  }

  build(): FacturaeDocument {
    if (!this.sellerValue) {
      throw new Error('Seller party is required before calling build().');
    }
    if (!this.buyerValue) {
      throw new Error('Buyer party is required before calling build().');
    }
    return buildFacturae({
      schemaVersion: this.schemaVersionValue,
      modality: this.modalityValue,
      issuerType: this.issuerTypeValue,
      batchIdentifier: this.batchIdentifierValue,
      currency: this.currencyValue,
      seller: this.sellerValue,
      buyer: this.buyerValue,
      invoices: this.invoicesList,
    });
  }

  toXml(options?: XmlSerializeOptions): string {
    return toFacturaeXml(this.build(), options);
  }
}

/**
 * Creates a new `FacturaeBuilder` instance.
 */
export function createFacturae(
  version: FacturaeVersion = '3.2.2',
): FacturaeBuilder {
  return new FacturaeBuilder().schemaVersion(version);
}
