import { Migration } from "@mikro-orm/migrations";

export class Migration20261224180500 extends Migration {
  override up(): void | Promise<void> {
    this.addSql(
      `alter table "media_item" add "search_started_at" timestamptz null;`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "media_item" drop column "search_started_at";`);
  }
}
