import {
  FACTURAE_NAMESPACES,
  XMLDSIG_NAMESPACE,
  type FacturaeVersion,
} from './constants.js';
import { formatTwoDecimals, formatUpToEightDecimals } from './rounding.js';
import type {
  AdministrativeCentre,
  BankAccount,
  ContactDetails,
  FacturaeDocument,
  IndividualPartyInput,
  LegalEntityPartyInput,
  OverseasAddress,
  PartyAddress,
  PartyInput,
  RegistrationData,
  ResolvedCharge,
  ResolvedCorrective,
  ResolvedDiscount,
  ResolvedInstallment,
  ResolvedInvoice,
  ResolvedInvoiceLine,
  ResolvedTaxOutput,
  ResolvedTaxWithheld,
  SpanishAddress,
} from './types.js';

export interface XmlSerializeOptions {
  /** Whether to pretty-print with indentation (default: true). */
  pretty?: boolean;
  /** Indentation string when `pretty` is true (default: '  '). */
  indent?: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function isSpanishAddress(address: PartyAddress): address is SpanishAddress {
  return 'postCode' in address;
}

function isIndividualParty(party: PartyInput): party is IndividualPartyInput {
  return party.personType === 'F';
}

class XmlWriter {
  private readonly lines: string[] = [];
  private depth = 0;
  private readonly pretty: boolean;
  private readonly indentUnit: string;

  constructor(options?: XmlSerializeOptions) {
    this.pretty = options?.pretty ?? true;
    this.indentUnit = options?.indent ?? '  ';
  }

  private pad(): string {
    return this.pretty ? this.indentUnit.repeat(this.depth) : '';
  }

  raw(content: string): void {
    this.lines.push(content);
  }

  open(tag: string, attrs?: Record<string, string>): void {
    const attrStr = attrs
      ? Object.entries(attrs)
          .map(([k, v]) => ` ${k}="${escapeXml(v)}"`)
          .join('')
      : '';
    this.lines.push(`${this.pad()}<${tag}${attrStr}>`);
    this.depth += 1;
  }

  close(tag: string): void {
    this.depth -= 1;
    this.lines.push(`${this.pad()}</${tag}>`);
  }

  elem(tag: string, value: string | number | undefined): void {
    if (value === undefined) return;
    this.lines.push(
      `${this.pad()}<${tag}>${escapeXml(String(value))}</${tag}>`,
    );
  }

  amountElem(tag: string, value: number): void {
    this.open(tag);
    this.elem('TotalAmount', formatTwoDecimals(value));
    this.close(tag);
  }

