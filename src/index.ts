export {
  ADMIN_CENTRE_ROLES,
  CORRECTION_METHOD_DESCRIPTIONS,
  CORRECTIVE_REASON_DESCRIPTIONS,
  FACTURAE_NAMESPACES,
  FACTURAE_VERSIONS,
  PAYMENT_MEANS,
  TAX_TYPE_CODES,
  UNIT_OF_MEASURE,
  XMLDSIG_NAMESPACE,
  type AdminCentreRoleCode,
  type AttachmentCompression,
  type AttachmentEncoding,
  type AttachmentFormat,
  type CorrectionMethodCode,
  type CorrectiveReasonCode,
  type FacturaeVersion,
  type PaymentMeansCode,
  type TaxTypeCode,
  type UnitOfMeasureCode,
} from './constants.js';

export {
  FacturaeBuilder,
  buildFacturae,
  createFacturae,
} from './builder.js';

export {
  formatTwoDecimals,
  formatUpToEightDecimals,
  roundHalfUp,
} from './rounding.js';

export {
  detectSchemaVersion,
  getSchemaPath,
  validateXmlAgainstXsd,
  type XsdValidationResult,
} from './schemas.js';

export { toFacturaeXml, type XmlSerializeOptions } from './xml.js';

export {
  isValidSpanishTaxId,
  normalizeSpanishTaxId,
  validateCif,
  validateNie,
  validateNif,
  validateSpanishTaxId,
  type SpanishTaxIdKind,
  type TaxIdValidationResult,
} from './validation/tax-id.js';

export {
  FacturaeValidationError,
  assertValidFacturae,
  validateFacturae,
  type ValidateFacturaeOptions,
  type ValidationIssue,
  type ValidationResult,
  type ValidationSeverity,
} from './validation/invoice.js';

export type {
  AdditionalDataInput,
  AdministrativeCentre,
  AmountsWithheldInput,
  AttachmentInput,
  BankAccount,
  ChargeInput,
  ContactDetails,
  CorrectiveInput,
  DeliveryNoteReference,
  DiscountInput,
  FacturaeDocument,
  FacturaeInput,
  IndividualPartyInput,
  InstallmentInput,
  InvoiceClass,
  InvoiceDocumentType,
  InvoiceInput,
  InvoiceIssuerType,
  InvoiceLineInput,
  LegalEntityPartyInput,
  LineTaxInput,
  LineWithholdingInput,
  Modality,
  OverseasAddress,
  PartyAddress,
  PartyInput,
  PaymentOnAccountInput,
  PeriodDates,
  PersonTypeCode,
  RegistrationData,
  ResidenceTypeCode,
  ResolvedAdditionalData,
  ResolvedAttachment,
  ResolvedBatch,
  ResolvedCharge,
  ResolvedCorrective,
  ResolvedDiscount,
  ResolvedInstallment,
  ResolvedInvoice,
  ResolvedInvoiceLine,
  ResolvedInvoiceTotals,
  ResolvedTaxOutput,
  ResolvedTaxWithheld,
  SpanishAddress,
  SubsidyInput,
} from './types.js';
