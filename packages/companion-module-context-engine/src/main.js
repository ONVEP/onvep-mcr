import { InstanceBase, InstanceStatus } from '@companion-module/base'

import { actionDefinitions } from './actions.js'
import { ContextEngine, channelFor, normalizeUrl } from './engine.js'

export const UpgradeScripts = []

/**
 * Parses the "watched paths" config: one `variable=path` or bare `path` per line (or comma).
 * A bare path gets its variable id from the path itself: `layers.0.name` → `layers_0_name`.
 */
export function parseWatchedPaths(text) {
  const watched = []
  for (const entry of text.split(/[\n,]/)) {
    const line = entry.trim()
    if (line === '' || line.startsWith('#')) continue
    const separator = line.indexOf('=')
    const path = (separator === -1 ? line : line.slice(separator + 1)).trim()
    const name = separator === -1 ? path : line.slice(0, separator).trim()
    const variableId = name.replace(/[^\w-]/g, '_') || 'context'
    if (!watched.some((other) => other.variableId === variableId))
      watched.push({ variableId, path })
  }
  return watched
}

/** A watched timer feeds two variables: its text (m:ss) and its state. */
function timerValues(variableId, timer) {
  return { [`${variableId}_time`]: timer?.time_text, [`${variableId}_state`]: timer?.state }
}

export default class ContextEngineInstance extends InstanceBase {
  engine = null
  watched = []
  timers = []

  async init(config) {
    this.setActionDefinitions(actionDefinitions(this))
    await this.configUpdated(config)
  }

  async configUpdated(config) {
    this.engine?.close()
    this.config = config
    this.watched = parseWatchedPaths(config.watch ?? '')
    this.timers = parseWatchedPaths(config.timers ?? '')
    this.setVariableDefinitions({
      ...Object.fromEntries(
        this.watched.map(({ variableId, path }) => [
          variableId,
          { name: path === '' ? 'Whole context' : `Value at ${path}` },
        ])
      ),
      ...Object.fromEntries(
        this.timers.flatMap(({ variableId, path }) => [
          [`${variableId}_time`, { name: `Timer ${path}: time (m:ss)` }],
          [`${variableId}_state`, { name: `Timer ${path}: running, paused or stopped` }],
        ])
      ),
    })

    this.updateStatus(InstanceStatus.Connecting)
    const engine = new ContextEngine(normalizeUrl(config.url || 'http://localhost:3334'), {
      onConnected: () => {
        this.updateStatus(InstanceStatus.Ok)
        // Changes made while disconnected were never received.
        this.#readWatched(engine)
      },
      onDisconnected: (error, wasConnected) => {
        if (this.engine !== engine) return
        this.updateStatus(InstanceStatus.ConnectionFailure, error.message)
        // Logged once per outage, not on every retry.
        this.log(wasConnected ? 'warn' : 'debug', `Event stream lost: ${error.message}`)
      },
      onEvent: (channel, payload) => {
        const values = {}
        for (const { variableId, path } of this.watched) {
          if (channelFor(path) === channel) values[variableId] = payload?.value
        }
        for (const { variableId, path } of this.timers) {
          if (channelFor(path) === channel) Object.assign(values, timerValues(variableId, payload?.value))
        }
        this.setVariableValues(values)
      },
    })
    this.engine = engine
    const paths = [...this.watched, ...this.timers].map(({ path }) => path)
    engine.watch([...new Set(paths.map(channelFor))])
  }

  #readWatched(engine) {
    for (const { variableId, path } of this.watched) {
      engine.read(path).then(
        (value) => {
          if (this.engine === engine) this.setVariableValues({ [variableId]: value })
        },
        (error) => this.log('error', `Reading "${path}": ${error.message}`)
      )
    }
    for (const { variableId, path } of this.timers) {
      engine.read(path).then(
        (timer) => {
          if (this.engine === engine) this.setVariableValues(timerValues(variableId, timer))
        },
        (error) => this.log('error', `Reading timer "${path}": ${error.message}`)
      )
    }
  }

  async destroy() {
    this.engine?.close()
    this.engine = null
  }

  getConfigFields() {
    return [
      {
        type: 'textinput',
        id: 'url',
        label: 'Context engine URL',
        width: 8,
        default: 'http://localhost:3334',
      },
      {
        type: 'textinput',
        id: 'watch',
        label: 'Watched paths',
        width: 12,
        multiline: true,
        default: '',
        description:
          'One per line: "variable_name=path" (e.g. "score=match.score.home"), or just a path ' +
          '(its variable is named after it: "layers.0.name" → layers_0_name; "name=" watches the whole context). ' +
          'Each one becomes a variable updated live: use it in a trigger "On variable change".',
      },
      {
        type: 'textinput',
        id: 'timers',
        label: 'Watched timers',
        width: 12,
        multiline: true,
        default: '',
        description:
          'One per line, same syntax: "name=path" (e.g. "main=clocks.main") or just a path. ' +
          'Each one gives two variables: name_time (m:ss) and name_state (running, paused or stopped).',
      },
    ]
  }
}
