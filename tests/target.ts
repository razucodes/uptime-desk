import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

/** A small website the tests can break and repair on demand. */
export async function startTarget() {
  const target = { status: 200, hang: false, url: '', close: () => {} }
  const server = createServer((_request, response) => {
    if (target.hang) return
    response.writeHead(target.status).end('hello')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  target.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`
  target.close = () => {
    server.closeAllConnections()
    server.close()
  }
  return target
}
