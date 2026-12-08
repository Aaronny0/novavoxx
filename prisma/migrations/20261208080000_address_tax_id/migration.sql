-- Identifiant fiscal espagnol (DNI / NIE / NIF) des adresses enregistrées.
ALTER TABLE "addresses" ADD COLUMN "taxId" TEXT;
