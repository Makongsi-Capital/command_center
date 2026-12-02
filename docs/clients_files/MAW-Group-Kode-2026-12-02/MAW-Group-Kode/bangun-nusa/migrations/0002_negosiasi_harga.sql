-- Negosiasi harga: unit mengisi harga & spesifikasi yang diminta; Bangun Nusa menerima atau menawar.
ALTER TABLE order_items ADD COLUMN harga_diminta INTEGER NOT NULL DEFAULT 0;
ALTER TABLE order_items ADD COLUMN harga_tawar INTEGER NOT NULL DEFAULT 0;
ALTER TABLE order_items ADD COLUMN spesifikasi TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN nego_ke INTEGER NOT NULL DEFAULT 0;
