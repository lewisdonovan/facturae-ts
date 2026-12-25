import type {
  AdminCentreRoleCode,
  AttachmentCompression,
  AttachmentEncoding,
  AttachmentFormat,
  CorrectionMethodCode,
  CorrectiveReasonCode,
  FacturaeVersion,
  PaymentMeansCode,
  TaxTypeCode,
  UnitOfMeasureCode,
} from './constants.js';

export type PersonTypeCode = 'F' | 'J';
export type ResidenceTypeCode = 'E' | 'R' | 'U';
export type Modality = 'I' | 'L';
export type InvoiceIssuerType = 'EM' | 'RE' | 'TE';
export type InvoiceDocumentType = 'FC' | 'FA' | 'AF';
export type InvoiceClass = 'OO' | 'OR' | 'OC' | 'CO' | 'CR' | 'CC';

export interface SpanishAddress {
  address: string;
  postCode: string;
  town: string;
  province: string;
  countryCode?: string; // defaults to 'ESP'
}

export interface OverseasAddress {
  address: string;
  postCodeAndTown: string;
  province: string;
  countryCode: string; // ISO 3166-1 alpha-3 e.g. 'FRA', 'DEU', 'USA'
}

export type PartyAddress = SpanishAddress | OverseasAddress;

export interface ContactDetails {
  telephone?: string;
  teleFax?: string;
  webAddress?: string;
  electronicMail?: string;
  contactPersons?: string;
  cnoCnae?: string;
  ineTownCode?: string;
  additionalContactDetails?: string;
}

export interface RegistrationData {
  book?: string;
  registerOfCompaniesLocation?: string;
  sheet?: string;
  folio?: string;
  section?: string;
  volume?: string;
  additionalRegistrationData?: string;
}

export interface AdministrativeCentre {
  centreCode: string;
  roleTypeCode: AdminCentreRoleCode;
  name?: string;
  firstSurname?: string;
  secondSurname?: string;
  address: PartyAddress;
  contactDetails?: ContactDetails;
  physicalGln?: string;
  logicalOperationalPoint?: string;
  centreDescription?: string;
}

export interface LegalEntityPartyInput {
  personType?: 'J';
  residenceType?: ResidenceTypeCode; // defaults to 'R' if SpanishAddress else 'U' or 'E'
  taxId: string;
  partyIdentification?: string;
  corporateName: string;
  tradeName?: string;
  registrationData?: RegistrationData;
  address: PartyAddress;
  contactDetails?: ContactDetails;
  administrativeCentres?: AdministrativeCentre[];
}

export interface IndividualPartyInput {
  personType: 'F';
  residenceType?: ResidenceTypeCode;
  taxId: string;
  partyIdentification?: string;
  name: string;
  firstSurname: string;
  secondSurname?: string;
  address: PartyAddress;
  contactDetails?: ContactDetails;
  administrativeCentres?: AdministrativeCentre[];
}

export type PartyInput = LegalEntityPartyInput | IndividualPartyInput;

export interface PeriodDates {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
}

export interface DiscountInput {
  reason: string;
  rate?: number;
  amount?: number;
}

export interface ResolvedDiscount {
  reason: string;
  rate?: number;
  amount: number;
}

export interface ChargeInput {
  reason: string;
  rate?: number;
  amount?: number;
}

export interface ResolvedCharge {
  reason: string;
  rate?: number;
  amount: number;
}

export interface LineTaxInput {
  taxTypeCode?: TaxTypeCode; // defaults to '01' (IVA)
  taxRate: number;
  taxableBase?: number;
  taxAmount?: number;
  equivalenceSurcharge?: number;
  equivalenceSurchargeAmount?: number;
}

export interface LineWithholdingInput {
  taxTypeCode?: TaxTypeCode; // defaults to '04' (IRPF)
  taxRate: number;
  taxableBase?: number;
  taxAmount?: number;
}

export interface ResolvedTaxOutput {
  taxTypeCode: TaxTypeCode;
  taxRate: number;
  taxableBase: number;
  taxAmount: number;
  equivalenceSurcharge?: number;
  equivalenceSurchargeAmount?: number;
}

export interface ResolvedTaxWithheld {
  taxTypeCode: TaxTypeCode;
  taxRate: number;
  taxableBase: number;
  taxAmount: number;
}

