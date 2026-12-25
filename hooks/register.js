const EDIT_TOOLS = ['Edit', 'Write', 'NotebookEdit']

const expanded = new Set()

function countLines(hunks) {
  const lines = hunks.flatMap(hunk => hunk.lines)
  const added = lines.filter(line => line.startsWith('+')).length
  const removed = lines.filter(line => line.startsWith('-')).length
  return added + removed > 0 ? ` (+${added} −${removed})` : ''
}

export function register(on) {
  on('ui.render', { component: 'ToolResult' }, async ($, e, next) => {
    const { tool, tool_use_id: id, output, isErrored, isExpanded } = e.props
    if (isErrored || isExpanded || !output) return next(e)

    const bashDiff = tool === 'Bash' ? output.bashEditDiff : undefined
    const isEdit = EDIT_TOOLS.includes(tool) && !output.staged
    if (!isEdit && !bashDiff?.files.length) return next(e)

    const { Box, Button, Text } = $.ui.resolve(e)
    const isOpen = expanded.has(id)
    const hunks = bashDiff ? bashDiff.files.flatMap(file => file.hunks) : (output.structuredPatch ?? [])
    const label = `${isOpen ? '▾' : '▸'} diff${countLines(hunks)}`
    const toggle = Button({
      key: `fold-${id}`,
      label,
      plain: true,
      // The terminal inverts a text button under the pointer, but not one that holds a Box:
      // https://github.com/anthropics/claude-code/blob/main/mods/types/claude-code.d.ts (ButtonProps)
      children: [Box({ paddingLeft: 1, children: [Text({ dimColor: true, children: [label] })] })],
      onPress: () => {
        if (!expanded.delete(id)) expanded.add(id)
        $.ui.invalidate('ui.render')
      },
    })

    if (isOpen) return Box({ flexDirection: 'column', children: [toggle, await next(e)] })
    if (!bashDiff) return toggle

    const { bashEditDiff: _, ...withoutDiff } = output
    const stdout = await next({ ...e, props: { ...e.props, output: withoutDiff } })
    return Box({ flexDirection: 'column', children: [stdout, toggle] })
  })
}
