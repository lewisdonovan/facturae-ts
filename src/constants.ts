export const FACTURAE_VERSIONS = ['3.2.1', '3.2.2'] as const;

export type FacturaeVersion = (typeof FACTURAE_VERSIONS)[number];

export const FACTURAE_NAMESPACES: Record<FacturaeVersion, string> = {
  '3.2.1': 'http://www.facturae.es/Facturae/2014/v3.2.1/Facturae',
  '3.2.2': 'http://www.facturae.gob.es/formato/Versiones/Facturaev3_2_2.xml',
};

export const XMLDSIG_NAMESPACE = 'http://www.w3.org/2000/09/xmldsig#';

export const TAX_TYPE_CODES = {
  IVA: '01',
  IPSI: '02',
  IGIC: '03',
  IRPF: '04',
  OTHER: '05',
  ITPAJD: '06',
  IE: '07',
  RA: '08',
  IGTECM: '09',
  IECDPCAC: '10',
  IIIMAB: '11',
  ICIO: '12',
  IMVDN: '13',
  IMSN: '14',
  IMGSN: '15',
  IMPN: '16',
  REIVA: '17',
  REIGIC: '18',
  REIPSI: '19',
} as const;

export type TaxTypeCode =
  | '01'
  | '02'
  | '03'
  | '04'
  | '05'
  | '06'
  | '07'
  | '08'
  | '09'
  | '10'
  | '11'
  | '12'
  | '13'
  | '14'
  | '15'
  | '16'
  | '17'
  | '18'
  | '19'
  | '20'
  | '21'
  | '22'
  | '23'
  | '24'
  | '25'
  | '26'
  | '27'
  | '28'
  | '29';

export const PAYMENT_MEANS = {
  IN_CASH: '01',
  DIRECT_DEBIT: '02',
  RECEIPT: '03',
  CREDIT_TRANSFER: '04',
  ACCEPTED_BILL_OF_EXCHANGE: '05',
  DOCUMENTARY_CREDIT: '06',
  CONTRACT_AWARD: '07',
  BILL_OF_EXCHANGE: '08',
  TRANSFERABLE_IOU: '09',
  IOU: '10',
  CHEQUE: '11',
  REIMBURSEMENT: '12',
  SPECIAL: '13',
  SET_OFF_BY_RECIPIENT: '14',
  POSTGIRO: '15',
  CERTIFIED_CHEQUE: '16',
  BANKERS_DRAFT: '17',
  DEFERRED_PAYMENT: '18',
  PAYMENT_BY_CARD: '19',
} as const;

export type PaymentMeansCode = (typeof PAYMENT_MEANS)[keyof typeof PAYMENT_MEANS];

export const ADMIN_CENTRE_ROLES = {
  FISCAL_OFFICE: '01', // Oficina Contable
  MANAGING_BODY: '02', // Órgano Gestor
  PROCESSING_UNIT: '03', // Unidad Tramitadora
  PROPOSING_BODY: '04', // Órgano Proponente
} as const;

export type AdminCentreRoleCode =
  (typeof ADMIN_CENTRE_ROLES)[keyof typeof ADMIN_CENTRE_ROLES];

export const UNIT_OF_MEASURE = {
  UNITS: '01',
  HOURS: '02',
  KILOGRAMS: '03',
  LITERS: '04',
  OTHER: '05',
  BOXES: '06',
  TRAYS: '07',
  BARRELS: '08',
  JERRICANS: '09',
  BAGS: '10',
  CARBOYS: '11',
  BOTTLES: '12',
  CANISTERS: '13',
  TETRA_BRIKS: '14',
  CENTILITERS: '15',
  CENTIMETERS: '16',
  BINS: '17',
  DOZENS: '18',
  CASES: '19',
  DEMIJOHNS: '20',
  GRAMS: '21',
  KILOMETERS: '22',
  CANS: '23',
  BUNCHES: '24',
  METERS: '25',
  MILLIMETERS: '26',
  SIX_PACKS: '27',
  PACKAGES: '28',
  PORTIONS: '29',
  ROLLS: '30',
  ENVELOPES: '31',
  TUBS: '32',
  CUBIC_METERS: '33',
  SECONDS: '34',
  WATTS: '35',
  KILOWATT_HOURS: '36', // 3.2.2 only
} as const;

export type UnitOfMeasureCode =
  (typeof UNIT_OF_MEASURE)[keyof typeof UNIT_OF_MEASURE];

export const CORRECTIVE_REASON_DESCRIPTIONS = {
  '01': 'Número de la factura',
  '02': 'Serie de la factura',
  '03': 'Fecha expedición',
  '04': 'Nombre y apellidos/Razón Social-Emisor',
  '05': 'Nombre y apellidos/Razón Social-Receptor',
  '06': 'Identificación fiscal Emisor/obligado',
  '07': 'Identificación fiscal Receptor',
  '08': 'Domicilio Emisor/Obligado',
  '09': 'Domicilio Receptor',
  '10': 'Detalle Operación',
  '11': 'Porcentaje impositivo a aplicar',
  '12': 'Cuota tributaria a aplicar',
  '13': 'Fecha/Periodo a aplicar',
  '14': 'Clase de factura',
  '15': 'Literales legales',
  '16': 'Base imponible',
  '80': 'Cálculo de cuotas repercutidas',
  '81': 'Cálculo de cuotas retenidas',
  '82': 'Base imponible modificada por devolución de envases / embalajes',
  '83': 'Base imponible modificada por descuentos y bonificaciones',
  '84': 'Base imponible modificada por resolución firme, judicial o administrativa',
  '85': 'Base imponible modificada cuotas repercutidas no satisfechas. Auto de declaración de concurso',
} as const;

export type CorrectiveReasonCode = keyof typeof CORRECTIVE_REASON_DESCRIPTIONS;

export const CORRECTION_METHOD_DESCRIPTIONS = {
  '01': 'Rectificación íntegra',
  '02': 'Rectificación por diferencias',
  '03': 'Rectificación por descuento por volumen de operaciones durante un periodo',
  '04': 'Autorizadas por la Agencia Tributaria',
} as const;

export type CorrectionMethodCode = keyof typeof CORRECTION_METHOD_DESCRIPTIONS;

export type AttachmentFormat =
  | 'xml'
  | 'doc'
  | 'gif'
  | 'rtf'
  | 'pdf'
  | 'xls'
  | 'jpg'
  | 'bmp'
  | 'tiff'
  | 'html';

export type AttachmentEncoding = 'BASE64' | 'BER' | 'DER' | 'NONE';

export type AttachmentCompression = 'ZIP' | 'GZIP' | 'NONE';
