import { BlockList, isIPv6 } from 'node:net'
import { Agent, buildConnector, install, setGlobalDispatcher } from 'undici'

const privateNetworks = new BlockList()
for (const [network, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3],
] as const) privateNetworks.addSubnet(network, prefix, 'ipv4')
for (const [network, prefix] of [
  ['::', 127], ['64:ff9b::', 96], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8],
] as const) privateNetworks.addSubnet(network, prefix, 'ipv6')

/** Makes every fetch of this thread fail when it reaches a private address, also after redirects. */
export function allowOnlyPublicNetwork(): void {
  const connect = buildConnector({ timeout: 5000 })
  install()
  setGlobalDispatcher(new Agent({
    connect(options, callback) {
      connect(options, (...result) => {
        const [err, socket] = result
        if (err) return callback(err, null)
        const address = socket.remoteAddress!
        if (!privateNetworks.check(address, isIPv6(address) ? 'ipv6' : 'ipv4')) return callback(null, socket)
        socket.destroy()
        callback(new Error('Private address'), null)
      })
    },
  }))
}