  toString(): string {
    return this.lines.join(this.pretty ? '\n' : '');
  }
}

function writeAddress(w: XmlWriter, address: PartyAddress): void {
  if (isSpanishAddress(address)) {
    w.open('AddressInSpain');
    w.elem('Address', address.address);
    w.elem('PostCode', address.postCode);
    w.elem('Town', address.town);
    w.elem('Province', address.province);
    w.elem('CountryCode', address.countryCode ?? 'ESP');
    w.close('AddressInSpain');
  } else {
    const overseas: OverseasAddress = address;
    w.open('OverseasAddress');
    w.elem('Address', overseas.address);
    w.elem('PostCodeAndTown', overseas.postCodeAndTown);
    w.elem('Province', overseas.province);
    w.elem('CountryCode', overseas.countryCode);
    w.close('OverseasAddress');
  }
}

function writeContactDetails(
  w: XmlWriter,
  contact: ContactDetails | undefined,
): void {
  if (!contact) return;
  const hasAny =
    contact.telephone ||
    contact.teleFax ||
    contact.webAddress ||
    contact.electronicMail ||
    contact.contactPersons ||
    contact.cnoCnae ||
    contact.ineTownCode ||
    contact.additionalContactDetails;
  if (!hasAny) return;

  w.open('ContactDetails');
  w.elem('Telephone', contact.telephone);
  w.elem('TeleFax', contact.teleFax);
  w.elem('WebAddress', contact.webAddress);
  w.elem('ElectronicMail', contact.electronicMail);
  w.elem('ContactPersons', contact.contactPersons);
  w.elem('CnoCnae', contact.cnoCnae);
  w.elem('INETownCode', contact.ineTownCode);
  w.elem('AdditionalContactDetails', contact.additionalContactDetails);
  w.close('ContactDetails');
}

function writeRegistrationData(
  w: XmlWriter,
  reg: RegistrationData | undefined,
): void {
  if (!reg) return;
  const hasAny =
    reg.book ||
    reg.registerOfCompaniesLocation ||
    reg.sheet ||
    reg.folio ||
    reg.section ||
    reg.volume ||
    reg.additionalRegistrationData;
  if (!hasAny) return;

  w.open('RegistrationData');
  w.elem('Book', reg.book);
  w.elem('RegisterOfCompaniesLocation', reg.registerOfCompaniesLocation);
  w.elem('Sheet', reg.sheet);
  w.elem('Folio', reg.folio);
  w.elem('Section', reg.section);
  w.elem('Volume', reg.volume);
  w.elem('AdditionalRegistrationData', reg.additionalRegistrationData);
  w.close('RegistrationData');
}

function writeAdministrativeCentres(
  w: XmlWriter,
  centres: AdministrativeCentre[] | undefined,
): void {
  if (!centres || centres.length === 0) return;
  w.open('AdministrativeCentres');
  for (const centre of centres) {
    w.open('AdministrativeCentre');
    w.elem('CentreCode', centre.centreCode);
    w.elem('RoleTypeCode', centre.roleTypeCode);
    w.elem('Name', centre.name);
    w.elem('FirstSurname', centre.firstSurname);
    w.elem('SecondSurname', centre.secondSurname);
    writeAddress(w, centre.address);
    writeContactDetails(w, centre.contactDetails);
    w.elem('PhysicalGLN', centre.physicalGln);
    w.elem('LogicalOperationalPoint', centre.logicalOperationalPoint);
    w.elem('CentreDescription', centre.centreDescription);
    w.close('AdministrativeCentre');
  }
  w.close('AdministrativeCentres');
}

function writeParty(w: XmlWriter, tag: string, party: PartyInput): void {
  const personType = isIndividualParty(party) ? 'F' : 'J';
  const residenceType =
    party.residenceType ?? (isSpanishAddress(party.address) ? 'R' : 'U');

  w.open(tag);
  w.open('TaxIdentification');
  w.elem('PersonTypeCode', personType);
  w.elem('ResidenceTypeCode', residenceType);
  w.elem('TaxIdentificationNumber', party.taxId);
  w.close('TaxIdentification');

  w.elem('PartyIdentification', party.partyIdentification);
  writeAdministrativeCentres(w, party.administrativeCentres);

  if (isIndividualParty(party)) {
    w.open('Individual');
    w.elem('Name', party.name);
    w.elem('FirstSurname', party.firstSurname);
    w.elem('SecondSurname', party.secondSurname);
    writeAddress(w, party.address);
    writeContactDetails(w, party.contactDetails);
    w.close('Individual');
  } else {
    const legal: LegalEntityPartyInput = party;
    w.open('LegalEntity');
    w.elem('CorporateName', legal.corporateName);
    w.elem('TradeName', legal.tradeName);
    writeRegistrationData(w, legal.registrationData);
    writeAddress(w, legal.address);
    writeContactDetails(w, legal.contactDetails);
    w.close('LegalEntity');
  }

  w.close(tag);
}

function writeTaxOutput(w: XmlWriter, tax: ResolvedTaxOutput): void {
  w.open('Tax');
  w.elem('TaxTypeCode', tax.taxTypeCode);
  w.elem('TaxRate', formatTwoDecimals(tax.taxRate));
  w.amountElem('TaxableBase', tax.taxableBase);
  w.amountElem('TaxAmount', tax.taxAmount);
  if (tax.equivalenceSurcharge !== undefined) {
    w.elem('EquivalenceSurcharge', formatTwoDecimals(tax.equivalenceSurcharge));
    w.amountElem(
      'EquivalenceSurchargeAmount',
      tax.equivalenceSurchargeAmount ?? 0,
    );
  }
  w.close('Tax');
}

function writeTaxWithheld(w: XmlWriter, tax: ResolvedTaxWithheld): void {
  w.open('Tax');
  w.elem('TaxTypeCode', tax.taxTypeCode);
  w.elem('TaxRate', formatTwoDecimals(tax.taxRate));
  w.amountElem('TaxableBase', tax.taxableBase);
  w.amountElem('TaxAmount', tax.taxAmount);
  w.close('Tax');
}

function writeDiscounts(
  w: XmlWriter,
  tag: string,
  discounts: ResolvedDiscount[],
): void {
  if (discounts.length === 0) return;
  w.open(tag);
  for (const d of discounts) {
    w.open('Discount');
    w.elem('DiscountReason', d.reason);
    if (d.rate !== undefined) {
      w.elem('DiscountRate', formatUpToEightDecimals(d.rate, 2));
    }
    w.elem('DiscountAmount', formatUpToEightDecimals(d.amount, 2));
    w.close('Discount');
  }
  w.close(tag);
}

function writeCharges(
  w: XmlWriter,
  tag: string,
  charges: ResolvedCharge[],
): void {
  if (charges.length === 0) return;
  w.open(tag);
  for (const c of charges) {
    w.open('Charge');
    w.elem('ChargeReason', c.reason);
    if (c.rate !== undefined) {
      w.elem('ChargeRate', formatUpToEightDecimals(c.rate, 2));
    }
    w.elem('ChargeAmount', formatUpToEightDecimals(c.amount, 2));
    w.close('Charge');
  }
  w.close(tag);
}

function writeCorrective(
  w: XmlWriter,
  corrective: ResolvedCorrective,
  version: FacturaeVersion,
): void {
  w.open('Corrective');
  w.elem('InvoiceNumber', corrective.invoiceNumber);
  w.elem('InvoiceSeriesCode', corrective.invoiceSeriesCode);
  w.elem('ReasonCode', corrective.reasonCode);
  w.elem('ReasonDescription', corrective.reasonDescription);
  w.open('TaxPeriod');
  w.elem('StartDate', corrective.taxPeriod.startDate);
  w.elem('EndDate', corrective.taxPeriod.endDate);
  w.close('TaxPeriod');
  w.elem('CorrectionMethod', corrective.correctionMethod);
  w.elem('CorrectionMethodDescription', corrective.correctionMethodDescription);
  w.elem('AdditionalReasonDescription', corrective.additionalReasonDescription);
  if (version === '3.2.2') {
    w.elem('InvoiceIssueDate', corrective.invoiceIssueDate);
  }
  w.close('Corrective');
}

function writeAccount(w: XmlWriter, tag: string, account: BankAccount): void {
  w.open(tag);
  if (account.iban) {
    w.elem('IBAN', account.iban);
  } else if (account.accountNumber) {
    w.elem('AccountNumber', account.accountNumber);
  }
  w.elem('BankCode', account.bankCode);
  w.elem('BranchCode', account.branchCode);
  w.elem('BIC', account.bic);
  w.close(tag);
}

function writeInstallments(
  w: XmlWriter,
  installments: ResolvedInstallment[],
): void {
  if (installments.length === 0) return;
  w.open('PaymentDetails');
  for (const inst of installments) {
    w.open('Installment');
    w.elem('InstallmentDueDate', inst.dueDate);
    w.elem('InstallmentAmount', formatTwoDecimals(inst.amount));
    w.elem('PaymentMeans', inst.paymentMeans);
    if (inst.accountToBeCredited) {
      writeAccount(w, 'AccountToBeCredited', inst.accountToBeCredited);
    }
    w.elem(
      'PaymentReconciliationReference',
      inst.paymentReconciliationReference,
    );
    if (inst.accountToBeDebited) {
      writeAccount(w, 'AccountToBeDebited', inst.accountToBeDebited);
    }
    w.elem(
      'CollectionAdditionalInformation',
      inst.collectionAdditionalInformation,
    );
    w.elem('DebitReconciliationReference', inst.debitReconciliationReference);
    w.close('Installment');
  }
  w.close('PaymentDetails');
}

function writeInvoiceLine(w: XmlWriter, line: ResolvedInvoiceLine): void {
  w.open('InvoiceLine');
  w.elem('IssuerContractReference', line.issuerContractReference);
  w.elem('IssuerContractDate', line.issuerContractDate);
  w.elem('IssuerTransactionReference', line.issuerTransactionReference);
  w.elem('IssuerTransactionDate', line.issuerTransactionDate);
  w.elem('ReceiverContractReference', line.receiverContractReference);
  w.elem('ReceiverContractDate', line.receiverContractDate);
  w.elem('ReceiverTransactionReference', line.receiverTransactionReference);
  w.elem('ReceiverTransactionDate', line.receiverTransactionDate);
  w.elem('FileReference', line.fileReference);
  w.elem('FileDate', line.fileDate);
  w.elem('SequenceNumber', line.sequenceNumber);

  if (line.deliveryNotes && line.deliveryNotes.length > 0) {
    w.open('DeliveryNotesReferences');
    for (const dn of line.deliveryNotes) {
      w.open('DeliveryNote');
      w.elem('DeliveryNoteNumber', dn.deliveryNoteNumber);
      w.elem('DeliveryNoteDate', dn.deliveryNoteDate);
      w.close('DeliveryNote');
    }
    w.close('DeliveryNotesReferences');
  }

  w.elem('ItemDescription', line.description);
  w.elem('Quantity', line.quantity);
  w.elem('UnitOfMeasure', line.unitOfMeasure);
  w.elem(
    'UnitPriceWithoutTax',
    formatUpToEightDecimals(line.unitPriceWithoutTax, 2),
  );
  w.elem('TotalCost', formatUpToEightDecimals(line.totalCost, 2));
  writeDiscounts(w, 'DiscountsAndRebates', line.discounts);
  writeCharges(w, 'Charges', line.charges);
  w.elem('GrossAmount', formatUpToEightDecimals(line.grossAmount, 2));

  if (line.taxesWithheld.length > 0) {
    w.open('TaxesWithheld');
    for (const tax of line.taxesWithheld) {
      writeTaxWithheld(w, tax);
    }
    w.close('TaxesWithheld');
  }

  w.open('TaxesOutputs');
  for (const tax of line.taxesOutputs) {
    writeTaxOutput(w, tax);
  }
  w.close('TaxesOutputs');

  if (line.lineItemPeriod) {
    w.open('LineItemPeriod');
    w.elem('StartDate', line.lineItemPeriod.startDate);
    w.elem('EndDate', line.lineItemPeriod.endDate);
    w.close('LineItemPeriod');
  }
  w.elem('TransactionDate', line.transactionDate);
  w.elem('AdditionalLineItemInformation', line.additionalInfo);
  w.elem('ArticleCode', line.articleCode);
  w.close('InvoiceLine');
}

function writeInvoice(
  w: XmlWriter,
  invoice: ResolvedInvoice,
  version: FacturaeVersion,
): void {
  w.open('Invoice');

  // InvoiceHeader
  w.open('InvoiceHeader');
  w.elem('InvoiceNumber', invoice.number);
  w.elem('InvoiceSeriesCode', invoice.seriesCode);
  w.elem('InvoiceDocumentType', invoice.documentType);
  w.elem('InvoiceClass', invoice.invoiceClass);
  if (invoice.corrective) {
    writeCorrective(w, invoice.corrective, version);
  }
  w.close('InvoiceHeader');

  // InvoiceIssueData
  w.open('InvoiceIssueData');
  w.elem('IssueDate', invoice.issueDate);
  w.elem('OperationDate', invoice.operationDate);
  if (invoice.placeOfIssue) {
    w.open('PlaceOfIssue');
    w.elem('PostCode', invoice.placeOfIssue.postCode);
    w.elem(
      'PlaceOfIssueDescription',
      invoice.placeOfIssue.placeOfIssueDescription,
    );
    w.close('PlaceOfIssue');
  }
  if (invoice.invoicingPeriod) {
    w.open('InvoicingPeriod');
    w.elem('StartDate', invoice.invoicingPeriod.startDate);
    w.elem('EndDate', invoice.invoicingPeriod.endDate);
    w.close('InvoicingPeriod');
  }
  w.elem('InvoiceCurrencyCode', invoice.currency);
  w.elem('TaxCurrencyCode', invoice.taxCurrency);
  w.elem('LanguageName', invoice.language);
  if (version === '3.2.2') {
    w.elem('InvoiceDescription', invoice.invoiceDescription);
    w.elem(
      'ReceiverTransactionReference',
      invoice.receiverTransactionReference,
    );
    w.elem('FileReference', invoice.fileReference);
    w.elem('ReceiverContractReference', invoice.receiverContractReference);
  }
  w.close('InvoiceIssueData');

  // TaxesOutputs
  w.open('TaxesOutputs');
  for (const tax of invoice.taxesOutputs) {
    writeTaxOutput(w, tax);
  }
  w.close('TaxesOutputs');

  // TaxesWithheld
  if (invoice.taxesWithheld.length > 0) {
    w.open('TaxesWithheld');
    for (const tax of invoice.taxesWithheld) {
      writeTaxWithheld(w, tax);
    }
    w.close('TaxesWithheld');
  }

  // InvoiceTotals
  const t = invoice.totals;
  w.open('InvoiceTotals');
  w.elem('TotalGrossAmount', formatTwoDecimals(t.totalGrossAmount));
  writeDiscounts(w, 'GeneralDiscounts', t.generalDiscounts);
  writeCharges(w, 'GeneralSurcharges', t.generalSurcharges);
  if (t.totalGeneralDiscounts !== undefined) {
    w.elem('TotalGeneralDiscounts', formatTwoDecimals(t.totalGeneralDiscounts));
  }
  if (t.totalGeneralSurcharges !== undefined) {
    w.elem(
      'TotalGeneralSurcharges',
      formatTwoDecimals(t.totalGeneralSurcharges),
    );
  }
  w.elem(
    'TotalGrossAmountBeforeTaxes',
    formatTwoDecimals(t.totalGrossAmountBeforeTaxes),
  );
  w.elem('TotalTaxOutputs', formatTwoDecimals(t.totalTaxOutputs));
  w.elem('TotalTaxesWithheld', formatTwoDecimals(t.totalTaxesWithheld));
  w.elem('InvoiceTotal', formatTwoDecimals(t.invoiceTotal));

  if (t.subsidies.length > 0) {
    w.open('Subsidies');
    for (const s of t.subsidies) {
      w.open('Subsidy');
      w.elem('SubsidyDescription', s.description);
      if (s.rate !== undefined) {
        w.elem('SubsidyRate', formatUpToEightDecimals(s.rate, 2));
      }
      w.elem('SubsidyAmount', formatTwoDecimals(s.amount));
      w.close('Subsidy');
    }
    w.close('Subsidies');
  }

  if (t.paymentsOnAccount.length > 0) {
    w.open('PaymentsOnAccount');
    for (const p of t.paymentsOnAccount) {
      w.open('PaymentOnAccount');
      w.elem('PaymentOnAccountDate', p.date);
      w.elem('PaymentOnAccountAmount', formatTwoDecimals(p.amount));
      w.close('PaymentOnAccount');
    }
    w.close('PaymentsOnAccount');
  }

  if (t.totalFinancialExpenses !== undefined) {
    w.elem(
      'TotalFinancialExpenses',
      formatTwoDecimals(t.totalFinancialExpenses),
    );
  }

  w.elem('TotalOutstandingAmount', formatTwoDecimals(t.totalOutstandingAmount));

  if (t.totalPaymentsOnAccount !== undefined) {
    w.elem(
      'TotalPaymentsOnAccount',
      formatTwoDecimals(t.totalPaymentsOnAccount),
    );
  }

  if (t.amountsWithheld) {
    w.open('AmountsWithheld');
    w.elem('WithholdingReason', t.amountsWithheld.reason);
    if (t.amountsWithheld.rate !== undefined) {
      w.elem(
        'WithholdingRate',
        formatUpToEightDecimals(t.amountsWithheld.rate, 2),
      );
    }
    w.elem('WithholdingAmount', formatTwoDecimals(t.amountsWithheld.amount));
    w.close('AmountsWithheld');
  }

  w.elem('TotalExecutableAmount', formatTwoDecimals(t.totalExecutableAmount));
  w.close('InvoiceTotals');

  // Items
  w.open('Items');
  for (const line of invoice.lines) {
    writeInvoiceLine(w, line);
  }
  w.close('Items');

  // PaymentDetails
  writeInstallments(w, invoice.paymentDetails);

  // LegalLiterals
  if (invoice.legalLiterals.length > 0) {
    w.open('LegalLiterals');
    for (const literal of invoice.legalLiterals) {
      w.elem('LegalReference', literal);
    }
    w.close('LegalLiterals');
  }

  // AdditionalData
  if (invoice.additionalData) {
    const ad = invoice.additionalData;
    const hasAny =
      ad.relatedInvoice ||
      ad.attachments.length > 0 ||
      ad.invoiceAdditionalInformation;
    if (hasAny) {
      w.open('AdditionalData');
      w.elem('RelatedInvoice', ad.relatedInvoice);
      if (ad.attachments.length > 0) {
        w.open('RelatedDocuments');
        for (const att of ad.attachments) {
          w.open('Attachment');
          w.elem('AttachmentCompressionAlgorithm', att.compressionAlgorithm);
          w.elem('AttachmentFormat', att.format);
          w.elem('AttachmentEncoding', att.encoding);
          w.elem('AttachmentDescription', att.description);
          w.elem('AttachmentData', att.data);
          w.close('Attachment');
        }
        w.close('RelatedDocuments');
      }
      w.elem('InvoiceAdditionalInformation', ad.invoiceAdditionalInformation);
      w.close('AdditionalData');
    }
  }

  w.close('Invoice');
}

/**
 * Serializes a resolved `FacturaeDocument` into an official Facturae 3.2.2 or 3.2.1 XML string.
 */
export function toFacturaeXml(
  doc: FacturaeDocument,
  options?: XmlSerializeOptions,
): string {
  const w = new XmlWriter(options);
  const namespace = FACTURAE_NAMESPACES[doc.schemaVersion];

  w.raw('<?xml version="1.0" encoding="UTF-8"?>');
  w.open('fe:Facturae', {
    'xmlns:ds': XMLDSIG_NAMESPACE,
    'xmlns:fe': namespace,
  });

  // FileHeader
  w.open('FileHeader');
  w.elem('SchemaVersion', doc.schemaVersion);
  w.elem('Modality', doc.modality);
  w.elem('InvoiceIssuerType', doc.issuerType);
  w.open('Batch');
  w.elem('BatchIdentifier', doc.batch.batchIdentifier);
  w.elem('InvoicesCount', doc.batch.invoicesCount);
  w.amountElem('TotalInvoicesAmount', doc.batch.totalInvoicesAmount);
  w.amountElem('TotalOutstandingAmount', doc.batch.totalOutstandingAmount);
  w.amountElem('TotalExecutableAmount', doc.batch.totalExecutableAmount);
  w.elem('InvoiceCurrencyCode', doc.batch.invoiceCurrencyCode);
  w.close('Batch');
  w.close('FileHeader');

  // Parties
  w.open('Parties');
  writeParty(w, 'SellerParty', doc.seller);
  writeParty(w, 'BuyerParty', doc.buyer);
  w.close('Parties');

  // Invoices
  w.open('Invoices');
  for (const invoice of doc.invoices) {
    writeInvoice(w, invoice, doc.schemaVersion);
  }
  w.close('Invoices');

  w.close('fe:Facturae');

  return `${w.toString()}\n`;
}
