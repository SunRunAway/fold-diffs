export default function ClickArea(_props, surface) {
  surface.onPointer(event => {
    if (event.type === 'up' && event.button === 'left') surface.post('fold')
  })
  return surface.elements.Box({ width: '100%', height: '100%' })
}
