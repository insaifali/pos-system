-- Kade POS — tables for the optional Supabase cloud backup.
-- How to use: Supabase dashboard → SQL Editor → New query → paste this whole file → Run.
-- Then put SUPABASE_URL and SUPABASE_SERVICE_KEY (Project Settings → API → service_role key) in .env
-- and restart "npm run dev". Column names match prisma/schema.prisma exactly (hence the quotes).

create table if not exists categories (
  "id" text primary key,
  "name" text not null,
  synced_at timestamptz
);

create table if not exists products (
  "id" text primary key,
  "categoryId" text,
  "name" text not null,
  "sku" text,
  "barcode" text,
  "unit" text,
  "priceLKR" numeric(12,2),
  "costLKR" numeric(12,2),
  "stockQty" integer,
  "reorderLevel" integer,
  "active" boolean,
  "createdAt" timestamptz,
  "updatedAt" timestamptz,
  synced_at timestamptz
);

create table if not exists promotions (
  "id" text primary key,
  "productId" text,
  "type" text,
  "value" numeric(12,2),
  "label" text,
  "startsAt" timestamptz,
  "endsAt" timestamptz,
  "active" boolean,
  "createdAt" timestamptz,
  synced_at timestamptz
);

create table if not exists sales (
  "id" text primary key,
  "receiptNo" text,
  "cashierId" text,
  "subtotalLKR" numeric(12,2),
  "savingsLKR" numeric(12,2),
  "totalLKR" numeric(12,2),
  "itemCount" integer,
  "status" text,
  "customerName" text,
  "note" text,
  "voidReason" text,
  "voidedAt" timestamptz,
  "voidedById" text,
  "createdAt" timestamptz,
  synced_at timestamptz
);

create table if not exists sale_lines (
  "id" text primary key,
  "saleId" text,
  "productId" text,
  "productName" text,
  "qty" integer,
  "listPriceLKR" numeric(12,2),
  "unitPriceLKR" numeric(12,2),
  "unitCostLKR" numeric(12,2),
  "savingsLKR" numeric(12,2),
  "lineTotalLKR" numeric(12,2),
  "promoLabel" text,
  synced_at timestamptz
);

create table if not exists payments (
  "id" text primary key,
  "saleId" text,
  "method" text,
  "status" text,
  "amountLKR" numeric(12,2),
  "tenderedLKR" numeric(12,2),
  "changeLKR" numeric(12,2),
  "reference" text,
  "createdAt" timestamptz,
  "settledAt" timestamptz,
  synced_at timestamptz
);

create table if not exists stock_movements (
  "id" text primary key,
  "productId" text,
  "change" integer,
  "balance" integer,
  "reason" text,
  "note" text,
  "userId" text,
  "createdAt" timestamptz,
  synced_at timestamptz
);

create table if not exists settings (
  "key" text primary key,
  "value" text,
  "updatedAt" timestamptz,
  synced_at timestamptz
);

-- Only the server (service_role key) should read or write these tables.
alter table categories enable row level security;
alter table products enable row level security;
alter table promotions enable row level security;
alter table sales enable row level security;
alter table sale_lines enable row level security;
alter table payments enable row level security;
alter table stock_movements enable row level security;
alter table settings enable row level security;
