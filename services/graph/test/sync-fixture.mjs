import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';

export async function createSyncDatabase() {
  const db = await PGlite.create();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users(id uuid primary key);
    create table public.sources(id uuid primary key,user_id uuid not null references auth.users on delete cascade,title text);
    create table public.nodes(id uuid primary key,user_id uuid not null references auth.users on delete cascade,
      name text not null,description text,status text not null,unique(user_id,name));
    create table public.edges(id uuid primary key,user_id uuid not null references auth.users on delete cascade,
      from_node_id uuid not null references public.nodes on delete cascade,to_node_id uuid not null references public.nodes on delete cascade,
      relation_type text not null,evidence text,status text not null,check(from_node_id<>to_node_id));
    create table public.node_categories(node_id uuid primary key references public.nodes on delete cascade,
      user_id uuid not null references auth.users on delete cascade,major_name text not null,minor_name text not null);
    create table public.source_nodes(source_id uuid references public.sources on delete cascade,node_id uuid references public.nodes on delete cascade,
      user_id uuid not null references auth.users on delete cascade,primary key(source_id,node_id));
    create table public.source_edges(source_id uuid references public.sources on delete cascade,edge_id uuid references public.edges on delete cascade,
      user_id uuid not null references auth.users on delete cascade,primary key(source_id,edge_id));
  `);
  const migration = await readFile(new URL('../../../app/supabase/migrations/0010_graph_projection_outbox.sql', import.meta.url), 'utf8');
  await db.exec(migration);
  return db;
}

export async function seedSyncDatabase(db, fixture) {
  await db.query('insert into auth.users(id) values($1) on conflict do nothing', [fixture.userId]);
  for (const n of fixture.nodes) {
    await db.query('insert into public.nodes values($1,$2,$3,$4,$5)', [n.id,n.user_id,n.name,n.description,n.status]);
    if (n.major_name) await db.query('insert into public.node_categories values($1,$2,$3,$4)', [n.id,n.user_id,n.major_name,n.minor_name]);
  }
  for (const e of fixture.edges) await db.query('insert into public.edges values($1,$2,$3,$4,$5,$6,$7)', [e.id,e.user_id,e.from_node_id,e.to_node_id,e.relation_type,e.evidence,e.status]);
}
