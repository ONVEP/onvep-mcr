import type CompanionServer from '#rundowns/models/companion_server'
import type { CompanionLive } from '#rundowns/services/companion_live'
import type { CompanionButtonOption } from '#rundowns/types/companion'

// Companion's page navigation controls; every other type (`button`, `button-layered`,
// `preset-reference`…) can be pressed.
const NAVIGATION_CONTROLS = new Set(['pageup', 'pagedown', 'pagenum'])

/**
 * Buttons of the servers' technical pages, read from their live sessions (opened if needed).
 * Page navigation controls are left out: pressing them is not an action.
 */
export default class ListCompanionButtons {
  constructor(private live: CompanionLive) {}

  async handle(servers: CompanionServer[]): Promise<CompanionButtonOption[]> {
    const snapshots = await Promise.all(
      servers.map(async (server) => ({ server, snapshot: await this.live.snapshot(server) }))
    )

    return snapshots.flatMap(({ server, snapshot }) =>
      snapshot.buttons
        .filter((button) => !button.controlType || !NAVIGATION_CONTROLS.has(button.controlType))
        .map((button) => ({
          companionServerId: server.id,
          pageId: button.pageId,
          page: button.page,
          row: button.row,
          column: button.column,
          text: button.text ?? button.textSource,
        }))
        .sort((a, b) => a.page - b.page || a.row - b.row || a.column - b.column)
    )
  }
}
