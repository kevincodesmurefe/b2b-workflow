ALTER TABLE inventory
ADD COLUMN reserved_quantity INTEGER NOT NULL DEFAULT 0;

ALTER TABLE inventory
ADD CONSTRAINT inventory_reserved_quantity_check
CHECK (
    reserved_quantity >= 0
    AND reserved_quantity <= quantity
);