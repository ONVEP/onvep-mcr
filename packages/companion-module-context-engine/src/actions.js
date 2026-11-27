const METHODS = {
  set: 'PUT',
  merge: 'PATCH',
  append: 'POST',
  delete: 'DELETE',
}

const pathOption = {
  id: 'path',
  type: 'textinput',
  label: 'Path',
  default: '',
  useVariables: true,
  description: 'Dotted path, e.g. "layers.0.name". Empty: the whole context.',
}

const timerPathOption = {
  id: 'path',
  type: 'textinput',
  label: 'Timer path',
  default: '',
  useVariables: true,
  description: 'Dotted path of the timer, e.g. "clocks.main".',
}

/** "PT5M, PT30S" → ["PT5M", "PT30S"]; empty: no countdown, the timer counts up. */
function parseDurations(text) {
  const durations = String(text ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
  return durations.length ? durations : null
}

function timerCommand(self, command, name) {
  return {
    name,
    options: [timerPathOption],
    callback: async ({ options }) => {
      const path = String(options.path ?? '').trim()
      try {
        await self.engine.timer(command, path)
      } catch (error) {
        self.log('error', `Timer ${command} "${path}" refused: ${describe(error)}`)
      }
    },
  }
}

/** Engine errors carry a code (E_CONTEXT_VALIDATION, E_MUTATOR…) worth showing in the log. */
function describe(error) {
  return error.code ? `${error.code}: ${error.message}` : error.message
}

export function actionDefinitions(self) {
  return {
    write: {
      name: 'Modify the context',
      description: 'Mutators and validators run as for any write.',
      options: [
        {
          id: 'operation',
          type: 'dropdown',
          label: 'Operation',
          default: 'set',
          disableAutoExpression: true,
          choices: [
            { id: 'set', label: 'Set: replace the value' },
            { id: 'merge', label: 'Merge: JSON merge patch into an object' },
            { id: 'append', label: 'Append: push to an array' },
            { id: 'delete', label: 'Delete: remove the path' },
          ],
        },
        pathOption,
        {
          id: 'value',
          type: 'textinput',
          label: 'Value',
          default: '',
          useVariables: true,
          multiline: true,
          isVisibleExpression: `$(options:operation) != 'delete'`,
        },
        {
          id: 'json',
          type: 'checkbox',
          label: 'Value is JSON (number, true/false, null, object, array…)',
          default: false,
          disableAutoExpression: true,
          isVisibleExpression: `$(options:operation) != 'delete'`,
        },
      ],
      callback: async ({ options }) => {
        const path = String(options.path ?? '').trim()
        const operation = options.operation
        let value
        if (operation !== 'delete') {
          value = options.value ?? ''
          if (options.json) {
            try {
              value = JSON.parse(String(value))
            } catch (error) {
              self.log('error', `Invalid JSON for "${path}": ${error.message}`)
              return
            }
          }
        }
        try {
          await self.engine.request(METHODS[operation] ?? 'PUT', path, value)
        } catch (error) {
          self.log('error', `${operation} "${path}" refused: ${describe(error)}`)
        }
      },
    },

    timer_declare: {
      name: 'Timer: declare',
      description:
        'Creates the timer at the path, stopped. On an existing timer, replaces its settings and keeps it running.',
      options: [
        timerPathOption,
        {
          id: 'durations',
          type: 'textinput',
          label: 'Countdown durations',
          default: '',
          useVariables: true,
          description:
            'ISO 8601, comma-separated, counted down in order (e.g. "PT5M, PT30S"). Empty: counts up.',
        },
        {
          id: 'loop',
          type: 'checkbox',
          label: 'Loop through the durations',
          default: false,
          disableAutoExpression: true,
        },
        {
          id: 'autoStop',
          type: 'checkbox',
          label: 'Stop at 0:00 after the last duration (else counts up)',
          default: false,
          disableAutoExpression: true,
        },
      ],
      callback: async ({ options }) => {
        const path = String(options.path ?? '').trim()
        try {
          await self.engine.timer('declare', path, {
            countdownDurations: parseDurations(options.durations),
            loop: Boolean(options.loop),
            autoStop: Boolean(options.autoStop),
          })
        } catch (error) {
          self.log('error', `Declaring timer "${path}" refused: ${describe(error)}`)
        }
      },
    },
    timer_start: timerCommand(self, 'start', 'Timer: start / resume'),
    timer_pause: timerCommand(self, 'pause', 'Timer: pause'),
    timer_reset: timerCommand(self, 'reset', 'Timer: reset (stop)'),
    timer_delete: timerCommand(self, 'delete', 'Timer: delete'),
    timer_add: {
      name: 'Timer: add time',
      description:
        'Moves a running or paused timer forward by this elapsed time (backward when negative).',
      options: [
        timerPathOption,
        {
          id: 'milliseconds',
          type: 'textinput',
          label: 'Milliseconds',
          default: '10000',
          useVariables: true,
          description:
            'e.g. 10000: a 5:00 countdown shows 4:50, a count-up 1:00 shows 1:10. -10000 goes back.',
        },
      ],
      callback: async ({ options }) => {
        const path = String(options.path ?? '').trim()
        const milliseconds = Number(String(options.milliseconds ?? '').trim())
        if (!Number.isInteger(milliseconds)) {
          self.log('error', `Timer add "${path}": "${options.milliseconds}" is not a whole number`)
          return
        }
        try {
          await self.engine.timer('add', path, { milliseconds })
        } catch (error) {
          self.log('error', `Timer add "${path}" refused: ${describe(error)}`)
        }
      },
    },

    read: {
      name: 'Read a value',
      description: 'Returns the value at the path as the action result (null when missing).',
      options: [pathOption],
      hasResult: true,
      callback: async ({ options }) => {
        const path = String(options.path ?? '').trim()
        try {
          return (await self.engine.read(path)) ?? null
        } catch (error) {
          self.log('error', `Reading "${path}": ${describe(error)}`)
          return null
        }
      },
    },
  }
}
