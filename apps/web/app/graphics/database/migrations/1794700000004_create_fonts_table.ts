import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'fonts'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      // Several rows share a family, one per weight/style face.
      table.string('family', 64).notNullable()
      table
        .integer('asset_id')
        .notNullable()
        .unsigned()
        .references('id')
        .inTable('assets')
        .onDelete('CASCADE')
      table.integer('weight').notNullable().defaultTo(400)
      table.string('style', 16).notNullable().defaultTo('normal')
      table.unique(['family', 'weight', 'style'])
      table.timestamp('created_at')
      table.timestamp('updated_at')
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
