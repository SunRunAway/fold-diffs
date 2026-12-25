const EDIT_TOOLS = ['Edit', 'Write', 'NotebookEdit']

const expanded = new Set()

function changedLines(output) {
  if (output.bashEditDiff) return output.bashEditDiff.files.flatMap(file => file.hunks).flatMap(hunk => hunk.lines)
  if (output.type === 'create' && output.content) {
    return output.content.replace(/\n$/, '').split('\n').map(line => `+${line}`)
  }
  return (output.structuredPatch ?? []).flatMap(hunk => hunk.lines)
}

function countLines(lines) {
  const added = lines.filter(line => line.startsWith('+')).length
  const removed = lines.filter(line => line.startsWith('-')).length
  return added + removed > 0 ? ` (+${added} −${removed})` : ''
}

function hasEditDiff(tool, output) {
  if (tool === 'NotebookEdit') return !output.error
  return output.type === 'create' || output.structuredPatch?.length > 0
}

function countOmitted({ moreFiles = 0 } = {}) {
  return moreFiles > 0 ? `, ${moreFiles} more file${moreFiles === 1 ? '' : 's'}` : ''
}

export function register(on) {
  on('ui.message', async ($, e, next) => {
    if (expanded.delete(e.requestId)) $.ui.invalidate('ui.render')
    return next(e)
  })

  on('ui.render', { component: 'ToolResult' }, async ($, e, next) => {
    const { tool, tool_use_id: id, output, isErrored, isExpanded } = e.props
    if (isErrored || isExpanded || !output) return next(e)
    // Without fullscreen rendering the terminal reports no clicks, so a folded diff could not be opened:
    // https://code.claude.com/docs/en/fullscreen
    if (e.surface === 'terminal' && e.viewport?.isFullscreen === false) return next(e)

    const bashDiff = tool === 'Bash' ? output.bashEditDiff : undefined
    const isEdit = EDIT_TOOLS.includes(tool) && !output.staged && hasEditDiff(tool, output)
    if (!isEdit && !bashDiff?.files.length) return next(e)

    const { Box, Button, Text, Client } = $.ui.resolve(e)
    const isOpen = expanded.has(id)
    const label = `${isOpen ? '▾' : '▸'} diff${countLines(changedLines(output))}${countOmitted(bashDiff)}`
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
    const column = children => Box({ flexDirection: 'column', children })

    // Only the terminal is documented to draw more than one next() answer in a tree:
    // https://github.com/anthropics/claude-code/blob/main/mods/types/claude-code.d.ts (AssistantMessage)
    if (isOpen && e.surface !== 'terminal') return column([toggle, await next(e)])

    const draw = part => next({ ...e, props: { ...e.props, output: part } })
    const children = [toggle]
    if (bashDiff) {
      const { bashEditDiff: _, ...withoutDiff } = output
      children.unshift(await draw(withoutDiff))
    }
    if (isOpen) {
      const diffOnly = bashDiff ? { stdout: '', stderr: '', interrupted: false, bashEditDiff: bashDiff } : output
      // Without this cover, a click on the diff reaches Claude Code's own row, which expands
      // the command output as well. A Button can't hold the native drawing.
      const cover = Box({
        position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
        children: [Client({ key: `area-${id}`, module: './click-area.js', width: '100%', height: '100%' })],
      })
      children.push(Box({ children: [await draw(diffOnly), cover] }))
    }
    return column(children)
  })
}