export interface DeliveryNoteReference {
  deliveryNoteNumber: string;
  deliveryNoteDate?: string;
}

export interface InvoiceLineInput {
  description: string;
  quantity: number;
  unitPriceWithoutTax: number;
  unitOfMeasure?: UnitOfMeasureCode;
  totalCost?: number;
  discounts?: DiscountInput[];
  charges?: ChargeInput[];
  grossAmount?: number;
  taxes: LineTaxInput[];
  taxesWithheld?: LineWithholdingInput[];
  issuerContractReference?: string;
  issuerContractDate?: string;
  issuerTransactionReference?: string;
  issuerTransactionDate?: string;
  receiverContractReference?: string;
  receiverContractDate?: string;
  receiverTransactionReference?: string;
  receiverTransactionDate?: string;
  fileReference?: string;
  fileDate?: string;
  sequenceNumber?: number;
  deliveryNotes?: DeliveryNoteReference[];
  lineItemPeriod?: PeriodDates;
  transactionDate?: string;
  additionalInfo?: string;
  articleCode?: string;
}

export interface ResolvedInvoiceLine {
  description: string;
  quantity: number;
  unitPriceWithoutTax: number;
  unitOfMeasure?: UnitOfMeasureCode;
  totalCost: number;
  discounts: ResolvedDiscount[];
  charges: ResolvedCharge[];
  grossAmount: number;
  taxesOutputs: ResolvedTaxOutput[];
  taxesWithheld: ResolvedTaxWithheld[];
  issuerContractReference?: string;
  issuerContractDate?: string;
  issuerTransactionReference?: string;
  issuerTransactionDate?: string;
  receiverContractReference?: string;
  receiverContractDate?: string;
  receiverTransactionReference?: string;
  receiverTransactionDate?: string;
  fileReference?: string;
  fileDate?: string;
  sequenceNumber?: number;
  deliveryNotes?: DeliveryNoteReference[];
  lineItemPeriod?: PeriodDates;
  transactionDate?: string;
  additionalInfo?: string;
  articleCode?: string;
}

export interface CorrectiveInput {
  invoiceNumber?: string;
  invoiceSeriesCode?: string;
  reasonCode: CorrectiveReasonCode;
  reasonDescription?: string;
  taxPeriod: PeriodDates;
  correctionMethod: CorrectionMethodCode;
  correctionMethodDescription?: string;
  additionalReasonDescription?: string;
  invoiceIssueDate?: string; // 3.2.2 only
}

export interface ResolvedCorrective {
  invoiceNumber?: string;
  invoiceSeriesCode?: string;
  reasonCode: CorrectiveReasonCode;
  reasonDescription: string;
  taxPeriod: PeriodDates;
  correctionMethod: CorrectionMethodCode;
  correctionMethodDescription: string;
  additionalReasonDescription?: string;
  invoiceIssueDate?: string;
}

export interface BankAccount {
  iban?: string;
  accountNumber?: string;
  bankCode?: string;
  branchCode?: string;
  bic?: string;
}

export interface InstallmentInput {
  dueDate: string; // YYYY-MM-DD
  amount?: number; // auto-filled when single installment
  paymentMeans: PaymentMeansCode;
  accountToBeCredited?: BankAccount;
  paymentReconciliationReference?: string;
  accountToBeDebited?: BankAccount;
  collectionAdditionalInformation?: string;
  debitReconciliationReference?: string;
}

export interface ResolvedInstallment {
  dueDate: string;
  amount: number;
  paymentMeans: PaymentMeansCode;
  accountToBeCredited?: BankAccount;
  paymentReconciliationReference?: string;
  accountToBeDebited?: BankAccount;
  collectionAdditionalInformation?: string;
  debitReconciliationReference?: string;
}

export interface AttachmentInput {
  data: string | Uint8Array;
  format: AttachmentFormat;
  encoding?: AttachmentEncoding;
  compressionAlgorithm?: AttachmentCompression;
  description?: string;
}

export interface ResolvedAttachment {
  data: string;
  format: AttachmentFormat;
  encoding: AttachmentEncoding;
  compressionAlgorithm: AttachmentCompression;
  description?: string;
}

export interface SubsidyInput {
  description: string;
  rate?: number;
  amount: number;
}

export interface PaymentOnAccountInput {
  date: string;
  amount: number;
}

export interface AmountsWithheldInput {
  reason: string;
  rate?: number;
  amount: number;
}

