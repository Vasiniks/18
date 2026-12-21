import Cube from 'cubejs'
let ready = false
onmessage = ({ data }) => {
  if (!ready) { Cube.initSolver(); ready = true }
  if (data.warm) return postMessage({ warm: true })
  postMessage({ id: data.id, moves: Cube.fromString(data.facelets).solve().split(' ').filter(Boolean) })
}
