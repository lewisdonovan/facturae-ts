export const FACTURAE_VERSIONS = ['3.2.1', '3.2.2'] as const;

export type FacturaeVersion = (typeof FACTURAE_VERSIONS)[number];
