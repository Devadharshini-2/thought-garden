// Optional disposable Postgres test. See README for dependency setup.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { PGlite } = require("@electric-sql/pglite");
const { vector } = require("@electric-sql/pglite-pgvector");
const db = new PGlite({ extensions: { vector } });
const owner = "11111111-1111-1111-1111-111111111111";
try {
  await db.exec(`create role anon;create role authenticated;create schema auth;grant usage on schema auth to authenticated;
create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid')::uuid $$;
create schema storage;create table storage.buckets(id text primary key,name text,public boolean);
create table storage.objects(bucket_id text);
create table categories(id int primary key,name text);
create table collections(id int primary key);
create table thoughts(id int primary key,content text,category_id int,collection text,image_url text,is_favourite boolean);
create table thought_collections(thought_id int references thoughts,collection_id int references collections);
insert into thoughts(id,content) values (1,'old'),(2,'copy');
insert into categories values (1,'habits');insert into collections values(5);`);
  await db.exec(
    readFileSync("supabase/garden.sql", "utf8").replace(
      "REPLACE_OWNER_UUID",
      owner,
    ),
  );
  await db.exec(
    `set role authenticated;set test.uid='22222222-2222-2222-2222-222222222222'`,
  );
  async function rows(sql) {
    return (await db.query(sql)).rows;
  }
  assert.equal((await rows("select * from thoughts")).length, 0);
  await db.exec(
    `set test.uid='${owner}';select garden_edit('1','daily practice','1',array['5']);`,
  );
  await assert.rejects(
    db.exec("select garden_edit('1','wrong','1',array['99'])"),
  );
  assert.equal(
    (await rows("select content from thoughts where id=1"))[0].content,
    "daily practice",
  );
  assert.equal((await rows("select * from thought_collections")).length, 1);
  const vec = JSON.stringify(Array(768).fill(1));
  await db.exec(
    `select garden_index('1','daily practice','${vec}');update thoughts set merged_into='1' where id=2;`,
  );
  assert.equal((await rows(`select * from garden_match('${vec}')`))[0].id, "1");
  await db.exec("update thoughts set content='new' where id=1");
  assert.equal((await rows("select * from garden_vectors")).length, 0);
  assert.equal(
    (await rows("select * from thoughts where merged_into is null")).length,
    2,
  );
  await db.exec("delete from thoughts where id=1");
  assert.equal((await rows("select * from thought_collections")).length, 0);
  console.log(
    "Passed: owner isolation, atomic edit/rollback, pgvector, merge restoration, cleanup",
  );
} catch (e) {
  console.error(e.message, e.where);
  process.exitCode = 1;
} finally {
  await db.close();
}
