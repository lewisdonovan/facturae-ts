# Official XML Schema Definitions (XSD)

This directory bundles official XML Schema files used to validate generated and signed Facturae documents offline without network access.

## Included Schemas

- **`Facturaev3_2_2.xsd`** — Official Facturae v3.2.2 XML Schema (`http://www.facturae.gob.es/formato/Versiones/Facturaev3_2_2.xml`).
  - Publisher: Secretaría de Estado de Digitalización e Inteligencia Artificial / Ministerio para la Transformación Digital y de la Función Pública (Government of Spain), published at [facturae.gob.es](https://www.facturae.gob.es/).
  - Note: `schemaLocation` for `http://www.w3.org/2000/09/xmldsig#` points to the local sibling file `xmldsig-core-schema.xsd` so offline validation works with no external network requests.

- **`Facturaev3_2_1.xsd`** — Official Facturae v3.2.1 XML Schema (`http://www.facturae.es/Facturae/2014/v3.2.1/Facturae`).
  - Publisher: Government of Spain, published at [facturae.gob.es](https://www.facturae.gob.es/).
  - Note: `schemaLocation` for `http://www.w3.org/2000/09/xmldsig#` points to the local sibling file `xmldsig-core-schema.xsd`.

- **`xmldsig-core-schema.xsd`** — W3C XML-Signature Syntax and Processing Schema (`http://www.w3.org/2000/09/xmldsig#`).
  - Publisher: World Wide Web Consortium (W3C), published at [w3.org/TR/xmldsig-core/xmldsig-core-schema.xsd](https://www.w3.org/TR/xmldsig-core/xmldsig-core-schema.xsd).
  - License: W3C Software and Document License.

## Licensing Notice

The MIT license of `facturae-ts` applies to the TypeScript source code, tests, examples, and documentation in this repository. The official XML Schema files in this directory remain the property of their respective publishers (Government of Spain / W3C) and are redistributed solely for standards conformance and offline validation.
