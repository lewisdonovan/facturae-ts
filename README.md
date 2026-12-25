# facturae-ts

**Build, validate, and XAdES-EPES sign Spanish Facturae 3.2.2 and 3.2.1 e-invoices in TypeScript and Node.js.**

[![CI](https://github.com/lewisdonovan/facturae-ts/actions/workflows/ci.yml/badge.svg)](https://github.com/lewisdonovan/facturae-ts/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue.svg)](https://www.typescriptlang.org/)
[![Sponsors](https://img.shields.io/github/sponsors/lewisdonovan?label=Sponsor&logo=github)](https://github.com/sponsors/lewisdonovan)

`facturae-ts` is a zero-bloat, strongly typed library for generating Spanish **Facturae** electronic invoices (for **FACe** public sector billing and **Ley Crea y Crece** / Real Decreto 238/2026 B2B e-invoicing), validating Spanish tax IDs and invoice arithmetic, checking offline against the official XSDs, and signing with **XAdES-EPES** (Facturae v3.1 policy) + optional RFC 3161 TSA timestamps.

---

## 30-Second Quick Start

```bash
npm install facturae-ts
```

```ts
import { readFile } from 'node:fs/promises';
import {
  PAYMENT_MEANS,
  TAX_TYPE_CODES,
  assertValidFacturae,
  createFacturae,
  signFacturaeXml,
  toFacturaeXml,
} from 'facturae-ts';

// 1. Build a Facturae 3.2.2 invoice (totals and tax summaries are computed automatically)
const doc = createFacturae('3.2.2')
  .seller({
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
    number: '2026-0001',
    seriesCode: 'A',
    issueDate: '2026-03-15',
    lines: [
      {
        description: 'Consultoría TypeScript',
        quantity: 10,
        unitPriceWithoutTax: 100,
        taxes: [{ taxTypeCode: TAX_TYPE_CODES.IVA, taxRate: 21 }],
      },
    ],
    paymentDetails: [
      {
        dueDate: '2026-04-15',
        paymentMeans: PAYMENT_MEANS.CREDIT_TRANSFER,
        accountToBeCredited: { iban: 'ES9121000418450200051332' },
      },
    ],
  })
  .build();

// 2. Validate Spanish NIF/CIF/NIE checksums and invoice maths
assertValidFacturae(doc);

// 3. Serialize to XSD-compliant XML
const xml = toFacturaeXml(doc);

// 4. Sign with XAdES-EPES (Facturae v3.1 policy) from a PKCS#12 (.p12 / .pfx) certificate
const signedXml = await signFacturaeXml(xml, {
  pkcs12: await readFile('./cert.p12'),
  passphrase: process.env.CERT_PASSPHRASE!,
  role: 'emisor',
  // Optional XAdES-T timestamp:
  // tsa: { url: 'https://tsa.example.com/rfc3161' },
});
```

---

## Features

- **Facturae 3.2.2 and 3.2.1** — Fluent builder (`createFacturae`) and plain-object API (`buildFacturae`), automatically omitting 3.2.2-only elements when targeting 3.2.1.
- **Parties & FACe DIR3** — Companies (`LegalEntity`), individuals/autónomos (`Individual`), Spanish (`AddressInSpain`) and foreign (`OverseasAddress`) addresses, mercantile registry data, and `AdministrativeCentres` (Oficina Contable `01`, Órgano Gestor `02`, Unidad Tramitadora `03`, Órgano Proponente `04`).
- **Taxes & Totals** — Automatic half-up rounding and aggregation for **IVA** (`01`), **IPSI** (`02`), **IGIC** (`03`), **IRPF** withholding (`04`), and **recargo de equivalencia**.
- **Discounts, Charges, Payments & Attachments** — Line-level and general discounts/surcharges, subsidies, payments on account, installments with IBAN/BIC, legal literals, and base64 attachments.
- **Corrective Invoices & Batches** — Full `Corrective` (facturas rectificativas) support with official XSD reason/method descriptions, plus multi-invoice batches (`Modality: 'L'`).
- **Validation Helpers** — Spanish NIF/CIF/NIE checksum validation, full line/invoice/batch arithmetic checks, and offline XSD validation against bundled official `Facturaev3_2_2.xsd` and `Facturaev3_2_1.xsd`.
- **XAdES-EPES Signing & Verification** — Enveloped XMLDSig + XAdES-EPES 1.3.2 with the official Facturae v3.1 signature policy (`politica_de_firma_formato_facturae_v3_1.pdf`), PKCS#12 (`.p12`/`.pfx`) and PEM support, optional RFC 3161 TSA timestamping (`XAdES-T`), and built-in signature verification.
- **Dual ESM + CommonJS** — Ships ESM, CJS, and full `.d.ts` declarations for Node.js 20+.

---

## Examples

Runnable TypeScript examples live in [`examples/`](./examples):

- [`examples/simple-invoice.ts`](./examples/simple-invoice.ts) — Standard B2B invoice with 21% IVA and bank transfer details
- [`examples/invoice-with-irpf.ts`](./examples/invoice-with-irpf.ts) — Freelancer (autónomo) invoice with 21% IVA and 15% IRPF withholding
- [`examples/corrective-invoice.ts`](./examples/corrective-invoice.ts) — Corrective invoice (factura rectificativa) adjusting the taxable base
- [`examples/sign-invoice.ts`](./examples/sign-invoice.ts) — End-to-end XAdES-EPES signing and verification using a self-generated test certificate

Run any example locally with `tsx`:

```bash
npx tsx examples/simple-invoice.ts
npx tsx examples/sign-invoice.ts
```

---

## API Reference

### Builder & XML

| Function / Class | Description |
| --- | --- |
| `createFacturae(version?)` | Creates a fluent `FacturaeBuilder` targeting `'3.2.2'` (default) or `'3.2.1'`. |
| `buildFacturae(input)` | Resolves a plain `FacturaeInput` object into a calculated `FacturaeDocument`. |
| `toFacturaeXml(doc, options?)` | Serializes a `FacturaeDocument` to UTF-8 XML (`{ pretty?: boolean, indent?: string }`). |
| `roundHalfUp(value, decimals?)` | Deterministic half-away-from-zero decimal rounding. |

### Validation & Schemas

| Function | Description |
| --- | --- |
| `validateSpanishTaxId(value)` | Validates a Spanish NIF, NIE, or CIF (strips optional `ES` prefix). |
| `validateNif(value)` / `validateNie(value)` / `validateCif(value)` | Targeted Spanish tax ID validators with detailed control-character error messages. |
| `isValidSpanishTaxId(value)` | Boolean convenience wrapper around `validateSpanishTaxId`. |
| `validateFacturae(doc, options?)` | Checks tax IDs, postcodes, dates, line/invoice/batch totals, installments, and corrective rules. |
| `assertValidFacturae(doc, options?)` | Calls `validateFacturae` and throws `FacturaeValidationError` on errors. |
| `getSchemaPath(version?)` | Returns the filesystem path to the bundled official `Facturaev3_2_2.xsd` or `Facturaev3_2_1.xsd`. |
| `validateXmlAgainstXsd(xml, version?)` | Validates XML offline against the bundled official XSD via `xmllint`. |

### Signing & Verification

| Function | Description |
| --- | --- |
| `signFacturaeXml(xml, options)` | Signs Facturae XML with enveloped XAdES-EPES (Facturae v3.1 policy) from PKCS#12 or PEM, with optional RFC 3161 TSA timestamp (`tsa`). |
| `verifyFacturaeSignature(signedXml)` | Verifies the cryptographic signature and reports policy, role, signing time, and timestamp status. |
| `extractPkcs12(p12, passphrase)` | Extracts private key and X.509 certificate metadata from a `.p12`/`.pfx` buffer. |
| `extractPem(certPem, keyPem, passphrase?)` | Extracts key and certificate metadata from PEM strings. |
| `generateSelfSignedTestPkcs12(options?)` | Generates a self-signed test PKCS#12 bundle for local development and automated tests only. |

---

## Validating Against Official Spanish Government Validators

Before deploying to production, test your integration against the official Spanish government validators — **using synthetic/dummy invoice data and a test certificate (never upload real customer PII or production tax data to public web portals)**:

1. **Offline XSD validation (zero data leaves your machine)**
   Use `validateXmlAgainstXsd(signedXml)` (or `xmllint --nonet --noout --schema schemas/Facturaev3_2_2.xsd invoice.xsig`). Both unsigned and XAdES-signed Facturae files are validated against the bundled official XSDs.
2. **FACe / Facturae Web Validator (`face.gob.es` / `facturae.gob.es`)**
   Upload a **synthetic** `.xsig` test file to the official [Facturae format & accounting validator](https://face.gob.es/es/facturas/validar-visualizar-facturas) to verify XSD conformance, accounting rules, and DIR3 codes.
3. **VALIDe (`valide.redsara.es`)**
   Upload a **synthetic** signed `.xsig` file to the Spanish Administration's [VALIDe signature validator](https://valide.redsara.es/valide/) to inspect the XAdES-EPES structure and Facturae v3.1 signature policy. *(Note: self-signed test certificates will pass format/policy/digest checks while flagging the untrusted issuer; production invoices require a qualified certificate from an approved CA such as FNMT or CAMERFIRMA.)*

---

## Comparison with Alternatives

| Library | Language | Build 3.2.2 / 3.2.1 | XSD Validation | XAdES-EPES Signing | Tax ID & Maths Checks |
| --- | --- | --- | --- | --- | --- |
| **`facturae-ts`** | TypeScript / Node.js | Yes (3.2.2 & 3.2.1) | Yes (bundled offline XSDs) | Yes (PKCS#12 + PEM + TSA) | Yes (NIF/CIF/NIE + totals) |
| [`josemmo/Facturae-PHP`](https://github.com/josemmo/Facturae-PHP) | PHP | Yes | No (external) | Yes | Partial |
| [`invopop/gobl.es.facturae`](https://github.com/invopop/gobl.es.facturae) | Go | Via GOBL conversion | In tests | Separate tool | Via GOBL |
| `facturaereader` | JavaScript | Read-only | No | No | No |

---

## What `facturae-ts` Does NOT Do (Roadmap)

`facturae-ts` focuses on building, validating, and signing Facturae XML documents. It currently **does not**:

- **Submit invoices to FACe** (SOAP webservice client for Spanish public administrations) — *planned for a future package/release*.
- **Generate or submit Verifactu / AEAT SIF records** (Real Decreto 1007/2023) — *out of scope for v1; planned as a roadmap item or companion package*.
- **Provide legal or tax advice** — `facturae-ts` is a technical library; always verify fiscal compliance with your Spanish *asesor fiscal* / accountant.

---

## FAQ

**Which Facturae version should I use?**
Use **`3.2.2`** (the default). It is the current official version accepted by FACe and private B2B platforms. Version `3.2.1` is included for legacy ERP compatibility.

**Does `facturae-ts` support Ley Crea y Crece / Real Decreto 238/2026?**
Facturae 3.2.2 is one of the official structured syntax formats for Spanish B2B electronic invoicing. `facturae-ts` generates XSD-valid, XAdES-EPES signed Facturae 3.2.2 XML ready for exchange platforms.

**How do I invoice a Spanish public body via FACe?**
Add the three required DIR3 `administrativeCentres` (`01` Oficina Contable, `02` Órgano Gestor, `03` Unidad Tramitadora) to `buyer.administrativeCentres`, then sign the XML with `signFacturaeXml`.

**Can I use an FNMT or CAMERFIRMA `.p12`/`.pfx` certificate?**
Yes. Pass the `.p12`/`.pfx` `Buffer` and passphrase directly to `signFacturaeXml`.

---

## Sponsors

If `facturae-ts` saves your team engineering time in Spain's e-invoicing ecosystem, please consider [sponsoring Lewis Donovan on GitHub Sponsors](https://github.com/sponsors/lewisdonovan).

## License

[MIT](./LICENSE) © Lewis Donovan. Bundled official XSD schemas retain their respective publishers' notices (see [`schemas/NOTICE.md`](./schemas/NOTICE.md)).
