import { expect, test } from 'claude-code/testing'

const hunks = [{ oldStart: 1, oldLines: 2, newStart: 1, newLines: 3, lines: [' a', '-b', '+c', '+d'] }]
const edit = {
  filePath: '/repo/a.ts', oldString: 'b', newString: 'c\nd', originalFile: 'a\nb',
  userModified: false, replaceAll: false, structuredPatch: hunks,
}
const bash = {
  stdout: 'hello', stderr: '', interrupted: false,
  bashEditDiff: { files: [{ filePath: '/repo/a.ts', hunks }], moreFiles: 0 },
}

function stubEngine(on: any) {
  on('ui.render', { component: 'ToolResult' }, ($: any, e: any) => {
    const { Text } = $.ui.resolve(e)
    const hasDiff = e.props.tool !== 'Bash' || e.props.output.bashEditDiff
    return Text({ children: [`${e.props.output.stdout ?? ''}${hasDiff ? 'FULL DIFF' : ''}`] })
  })
}

const mount = ($: any, id: string, tool: string, output: unknown, extra = {}) =>
  $.ui.mount({
    plugin: 'fold-diffs', surface: 'terminal', component: 'ToolResult',
    props: { tool_use_id: id, tool, output, isErrored: false, ...extra },
  })

test('an edit starts folded, a click expands it, another folds it', async ($, on) => {
  stubEngine(on)
  const ui = await mount($, 't1', 'Edit', edit)
  expect((await ui.find({ key: 'fold-t1' }))?.props.label).toBe('▸ diff (+2 −1)')
  expect(await ui.find({ text: 'FULL DIFF' })).toBeUndefined()

  await ui.press({ key: 'fold-t1' })
  expect((await ui.find({ key: 'fold-t1' }))?.props.label).toBe('▾ diff (+2 −1)')
  expect(await ui.find({ text: 'FULL DIFF' })).toBeDefined()

  await ui.press({ key: 'fold-t1' })
  expect(await ui.find({ text: 'FULL DIFF' })).toBeUndefined()
})

test('the toggle holds a Box, so the terminal does not invert it on hover', async ($, on) => {
  stubEngine(on)
  const ui = await mount($, 't5', 'Edit', edit)
  const toggle = await ui.find({ key: 'fold-t5' })
  expect((toggle?.children as any[])[0].type).toBe('Box')
  expect(toggle?.props.dimColor).toBeUndefined()
})

test('expanding one diff leaves the others folded', async ($, on) => {
  stubEngine(on)
  const first = await mount($, 't1', 'Edit', edit)
  await first.press({ key: 'fold-t1' })
  await first.unmount()
  const second = await mount($, 't2', 'Edit', edit)
  expect(await second.find({ text: 'FULL DIFF' })).toBeUndefined()
})

test('Bash keeps its output and folds only the diff', async ($, on) => {
  stubEngine(on)
  const ui = await mount($, 't3', 'Bash', bash)
  expect(await ui.find({ type: 'Text', text: 'hello' })).toBeDefined()
  expect(await ui.find({ text: /FULL DIFF/ })).toBeUndefined()
  await ui.press({ key: 'fold-t3' })
  expect(await ui.find({ text: /FULL DIFF/ })).toBeDefined()
})

for (const [name, tool, output, extra] of [
  ['a staged edit awaiting review', 'Edit', { ...edit, staged: true }, {}],
  ['the ctrl+o transcript', 'Edit', edit, { isExpanded: true }],
  ['a Bash call that changed no files', 'Bash', { stdout: 'hi', stderr: '', interrupted: false }, {}],
] as const) {
  test(`${name} is left alone`, async ($, on) => {
    stubEngine(on)
    const ui = await mount($, 't4', tool, output, extra)
    expect(await ui.find({ key: 'fold-t4' })).toBeUndefined()
  })
}
