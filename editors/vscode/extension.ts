// VS Code, and the editors made from it, on one side; the help of `viewkrafter-tools` on the other.
// Everything is said by the protocol of editors: this file only changes the shape of it.
import { readFileSync } from 'node:fs'
import { loadEngine } from '@streamline-pulse/viewkrafter-documents'
import type { Diagnostic, Range } from '@streamline-pulse/viewkrafter-tools'
import { createServer } from '@streamline-pulse/viewkrafter-tools/node'
import * as vscode from 'vscode'

interface Item {
  label: string
  kind: number
  detail?: string
  documentation?: { value: string }
  sortText: string
  filterText: string
  textEdit: { range: Range; newText: string }
  data?: { more?: boolean }
}

const FILES = '**/{viewkrafter.json,*.page.json,*.changes.json,*.xml,*.ts,*.tsx,*.js,*.jsx}'
const TRIGGERS = ['<', '/', '"', "'", ' ', '-', '.', ':', '{']

const range = ({ start, end }: Range) => new vscode.Range(start.line, start.character, end.line, end.character)
const SEVERITIES = { 1: 0, 2: 1, 3: 2 } as const

export function activate(context: vscode.ExtensionContext): void {
  const wrong = vscode.languages.createDiagnosticCollection('viewkrafter')
  const engine = loadEngine(readFileSync(context.asAbsolutePath('check.wasm')))
  const server = createServer((_method, params) => {
    const { uri, diagnostics } = params as { uri: string; diagnostics: Diagnostic[] }
    wrong.set(
      vscode.Uri.parse(uri),
      diagnostics.map((one) => Object.assign(new vscode.Diagnostic(range(one.range), one.message, SEVERITIES[one.severity]), { code: one.code, source: one.source })),
    )
  }, engine)
  server.receive('initialize', {
    locale: vscode.env.language,
    workspaceFolders: (vscode.workspace.workspaceFolders ?? []).map((one) => ({ uri: one.uri.toString() })),
    capabilities: { textDocument: { completion: { completionItem: { snippetSupport: true } } } },
  })

  const ours = (document: vscode.TextDocument) => document.uri.scheme === 'file' && vscode.languages.match({ scheme: 'file', pattern: FILES }, document) > 0
  const named = (document: vscode.TextDocument) => ({ uri: document.uri.toString() })
  const ask = <T>(method: string, document: vscode.TextDocument, position: vscode.Position) => server.receive(method, { textDocument: named(document), position: { line: position.line, character: position.character } }) as T | null
  const opened = (document: vscode.TextDocument) => ours(document) && server.receive('textDocument/didOpen', { textDocument: { ...named(document), text: document.getText() } })
  const files = vscode.workspace.createFileSystemWatcher(FILES)
  const moved = (uri: vscode.Uri) => server.receive('workspace/didChangeWatchedFiles', { changes: [{ uri: uri.toString() }] })

  const selector = { scheme: 'file', pattern: FILES }
  context.subscriptions.push(
    wrong,
    files,
    files.onDidCreate(moved),
    files.onDidChange(moved),
    files.onDidDelete(moved),
    vscode.workspace.onDidOpenTextDocument(opened),
    vscode.workspace.onDidChangeTextDocument(({ document }) => ours(document) && server.receive('textDocument/didChange', { textDocument: named(document), contentChanges: [{ text: document.getText() }] })),
    vscode.workspace.onDidCloseTextDocument((document) => ours(document) && server.receive('textDocument/didClose', { textDocument: named(document) })),
    vscode.languages.registerCompletionItemProvider(
      selector,
      {
        provideCompletionItems(document, position) {
          const { items = [] } = ask<{ items: Item[] }>('textDocument/completion', document, position) ?? {}
          return items.map((one) => {
            const item = new vscode.CompletionItem(one.label, one.kind - 1)
            const { sortText, filterText, detail } = one
            Object.assign(item, { sortText, filterText, detail, insertText: new vscode.SnippetString(one.textEdit.newText), range: range(one.textEdit.range) })
            if (one.documentation) item.documentation = new vscode.MarkdownString(one.documentation.value)
            // The name is written: what it takes is proposed at once.
            if (one.data?.more) item.command = { command: 'editor.action.triggerSuggest', title: '' }
            return item
          })
        },
      },
      ...TRIGGERS,
    ),
    vscode.languages.registerHoverProvider(selector, {
      provideHover(document, position) {
        const found = ask<{ contents: { value: string }; range: Range }>('textDocument/hover', document, position)
        return found && new vscode.Hover(new vscode.MarkdownString(found.contents.value), range(found.range))
      },
    }),
    vscode.languages.registerDefinitionProvider(selector, {
      provideDefinition: (document, position) => (ask<{ uri: string; range: Range }[]>('textDocument/definition', document, position) ?? []).map((one) => new vscode.Location(vscode.Uri.parse(one.uri), range(one.range))),
    }),
    { dispose: () => server.receive('shutdown') },
  )
  for (const document of vscode.workspace.textDocuments) opened(document)
}
