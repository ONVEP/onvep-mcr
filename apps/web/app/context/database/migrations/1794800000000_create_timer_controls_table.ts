import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'timer_controls'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      // Public identifier of the /timers/:key control page: whoever knows it controls the timer.
      table.string('key', 16).notNullable().unique()
      // Path of the timer in the context engine, which owns the timer itself.
      table.string('path').notNullable().unique()
      table.timestamp('created_at')
      table.timestamp('updated_at')
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