export interface AdditionalDataInput {
  relatedInvoice?: string;
  attachments?: AttachmentInput[];
  invoiceAdditionalInformation?: string;
}

export interface ResolvedAdditionalData {
  relatedInvoice?: string;
  attachments: ResolvedAttachment[];
  invoiceAdditionalInformation?: string;
}

export interface InvoiceInput {
  number: string;
  seriesCode?: string;
  documentType?: InvoiceDocumentType; // defaults to 'FC'
  invoiceClass?: InvoiceClass; // defaults to 'OR' if corrective else 'OO'
  corrective?: CorrectiveInput;
  issueDate: string; // YYYY-MM-DD
  operationDate?: string;
  placeOfIssue?: {
    postCode?: string;
    placeOfIssueDescription?: string;
  };
  invoicingPeriod?: PeriodDates;
  currency?: string; // defaults to 'EUR'
  taxCurrency?: string; // defaults to 'EUR'
  language?: string; // defaults to 'es'
  invoiceDescription?: string; // 3.2.2 only
  receiverTransactionReference?: string; // 3.2.2 only
  fileReference?: string; // 3.2.2 only
  receiverContractReference?: string; // 3.2.2 only
  lines: InvoiceLineInput[];
  generalDiscounts?: DiscountInput[];
  generalSurcharges?: ChargeInput[];
  subsidies?: SubsidyInput[];
  paymentsOnAccount?: PaymentOnAccountInput[];
  amountsWithheld?: AmountsWithheldInput;
  totalFinancialExpenses?: number;
  paymentDetails?: InstallmentInput[];
  legalLiterals?: string[];
  additionalData?: AdditionalDataInput;
}

export interface ResolvedInvoiceTotals {
  totalGrossAmount: number;
  generalDiscounts: ResolvedDiscount[];
  generalSurcharges: ResolvedCharge[];
  totalGeneralDiscounts?: number;
  totalGeneralSurcharges?: number;
  totalGrossAmountBeforeTaxes: number;
  totalTaxOutputs: number;
  totalTaxesWithheld: number;
  invoiceTotal: number;
  subsidies: SubsidyInput[];
  paymentsOnAccount: PaymentOnAccountInput[];
  totalFinancialExpenses?: number;
  totalOutstandingAmount: number;
  totalPaymentsOnAccount?: number;
  amountsWithheld?: AmountsWithheldInput;
  totalExecutableAmount: number;
}

export interface ResolvedInvoice {
  number: string;
  seriesCode?: string;
  documentType: InvoiceDocumentType;
  invoiceClass: InvoiceClass;
  corrective?: ResolvedCorrective;
  issueDate: string;
  operationDate?: string;
  placeOfIssue?: {
    postCode?: string;
    placeOfIssueDescription?: string;
  };
  invoicingPeriod?: PeriodDates;
  currency: string;
  taxCurrency: string;
  language: string;
  invoiceDescription?: string;
  receiverTransactionReference?: string;
  fileReference?: string;
  receiverContractReference?: string;
  taxesOutputs: ResolvedTaxOutput[];
  taxesWithheld: ResolvedTaxWithheld[];
  totals: ResolvedInvoiceTotals;
  lines: ResolvedInvoiceLine[];
  paymentDetails: ResolvedInstallment[];
  legalLiterals: string[];
  additionalData?: ResolvedAdditionalData;
}

export interface ResolvedBatch {
  batchIdentifier: string;
  invoicesCount: number;
  totalInvoicesAmount: number;
  totalOutstandingAmount: number;
  totalExecutableAmount: number;
  invoiceCurrencyCode: string;
}

export interface FacturaeInput {
  schemaVersion?: FacturaeVersion; // defaults to '3.2.2'
  modality?: Modality; // defaults to 'I' for 1 invoice, 'L' for multiple
  issuerType?: InvoiceIssuerType; // defaults to 'EM'
  batchIdentifier?: string;
  currency?: string; // defaults to 'EUR'
  seller: PartyInput;
  buyer: PartyInput;
  invoices: InvoiceInput[];
}

export interface FacturaeDocument {
  schemaVersion: FacturaeVersion;
  modality: Modality;
  issuerType: InvoiceIssuerType;
  batch: ResolvedBatch;
  seller: PartyInput;
  buyer: PartyInput;
  invoices: ResolvedInvoice[];
}
