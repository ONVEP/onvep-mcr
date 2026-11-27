import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'context_timers'

  async up() {
    // Timer values live in the context: this only remembers which paths are timers.
    this.schema.createTable(this.tableName, (table) => {
      table.string('path').primary()
      table.timestamp('created_at').notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
