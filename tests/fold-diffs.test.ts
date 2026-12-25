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

const notebook = {
  new_source: 'x', cell_type: 'code', language: 'python', edit_mode: 'replace',
  notebook_path: '/repo/n.ipynb', original_file: '', updated_file: '',
}

const mount = ($: any, id: string, tool: string, output: unknown, extra = {}, surface = 'terminal', isFullscreen = true) =>
  $.ui.mount({
    viewport: { columns: 100, rows: 30, isFullscreen },
    plugin: 'fold-diffs', surface, component: 'ToolResult', requestId: id,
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

test('the Bash toggle stays between the output and the diff', async ($, on) => {
  stubEngine(on)
  const ui = await mount($, 't6', 'Bash', bash)
  const position = async () => ((await ui.drawn()) as any).children.findIndex((c: any) => c.type === 'Button')
  expect(await position()).toBe(1)
  await ui.press({ key: 'fold-t6' })
  expect(await position()).toBe(1)
  expect(await ui.find({ type: 'Text', text: 'hello' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'FULL DIFF' })).toBeDefined()
})

for (const [tool, output] of [['Edit', edit], ['Bash', bash]] as const) {
  test(`a click on an expanded ${tool} diff folds it`, async ($, on) => {
    stubEngine(on)
    const ui = await mount($, 't7', tool, output)
    await ui.press({ key: 'fold-t7' })
    await ui.pointer({ type: 'down', x: 2, y: 0, button: 'left' })
    await ui.pointer({ type: 'up', x: 2, y: 0, button: 'left' })
    expect((await ui.find({ key: 'fold-t7' }))?.props.label).toContain('▸')
    expect(await ui.find({ text: /FULL DIFF/ })).toBeUndefined()
  })
}

test('desktop expands to the native result under the toggle', async ($, on) => {
  stubEngine(on)
  const ui = await mount($, 't8', 'Bash', bash, {}, 'desktop')
  await ui.press({ key: 'fold-t8' })
  expect(await ui.find({ type: 'Text', text: 'helloFULL DIFF' })).toBeDefined()
})

test('a new file folds and counts the lines it was written with', async ($, on) => {
  stubEngine(on)
  const ui = await mount($, 't9', 'Write', { type: 'create', filePath: '/repo/b.ts', content: 'x\ny\n', structuredPatch: [], originalFile: null })
  expect((await ui.find({ key: 'fold-t9' }))?.props.label).toBe('▸ diff (+2 −0)')
})

test('a notebook edit folds', async ($, on) => {
  stubEngine(on)
  const ui = await mount($, 't11', 'NotebookEdit', notebook)
  expect((await ui.find({ key: 'fold-t11' }))?.props.label).toBe('▸ diff')
})

for (const [tool, output] of [['Edit', edit], ['Bash', bash]] as const) {
  test(`${tool} is left alone where the terminal reports no clicks`, async ($, on) => {
    stubEngine(on)
    const ui = await mount($, 't12', tool, output, {}, 'terminal', false)
    expect(await ui.find({ key: 'fold-t12' })).toBeUndefined()
    expect(await ui.find({ text: /FULL DIFF/ })).toBeDefined()
  })
}

test('the label names files the diff leaves out', async ($, on) => {
  stubEngine(on)
  const partial = { ...bash, bashEditDiff: { ...bash.bashEditDiff, moreFiles: 2 } }
  const ui = await mount($, 't10', 'Bash', partial)
  expect((await ui.find({ key: 'fold-t10' }))?.props.label).toBe('▸ diff (+2 −1), 2 more files')
})

for (const [name, tool, output, extra] of [
  ['a staged edit awaiting review', 'Edit', { ...edit, staged: true }, {}],
  ['a failed notebook edit', 'NotebookEdit', { ...notebook, error: 'no such cell' }, {}],
  ['a Write that changed nothing', 'Write', { ...edit, type: 'update', structuredPatch: [] }, {}],
  ['the ctrl+o transcript', 'Edit', edit, { isExpanded: true }],
  ['a Bash call that changed no files', 'Bash', { stdout: 'hi', stderr: '', interrupted: false }, {}],
] as const) {
  test(`${name} is left alone`, async ($, on) => {
    stubEngine(on)
    const ui = await mount($, 't4', tool, output, extra)
    expect(await ui.find({ key: 'fold-t4' })).toBeUndefined()
  })
}
