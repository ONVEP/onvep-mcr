## ONVEP-MCR Context Engine

Watches and modifies the ONVEP-MCR context engine.

### Configuration

- **Context engine URL**: e.g. `http://localhost:3334`.
- **Watched paths**: one per line, `variable_name=path` or just a path. Each one becomes a
  variable of this connection, kept up to date live (its value is the JSON value at the path,
  empty when the path doesn't exist).

```
score=match.score.home
layers.0.name
all=
```

gives `$(context:score)`, `$(context:layers_0_name)` and `$(context:all)` (with `context`
replaced by the label of your connection).

- **Watched timers**: same syntax, one timer path per line. Each timer gives two variables:
  `name_time` (its text, `m:ss`) and `name_state` (`running`, `paused` or `stopped`). E.g.
  `main=clocks.main` gives `$(context:main_time)` and `$(context:main_state)`.

### Run something when a value changes

1. Watch the path in the connection configuration.
2. In **Triggers**, add a trigger with the event **On variable change** on that variable.
3. Add its actions. To copy the new value into a custom variable, use the internal action
   **Custom variable: Set with expression** with `$(context:score)`.

Changes made while Companion was disconnected are read again on reconnection.

### Actions

- **Modify the context**: set, merge, append or delete at a path. The value accepts variables;
  tick _Value is JSON_ to send a number, a boolean, an object… instead of text. A refused write
  (validator, mutator) is logged with the engine error code.
- **Read a value**: returns the value at a path as the action result, to store it in a variable.
- **Timer: declare**: creates a timer at a path (stopped). Countdown durations are ISO 8601,
  comma-separated (`PT5M, PT30S`), counted down in order; empty, the timer counts up. After the
  last duration it loops (_Loop_), stops at 0:00 (_Stop at 0:00_) or counts up. Declaring an
  existing timer replaces its settings and keeps it running.
- **Timer: start / resume**, **Timer: pause**, **Timer: reset (stop)**, **Timer: delete**: take
  the timer path.
- **Timer: add time**: moves a running or paused timer forward by a number of milliseconds of
  elapsed time (`10000`: a 5:00 countdown shows 4:50, a count-up 1:00 shows 1:10); a negative
  number moves it back, never before its start.
