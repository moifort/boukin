// Preloaded by scripts/e2e.sh into the dev server, never part of a build. Nitro's dev server hands
// each request to its worker over connections it keeps open, and Node closes those after five
// seconds of rest: a request sent on one as it closes is lost, and the app is told 503. A flow
// rests about that long before a tap. The connections now stay open for as long as the run.
const { Server } = require('node:http')

const { listen } = Server.prototype
Server.prototype.listen = function (...args) {
  this.keepAliveTimeout = 0
  return listen.apply(this, args)
}

// Production runs on Bun, which has it. The dev server's worker runs on the machine's Node, and Debian's
// (20) does not: a page that groups its rows would fail here and nowhere else.
Map.groupBy ??= (items, keyOf) => {
  const groups = new Map()
  let index = 0
  for (const item of items) {
    const key = keyOf(item, index++)
    if (groups.has(key)) groups.get(key).push(item)
    else groups.set(key, [item])
  }
  return groups
}
