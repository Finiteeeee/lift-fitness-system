import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    return entry.isDirectory() ? files(path) : /\.(vue|ts)$/.test(path) ? [path] : []
  })
}

test('native modal labels stay within the four-character WeChat API limit', () => {
  const violations = []
  let checked = 0
  for (const path of files('src')) {
    const raw = readFileSync(path, 'utf8')
    const source = path.endsWith('.vue')
      ? raw.match(/<script\b[^>]*>([\s\S]*?)<\/script>/)?.[1] || ''
      : raw
    const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true)
    function label(node) {
      if (!node) return
      if (ts.isStringLiteralLike(node)) {
        checked++
        if (Array.from(node.text).length > 4) violations.push(`${path}: ${node.text}`)
      } else if (ts.isConditionalExpression(node)) {
        label(node.whenTrue)
        label(node.whenFalse)
      }
    }
    function visit(node) {
      if (
        ts.isPropertyAssignment(node) &&
        ['confirmText', 'cancelText'].includes(node.name.getText(ast))
      ) {
        label(node.initializer)
      }
      // Page-local confirm(title, content, label) wrappers forward their third argument.
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === 'confirm'
      ) {
        label(node.arguments[2])
      }
      ts.forEachChild(node, visit)
    }
    visit(ast)
  }
  assert.ok(checked >= 10, 'Modal call sites must actually be inspected')
  assert.deepEqual(
    violations,
    [],
    'Oversized labels can make native confirmation dialogs fail to open'
  )
})
