// Added by Op BOREAL (2026-12-22): track sharing to Op BOREAL's benchmark
// service separately from NOMAD's leaderboard (submitted_to_repository,
// submitted_at and repository_id keep meaning NOMAD's).
import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'benchmark_results'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.timestamp('boreal_submitted_at').nullable()
      table.string('boreal_submission_id', 64).nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('boreal_submitted_at')
      table.dropColumn('boreal_submission_id')
    })
  }
}
