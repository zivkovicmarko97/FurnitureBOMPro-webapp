const CURRENT_DATA_SCHEMA_VERSION = 1;

function migrateUnversionedDatabase(data) {
  if (!Array.isArray(data.projects) || !Array.isArray(data.elements) || !Array.isArray(data.materials)) {
    throw new Error('Baza nema obavezne liste projekata, elemenata i materijala.');
  }
  if (data.hardware === undefined) data.hardware = [];
  if (!Array.isArray(data.hardware)) throw new Error('Lista okova nije ispravna.');
  data.schemaVersion = 1;
  return data;
}

const DATABASE_MIGRATIONS = {
  0: migrateUnversionedDatabase
};

function migrateDatabaseData(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Podaci baze nisu ispravan objekat.');
  }

  const version = data.schemaVersion === undefined ? 0 : data.schemaVersion;
  if (!Number.isInteger(version) || version < 0) {
    throw new Error(`Neispravna verzija šeme baze: ${version}.`);
  }
  if (version > CURRENT_DATA_SCHEMA_VERSION) {
    throw new Error(`Podaci koriste noviju šemu (${version}); ova verzija aplikacije podržava do ${CURRENT_DATA_SCHEMA_VERSION}.`);
  }

  let migrated;
  try {
    migrated = JSON.parse(JSON.stringify(data));
  } catch (error) {
    throw new Error(`Podaci baze ne mogu da se kopiraju: ${error.message}`);
  }

  for (let currentVersion = version; currentVersion < CURRENT_DATA_SCHEMA_VERSION; currentVersion += 1) {
    const migration = DATABASE_MIGRATIONS[currentVersion];
    if (!migration) throw new Error(`Nedostaje migracija šeme ${currentVersion} → ${currentVersion + 1}.`);
    migrated = migration(migrated);
  }

  if (!Array.isArray(migrated.projects) ||
      !Array.isArray(migrated.elements) ||
      !Array.isArray(migrated.materials) ||
      !Array.isArray(migrated.hardware)) {
    throw new Error(`Baza ne odgovara šemi ${CURRENT_DATA_SCHEMA_VERSION}.`);
  }
  return migrated;
}
