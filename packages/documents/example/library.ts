// A tool library lends tools, and gives a paper for each. Nothing here belongs to an application.
import type { TemplateFile } from '../lib/index.ts'

/** The frame every document of the library stands in. */
const frame = `<t>
  <html>
    <head>
      <title t-out="title"/>
      <style>
        body { font: 10.5pt/1.5 Georgia, serif; color: #1d2420; margin: 0; }
        header { border-bottom: 2px solid #1f6f54; padding-bottom: 4mm; margin-bottom: 8mm; }
        h1 { font-size: 17pt; margin: 0 0 4mm; }
        table { width: 100%; border-collapse: collapse; }
        th, td { text-align: left; padding: 2mm 0; border-bottom: 1px solid #d7ddd9; }
        .amount { text-align: right; }
        footer { margin-top: 10mm; display: flex; justify-content: space-between; align-items: end; }
      </style>
    </head>
    <body>
      <header><strong t-out="library.name"/><br/><t t-out="library.address"/></header>
      <main t-out="0"/>
      <footer><span id="mentions">Made on <t t-out="date(today(), 'long')"/></span><t t-if="link" t-out="qr(link)"/></footer>
    </body>
  </html>
</t>`

/** A document: what is lent, for how long, and the deposit kept meanwhile. */
const loan = `<document page="A5" margin="14mm" t-filename="'Loan ' + number">
  <t t-call="tools.frame">
    <t t-set="title" t-value="'Loan ' + number"/>
    <h1>Loan <t t-out="number"/></h1>
    <p><t t-out="member.name"/> borrows, until <strong t-out="date(back_on, 'long')"/>:</p>
    <table>
      <tr><th>Tool</th><th class="amount">Deposit</th></tr>
      <tr t-foreach="lines" t-as="line">
        <td><t t-out="line.tool"/><t t-if="line.note"> (<t t-out="line.note"/>)</t></td>
        <td class="amount" t-out="currency(line.deposit)"/>
      </tr>
      <tr id="total"><th>Total</th><th class="amount" t-out="currency(sum(lines, 'deposit'))"/></tr>
    </table>
  </t>
</document>`

/** What another part of the application adds, without a change to the document itself. */
const care = `<t t-inherit="tools.loan">
  <xpath expr="//tr[@id='total']" position="before">
    <tr t-if="care"><td>Care of the tools</td><td class="amount" t-out="currency(care)"/></tr>
  </xpath>
</t>`

export const files: TemplateFile[] = [
  { owner: 'tools', file: 'tools/frame.xml', xml: frame },
  { owner: 'tools', file: 'tools/loan.xml', xml: loan },
  { owner: 'care', file: 'care/loan.xml', xml: care },
]

export const data = {
  number: 'L-042',
  library: { name: 'The Tool Library', address: '12 Mill Lane' },
  member: { name: 'Awa' },
  back_on: '2026-04-15',
  link: 'https://example.org/loans/L-042',
  care: 2,
  lines: [
    { tool: 'Cordless drill', deposit: 60, note: 'two batteries' },
    { tool: 'Extension ladder', deposit: 90, note: null },
  ],
}
