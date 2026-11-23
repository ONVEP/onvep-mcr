import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'actions'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table
        .integer('step_id')
        .nullable()
        .unsigned()
        .references('id')
        .inTable('steps')
        .onDelete('CASCADE')
      // Actions of a step type are templates, copied onto steps of that type.
      table
        .integer('step_type_id')
        .nullable()
        .unsigned()
        .references('id')
        .inTable('step_types')
        .onDelete('CASCADE')
      table.string('type').notNullable()
      table.jsonb('config').notNullable()
      // Milliseconds from the step start; negative fires before it.
      table.integer('delay').notNullable().defaultTo(0)
      table.timestamp('created_at')
      table.timestamp('updated_at')

      table.check('num_nonnulls(step_id, step_type_id) = 1', [], 'actions_single_owner')
      table.index(['step_id'])
      table.index(['step_type_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
