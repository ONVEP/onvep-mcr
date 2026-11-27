/* eslint-disable prettier/prettier */
import type { routes } from './index.ts'

export interface ApiDefinition {
  drive: {
    fs: {
      serve: typeof routes['drive.fs.serve']
    }
  }
  marketing: {
    show: typeof routes['marketing.show']
  }
  auth: {
    signIn: {
      show: typeof routes['auth.sign_in.show']
      handle: typeof routes['auth.sign_in.handle']
    }
    signOut: {
      handle: typeof routes['auth.sign_out.handle']
    }
    forgotPassword: {
      show: typeof routes['auth.forgot_password.show']
      handle: typeof routes['auth.forgot_password.handle']
    }
    resetPassword: {
      show: typeof routes['auth.reset_password.show']
      handle: typeof routes['auth.reset_password.handle']
    }
  }
  locale: {
    switch: typeof routes['locale.switch']
  }
  users: {
    invite: {
      show: typeof routes['users.invite.show']
      handle: typeof routes['users.invite.handle']
    }
    impersonate: {
      handle: typeof routes['users.impersonate.handle']
    }
    index: typeof routes['users.index']
    create: typeof routes['users.create']
    store: typeof routes['users.store']
    edit: typeof routes['users.edit']
    update: typeof routes['users.update']
    destroy: typeof routes['users.destroy']
  }
  roles: {
    index: typeof routes['roles.index']
    create: typeof routes['roles.create']
    store: typeof routes['roles.store']
    edit: typeof routes['roles.edit']
    update: typeof routes['roles.update']
    destroy: typeof routes['roles.destroy']
  }
  settings: {
    index: typeof routes['settings.index']
  }
  profile: {
    update: typeof routes['profile.update']
  }
  password: {
    update: typeof routes['password.update']
  }
  tokens: {
    destroy: typeof routes['tokens.destroy']
    store: typeof routes['tokens.store']
  }
  dashboard: {
    show: typeof routes['dashboard.show']
  }
  networkDrives: {
    index: typeof routes['network_drives.index']
    create: typeof routes['network_drives.create']
    store: typeof routes['network_drives.store']
    edit: typeof routes['network_drives.edit']
    update: typeof routes['network_drives.update']
    destroy: typeof routes['network_drives.destroy']
  }
  layers: {
    index: typeof routes['layers.index']
    store: typeof routes['layers.store']
    show: typeof routes['layers.show']
    update: typeof routes['layers.update']
    destroy: typeof routes['layers.destroy']
  }
  graphics: {
    tailwindClasses: typeof routes['graphics.tailwind_classes']
  }
  customCss: {
    update: typeof routes['custom_css.update']
  }
  cssVariables: {
    index: typeof routes['css_variables.index']
    store: typeof routes['css_variables.store']
    update: typeof routes['css_variables.update']
    destroy: typeof routes['css_variables.destroy']
  }
  fonts: {
    store: typeof routes['fonts.store']
    update: typeof routes['fonts.update']
    destroy: typeof routes['fonts.destroy']
  }
  assets: {
    index: typeof routes['assets.index']
    store: typeof routes['assets.store']
    update: typeof routes['assets.update']
    destroy: typeof routes['assets.destroy']
  }
  cg: {
    all: typeof routes['cg.all']
    layer: typeof routes['cg.layer']
    tailwind: typeof routes['cg.tailwind']
    transmit: typeof routes['cg.transmit']
    ctx: typeof routes['cg.ctx']
    file: typeof routes['cg.file']
  }
  context: {
    index: typeof routes['context.index']
    values: {
      update: typeof routes['context.values.update']
      store: typeof routes['context.values.store']
      destroy: typeof routes['context.values.destroy']
    }
    mutators: {
      index: typeof routes['context.mutators.index']
      store: typeof routes['context.mutators.store']
      show: typeof routes['context.mutators.show']
      update: typeof routes['context.mutators.update']
      destroy: typeof routes['context.mutators.destroy']
      state: {
        update: typeof routes['context.mutators.state.update']
      }
      run: {
        store: typeof routes['context.mutators.run.store']
      }
    }
    validators: {
      index: typeof routes['context.validators.index']
      store: typeof routes['context.validators.store']
      show: typeof routes['context.validators.show']
      update: typeof routes['context.validators.update']
      destroy: typeof routes['context.validators.destroy']
      state: {
        update: typeof routes['context.validators.state.update']
      }
    }
    timers: {
      index: typeof routes['context.timers.index']
      store: typeof routes['context.timers.store']
      update: typeof routes['context.timers.update']
      destroy: typeof routes['context.timers.destroy']
      key: {
        update: typeof routes['context.timers.key.update']
      }
    }
    versions: {
      index: typeof routes['context.versions.index']
      show: typeof routes['context.versions.show']
      restore: typeof routes['context.versions.restore']
    }
  }
  timers: {
    show: typeof routes['timers.show']
    start: typeof routes['timers.start']
    pause: typeof routes['timers.pause']
    reset: typeof routes['timers.reset']
  }
  transfer: {
    index: typeof routes['transfer.index']
    export: typeof routes['transfer.export']
    import: typeof routes['transfer.import']
  }
  notifications: {
    index: typeof routes['notifications.index']
    markRead: typeof routes['notifications.markRead']
    markAllSeen: typeof routes['notifications.markAllSeen']
    markAllRead: typeof routes['notifications.markAllRead']
  }
  eventStream: typeof routes['event_stream']
  subscribe: typeof routes['subscribe']
  unsubscribe: typeof routes['unsubscribe']
  live: {
    show: typeof routes['live.show']
    onAir: {
      store: typeof routes['live.on_air.store']
    }
    next: {
      store: typeof routes['live.next.store']
    }
    stop: {
      store: typeof routes['live.stop.store']
    }
    steps: {
      play: typeof routes['live.steps.play']
    }
  }
  api: {
    live: {
      next: typeof routes['api.live.next']
      stop: typeof routes['api.live.stop']
    }
  }
  rundowns: {
    index: typeof routes['rundowns.index']
    create: typeof routes['rundowns.create']
    store: typeof routes['rundowns.store']
    show: typeof routes['rundowns.show']
    edit: typeof routes['rundowns.edit']
    update: typeof routes['rundowns.update']
    destroy: typeof routes['rundowns.destroy']
  }
  steps: {
    store: typeof routes['steps.store']
    update: typeof routes['steps.update']
    destroy: typeof routes['steps.destroy']
    move: typeof routes['steps.move']
  }
  stepActions: {
    store: typeof routes['step_actions.store']
    update: typeof routes['step_actions.update']
    destroy: typeof routes['step_actions.destroy']
  }
  stepTypes: {
    index: typeof routes['step_types.index']
    store: typeof routes['step_types.store']
    update: typeof routes['step_types.update']
    destroy: typeof routes['step_types.destroy']
  }
  stepTypeActions: {
    store: typeof routes['step_type_actions.store']
    update: typeof routes['step_type_actions.update']
    destroy: typeof routes['step_type_actions.destroy']
  }
  companionServers: {
    index: typeof routes['companion_servers.index']
    store: typeof routes['companion_servers.store']
    show: typeof routes['companion_servers.show']
    update: typeof routes['companion_servers.update']
    destroy: typeof routes['companion_servers.destroy']
  }
}
